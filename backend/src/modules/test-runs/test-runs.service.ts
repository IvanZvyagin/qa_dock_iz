import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTestRunDto, UpdateTestResultDto } from './dto/create-test-run.dto';
import { Role, TestResultStatus, TestRunStatus } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TestRunsService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(projectId: string, userId: string, dto: CreateTestRunDto) {
    let caseIds = dto.testCaseIds || [];

    // If testPlanId is provided, pull all test cases from that test plan
    if (dto.testPlanId) {
      const plan = await this.prisma.testPlan.findFirst({
        where: { id: dto.testPlanId, projectId },
        include: { testCases: { select: { id: true } } },
      });
      if (plan && plan.testCases.length > 0) {
        caseIds = Array.from(new Set([...caseIds, ...plan.testCases.map((c) => c.id)]));
      }
    }

    if (caseIds.length === 0) {
      throw new BadRequestException('Test run must include at least one test case or a valid test plan');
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
          create: caseIds.map((testCaseId) => ({
            testCaseId,
            status: TestResultStatus.NOT_STARTED, // initial state before execution
          })),
        },
      },
      include: {
        testResults: {
          include: {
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
        testResults: {
          select: { status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return runs.map((run) => {
      const total = run.testResults.length;
      const passed = run.testResults.filter((r) => r.status === 'PASSED').length;
      const failed = run.testResults.filter((r) => r.status === 'FAILED').length;
      const skipped = run.testResults.filter((r) => r.status === 'SKIPPED').length;
      const blocked = run.testResults.filter((r) => r.status === 'BLOCKED').length;
      const notStarted = run.testResults.filter((r) => r.status === 'NOT_STARTED').length;

      return {
        ...run,
        stats: {
          total,
          passed,
          failed,
          skipped,
          blocked,
          notStarted,
          passRate: total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '0%',
        },
      };
    });
  }

  async findOne(projectId: string, id: string) {
    const run = await this.prisma.testRun.findFirst({
      where: { id, projectId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        testPlan: true,
        testResults: {
          include: {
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

    const total = run.testResults.length;
    const passed = run.testResults.filter((r) => r.status === 'PASSED').length;
    const failed = run.testResults.filter((r) => r.status === 'FAILED').length;
    const skipped = run.testResults.filter((r) => r.status === 'SKIPPED').length;
    const blocked = run.testResults.filter((r) => r.status === 'BLOCKED').length;
    const notStarted = run.testResults.filter((r) => r.status === 'NOT_STARTED').length;

    return {
      ...run,
      stats: {
        total,
        passed,
        failed,
        skipped,
        blocked,
        notStarted,
        passRate: total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '0%',
      },
    };
  }

  async updateResult(projectId: string, runId: string, resultId: string, dto: UpdateTestResultDto) {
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
            message: failedCount > 0 ? `Обнаружено падений: ${failedCount}` : 'Все тесты пройдены успешно',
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
      where: { id: { in: dto.resultIds }, testPointId: { not: null } },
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
            message: failedCount > 0 ? `Обнаружено падений: ${failedCount}` : 'Все тесты пройдены успешно',
            link: `test-run:${runId}`,
          });
        }
      }
    }

    return { updated: res.count };
  }

  async remove(projectId: string, id: string, user?: { id: string; name?: string; role?: string }) {
    const run = await this.findOne(projectId, id);
    if (user && user.role !== Role.ADMIN) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: user.id } },
      });
      if (member?.role !== Role.ADMIN) {
        throw new ForbiddenException('Удаление тест-рана доступно только администратору');
      }
    }
    const deleted = await this.prisma.testRun.delete({ where: { id } });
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
