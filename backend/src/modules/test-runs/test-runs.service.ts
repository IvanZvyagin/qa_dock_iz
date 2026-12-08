import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateTestRunDto,
  RerunTestRunDto,
  UpdateTestResultDto,
} from './dto/create-test-run.dto';
import { Role, TestResultStatus, TestRunStatus } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FileStorageService } from '../../common/storage/file-storage.service';

@Injectable()
export class TestRunsService {
  private readonly storage: FileStorageService;

  constructor(
    private prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() storage?: FileStorageService,
  ) {
    this.storage = storage || new FileStorageService();
  }

  private computeStats(results: Array<{ status: TestResultStatus | string }>) {
    const total = results.length;
    const passed = results.filter((r) => r.status === 'PASSED').length;
    const failed = results.filter((r) => r.status === 'FAILED').length;
    const skipped = results.filter((r) => r.status === 'SKIPPED').length;
    const blocked = results.filter((r) => r.status === 'BLOCKED').length;
    const notStarted = results.filter((r) => r.status === 'NOT_STARTED').length;

    return {
      total,
      passed,
      failed,
      skipped,
      blocked,
      notStarted,
      passRate: total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '0%',
    };
  }

  async create(projectId: string, userId: string, dto: CreateTestRunDto) {
    const resultRows: Array<{
      testCaseId: string;
      testPointId?: string | null;
      configurationId?: string | null;
      status: TestResultStatus;
    }> = [];

    // If testPlanId is provided, prefer TestPoints (preserving multi-configuration matrix),
    // falling back to flat testCases if the plan has no points yet.
    if (dto.testPlanId) {
      const plan = await this.prisma.testPlan.findFirst({
        where: { id: dto.testPlanId, projectId },
        include: {
          testPoints: {
            select: { id: true, testCaseId: true, configurationId: true },
          },
          testCases: { select: { id: true } },
        },
      });
      if (plan && plan.testPoints && plan.testPoints.length > 0) {
        for (const pt of plan.testPoints) {
          resultRows.push({
            testCaseId: pt.testCaseId,
            testPointId: pt.id,
            configurationId: pt.configurationId || null,
            status: TestResultStatus.NOT_STARTED,
          });
        }
      } else if (plan && plan.testCases.length > 0) {
        for (const tc of plan.testCases) {
          resultRows.push({
            testCaseId: tc.id,
            status: TestResultStatus.NOT_STARTED,
          });
        }
      }
    }

    if (resultRows.length === 0 && dto.testCaseIds && dto.testCaseIds.length > 0) {
      const uniqueIds = Array.from(new Set(dto.testCaseIds));
      for (const testCaseId of uniqueIds) {
        resultRows.push({
          testCaseId,
          status: TestResultStatus.NOT_STARTED,
        });
      }
    }

    if (resultRows.length === 0) {
      throw new BadRequestException(
        'Test run must include at least one test case or a valid test plan',
      );
    }

    return this.prisma.testRun.create({
      data: {
        projectId,
        title: dto.title,
        environment: dto.environment || 'Default',
        testPlanId: dto.testPlanId || null,
        createdById: userId || null,
        status: TestRunStatus.IN_PROGRESS,
        testResults: {
          create: resultRows,
        },
      },
      include: {
        testResults: {
          include: {
            configuration: { select: { id: true, name: true, capabilities: true } },
            attachments: {
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                size: true,
                createdAt: true,
              },
            },
            testCase: {
              include: {
                steps: { orderBy: { stepOrder: 'asc' } },
                tags: true,
              },
            },
          },
        },
      },
    });
  }

  async findAll(projectId: string) {
    const runs = await this.prisma.testRun.findMany({
      where: { projectId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        testPlan: { select: { id: true, title: true } },
        parentRun: { select: { id: true, title: true } },
        _count: { select: { reruns: true } },
        testResults: {
          select: { status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return runs.map((run) => ({
      ...run,
      stats: this.computeStats(run.testResults),
    }));
  }

  async findOne(projectId: string, id: string) {
    const run = await this.prisma.testRun.findFirst({
      where: { id, projectId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        testPlan: true,
        parentRun: { select: { id: true, title: true } },
        reruns: {
          select: { id: true, title: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
        testResults: {
          orderBy: { createdAt: 'asc' },
          include: {
            configuration: { select: { id: true, name: true, capabilities: true } },
            testPoint: {
              select: {
                id: true,
                configuration: { select: { id: true, name: true } },
                assignee: { select: { id: true, name: true } },
                testPlanSuite: { select: { id: true, name: true } },
              },
            },
            attachments: {
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                size: true,
                createdAt: true,
                uploadedBy: { select: { id: true, name: true } },
              },
            },
            testCase: {
              include: {
                steps: {
                  orderBy: { stepOrder: 'asc' },
                  include: {
                    sharedTestCase: {
                      select: {
                        id: true,
                        title: true,
                        preConditions: true,
                        steps: { orderBy: { stepOrder: 'asc' } },
                      },
                    },
                  },
                },
                tags: true,
              },
            },
          },
        },
      },
    });

    if (!run) {
      throw new NotFoundException(`Test run ${id} not found`);
    }

    return {
      ...run,
      stats: this.computeStats(run.testResults),
    };
  }

  async rerun(
    projectId: string,
    runId: string,
    user: { id?: string; name?: string } | undefined,
    dto: RerunTestRunDto,
  ) {
    const sourceRun = await this.findOne(projectId, runId);
    const targetStatuses =
      dto.statuses && dto.statuses.length > 0
        ? dto.statuses
        : [TestResultStatus.FAILED, TestResultStatus.BLOCKED];

    const matching = sourceRun.testResults.filter((r: any) =>
      targetStatuses.includes(r.status),
    );

    if (matching.length === 0) {
      throw new BadRequestException(
        'Нет тест-кейсов с выбранными статусами для перезапуска',
      );
    }

    const created = await this.prisma.testRun.create({
      data: {
        projectId,
        testPlanId: sourceRun.testPlanId || null,
        configurationId: sourceRun.configurationId || null,
        parentRunId: sourceRun.id,
        createdById: user?.id || null,
        title: dto.title?.trim() || `${sourceRun.title} (перезапуск)`,
        environment: dto.environment || sourceRun.environment || 'Default',
        status: TestRunStatus.IN_PROGRESS,
        testResults: {
          create: matching.map((r: any) => ({
            testCaseId: r.testCaseId,
            testPointId: r.testPointId || null,
            configurationId: r.configurationId || r.testPoint?.configuration?.id || null,
            status: TestResultStatus.NOT_STARTED,
          })),
        },
      },
      include: {
        parentRun: { select: { id: true, title: true } },
        testResults: {
          include: {
            configuration: { select: { id: true, name: true, capabilities: true } },
            testCase: {
              include: {
                steps: { orderBy: { stepOrder: 'asc' } },
                tags: true,
              },
            },
          },
        },
      },
    });

    await this.audit?.log({
      userId: user?.id,
      userName: user?.name,
      action: 'TEST_RUN_RERUN',
      entityType: 'TEST_RUN',
      entityId: created.id,
      details: {
        projectId,
        parentRunId: sourceRun.id,
        statuses: targetStatuses,
        resultsCount: matching.length,
      },
    });

    return {
      ...created,
      stats: this.computeStats(created.testResults || []),
    };
  }

  async updateResult(
    projectId: string,
    runId: string,
    resultId: string,
    dto: UpdateTestResultDto,
  ) {
    await this.findOne(projectId, runId);

    const existing = await this.prisma.testResult.findFirst({
      where: { id: resultId, testRunId: runId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Test result ${resultId} not found in run ${runId}`);
    }

    const updated = await this.prisma.testResult.update({
      where: { id: resultId },
      data: {
        status: dto.status,
        actualResult: dto.actualResult,
        errorLogs: dto.errorLogs,
        executionTime: dto.executionTime,
        stepResults: dto.stepResults !== undefined ? dto.stepResults : undefined,
        failureReason: dto.failureReason !== undefined ? dto.failureReason : undefined,
        defectUrl: dto.defectUrl !== undefined ? dto.defectUrl : undefined,
      },
      include: {
        testCase: {
          include: {
            steps: { orderBy: { stepOrder: 'asc' } },
            tags: true,
          },
        },
      },
    });

    // Sync linked TestPoint status if this result came from a TestPlan point
    if (updated.testPointId) {
      await this.prisma.testPoint.updateMany({
        where: { id: updated.testPointId },
        data: { status: dto.status as any },
      });
    }

    // Check if all results are executed (none remain NOT_STARTED), update testRun status to COMPLETED
    const remaining = await this.prisma.testResult.count({
      where: { testRunId: runId, status: TestResultStatus.NOT_STARTED },
    });

    if (remaining === 0) {
      const completedRun = await this.prisma.testRun.update({
        where: { id: runId },
        data: { status: TestRunStatus.COMPLETED },
      });
      if (this.notifications) {
        const failedCount = await this.prisma.testResult.count({
          where: { testRunId: runId, status: TestResultStatus.FAILED },
        });
        this.notifications.dispatchWebhooks(
          projectId,
          failedCount > 0 ? 'TEST_RUN_FAILED' : 'TEST_RUN_COMPLETED',
          { testRunId: runId, title: completedRun.title, failedCount },
        );
        if (completedRun.createdById) {
          await this.notifications.createNotification({
            userId: completedRun.createdById,
            projectId,
            type: failedCount > 0 ? 'TEST_RUN_FAILED' : 'TEST_RUN_COMPLETED',
            title: `Тест-ран завершён: ${completedRun.title}`,
            message:
              failedCount > 0
                ? `Обнаружено падений: ${failedCount}`
                : 'Все тесты пройдены успешно',
            link: `test-run:${runId}`,
          });
        }
      }
    }

    return updated;
  }

  async bulkUpdateResults(
    projectId: string,
    runId: string,
    dto: { resultIds: string[]; status: TestResultStatus },
  ) {
    await this.findOne(projectId, runId);
    if (!dto.resultIds || dto.resultIds.length === 0) {
      return { updated: 0 };
    }

    const res = await this.prisma.testResult.updateMany({
      where: { id: { in: dto.resultIds }, testRunId: runId },
      data: { status: dto.status },
    });

    // Sync linked TestPoints
    const results = await this.prisma.testResult.findMany({
      where: { id: { in: dto.resultIds }, testRunId: runId, testPointId: { not: null } },
      select: { testPointId: true },
    });
    const pointIds = results.map((r) => r.testPointId!).filter(Boolean);
    if (pointIds.length > 0) {
      await this.prisma.testPoint.updateMany({
        where: { id: { in: pointIds } },
        data: { status: dto.status as any },
      });
    }

    const remaining = await this.prisma.testResult.count({
      where: { testRunId: runId, status: TestResultStatus.NOT_STARTED },
    });
    if (remaining === 0) {
      const completedRun = await this.prisma.testRun.update({
        where: { id: runId },
        data: { status: TestRunStatus.COMPLETED },
      });
      if (this.notifications) {
        const failedCount = await this.prisma.testResult.count({
          where: { testRunId: runId, status: TestResultStatus.FAILED },
        });
        this.notifications.dispatchWebhooks(
          projectId,
          failedCount > 0 ? 'TEST_RUN_FAILED' : 'TEST_RUN_COMPLETED',
          { testRunId: runId, title: completedRun.title, failedCount },
        );
        if (completedRun.createdById) {
          await this.notifications.createNotification({
            userId: completedRun.createdById,
            projectId,
            type: failedCount > 0 ? 'TEST_RUN_FAILED' : 'TEST_RUN_COMPLETED',
            title: `Тест-ран завершён: ${completedRun.title}`,
            message:
              failedCount > 0
                ? `Обнаружено падений: ${failedCount}`
                : 'Все тесты пройдены успешно',
            link: `test-run:${runId}`,
          });
        }
      }
    }

    return { updated: res.count };
  }

  async addResultAttachment(
    projectId: string,
    runId: string,
    resultId: string,
    userId: string | undefined,
    file: { originalname: string; mimetype?: string; size?: number; buffer: Buffer },
  ) {
    const existing = await this.prisma.testResult.findFirst({
      where: { id: resultId, testRunId: runId, testRun: { projectId } },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Test result ${resultId} not found in run ${runId}`);
    }

    const stored = await this.storage.save(`${projectId}/${runId}`, file);

    try {
      return await this.prisma.testResultAttachment.create({
        data: {
          testResultId: resultId,
          fileName: stored.fileName,
          mimeType: stored.mimeType,
          size: stored.size,
          storageKey: stored.storageKey,
          uploadedById: userId || null,
        },
        select: {
          id: true,
          testResultId: true,
          fileName: true,
          mimeType: true,
          size: true,
          createdAt: true,
          uploadedBy: { select: { id: true, name: true } },
        },
      });
    } catch (err) {
      await this.storage.remove(stored.storageKey).catch(() => {});
      throw err;
    }
  }

  async getResultAttachmentStream(
    projectId: string,
    runId: string,
    resultId: string,
    attachmentId: string,
  ) {
    const attachment = await this.prisma.testResultAttachment.findFirst({
      where: {
        id: attachmentId,
        testResultId: resultId,
        testResult: { testRunId: runId, testRun: { projectId } },
      },
    });
    if (!attachment) {
      throw new NotFoundException('Вложение не найдено');
    }
    const stream = this.storage.createReadStream(attachment.storageKey);
    const inline = this.storage.isSafeForInlineDisplay(attachment.mimeType);
    return { attachment, stream, inline };
  }

  async removeResultAttachment(
    projectId: string,
    runId: string,
    resultId: string,
    attachmentId: string,
  ) {
    const attachment = await this.prisma.testResultAttachment.findFirst({
      where: {
        id: attachmentId,
        testResultId: resultId,
        testResult: { testRunId: runId, testRun: { projectId } },
      },
    });
    if (!attachment) {
      throw new NotFoundException('Вложение не найдено');
    }

    await this.prisma.testResultAttachment.delete({ where: { id: attachment.id } });
    await this.storage.remove(attachment.storageKey).catch(() => {});
    return { deleted: true };
  }

  async remove(
    projectId: string,
    id: string,
    user?: { id: string; name?: string; role?: string },
  ) {
    const run = await this.findOne(projectId, id);
    if (user && user.role !== Role.ADMIN) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: user.id } },
      });
      if (member?.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Удаление тест-рана доступно только администратору',
        );
      }
    }

    const attachments = await this.prisma.testResultAttachment.findMany({
      where: { testResult: { testRunId: id } },
      select: { storageKey: true },
    });

    const deleted = await this.prisma.testRun.delete({ where: { id } });

    await Promise.all(
      attachments.map((att) => this.storage.remove(att.storageKey).catch(() => {})),
    );

    await this.audit?.log({
      userId: user?.id,
      userName: user?.name,
      action: 'TEST_RUN_DELETED',
      entityType: 'TEST_RUN',
      entityId: id,
      details: { title: run.title, projectId },
    });
    return deleted;
  }
}
