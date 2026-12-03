import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTestPlanDto } from './dto/create-test-plan.dto';
import { UpdateTestPlanDto } from './dto/update-test-plan.dto';
import { Role, TestPointStatus, TestResultStatus, TestRunStatus } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TestPlansService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(projectId: string, dto: CreateTestPlanDto) {
    const { testCaseIds, configurationIds, startDate, endDate, ...planData } = dto;

    const plan = await this.prisma.testPlan.create({
      data: {
        ...planData,
        projectId,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        testCases:
          testCaseIds && testCaseIds.length > 0
            ? { connect: testCaseIds.map((id) => ({ id })) }
            : undefined,
      },
    });

    // Create default suite and test points if testCaseIds were provided
    if (testCaseIds && testCaseIds.length > 0) {
      const defaultSuite = await this.prisma.testPlanSuite.create({
        data: {
          testPlanId: plan.id,
          name: 'Основной набор',
          order: 0,
        },
      });

      const configs =
        configurationIds && configurationIds.length > 0 ? configurationIds : [null];

      const cases = await this.prisma.testCase.findMany({
        where: { id: { in: testCaseIds } },
        select: { id: true, version: true },
      });
      const versionMap = new Map(cases.map((c) => [c.id, c.version]));

      const pointsData: Array<{
        testPlanId: string;
        testPlanSuiteId: string;
        testCaseId: string;
        testCaseVersion: number;
        configurationId: string | null;
      }> = [];

      for (const tcId of testCaseIds) {
        for (const cfgId of configs) {
          pointsData.push({
            testPlanId: plan.id,
            testPlanSuiteId: defaultSuite.id,
            testCaseId: tcId,
            testCaseVersion: versionMap.get(tcId) ?? 1,
            configurationId: cfgId,
          });
        }
      }

      if (pointsData.length > 0) {
        await this.prisma.testPoint.createMany({ data: pointsData });
      }
    }

    return this.findOne(projectId, plan.id);
  }

  async findAll(projectId: string) {
    const plans = await this.prisma.testPlan.findMany({
      where: { projectId },
      include: {
        testPoints: {
          select: { status: true },
        },
        _count: {
          select: { testCases: true, testRuns: true, suites: true, testPoints: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return plans.map((plan) => {
      const total = plan.testPoints.length;
      const passed = plan.testPoints.filter((p) => p.status === 'PASSED').length;
      const failed = plan.testPoints.filter((p) => p.status === 'FAILED').length;
      const blocked = plan.testPoints.filter((p) => p.status === 'BLOCKED').length;
      const skipped = plan.testPoints.filter((p) => p.status === 'SKIPPED').length;
      const notStarted = plan.testPoints.filter((p) => p.status === 'NOT_STARTED').length;

      const { testPoints, ...rest } = plan;
      return {
        ...rest,
        stats: { total, passed, failed, blocked, skipped, notStarted },
      };
    });
  }

  async findOne(projectId: string, id: string) {
    const plan = await this.prisma.testPlan.findFirst({
      where: { id, projectId },
      include: {
        suites: {
          orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
        },
        testPoints: {
          include: {
            testCase: {
              select: {
                id: true,
                numericId: true,
                version: true,
                title: true,
                priority: true,
                status: true,
                workItemType: true,
                isAutomated: true,
                duration: true,
                suite: { select: { id: true, name: true } },
                tags: true,
              },
            },
            configuration: true,
            assignee: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        testCases: {
          include: {
            suite: { select: { id: true, name: true } },
            tags: true,
            steps: { orderBy: { stepOrder: 'asc' } },
          },
        },
        testRuns: {
          orderBy: { createdAt: 'desc' },
          include: {
            configuration: true,
            createdBy: { select: { id: true, name: true, email: true } },
            testResults: { select: { status: true } },
            _count: {
              select: { testResults: true },
            },
          },
        },
      },
    });

    if (!plan) {
      throw new NotFoundException(`Test Plan ${id} not found`);
    }

    return plan;
  }

  async update(projectId: string, id: string, dto: UpdateTestPlanDto) {
    await this.findOne(projectId, id);

    const { testCaseIds, startDate, endDate, ...planData } = dto;

    await this.prisma.testPlan.update({
      where: { id },
      data: {
        ...planData,
        startDate:
          startDate === null ? null : startDate ? new Date(startDate) : undefined,
        endDate: endDate === null ? null : endDate ? new Date(endDate) : undefined,
        testCases:
          testCaseIds !== undefined
            ? { set: testCaseIds.map((cId) => ({ id: cId })) }
            : undefined,
      },
    });

    return this.findOne(projectId, id);
  }

  async remove(projectId: string, id: string, user?: { id: string; name?: string; role?: string }) {
    const plan = await this.findOne(projectId, id);
    if (user && user.role !== Role.ADMIN) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: user.id } },
      });
      if (member?.role !== Role.ADMIN) {
        throw new ForbiddenException('Удаление тест-плана доступно только администратору');
      }
    }
    const deleted = await this.prisma.testPlan.delete({
      where: { id },
    });
    await this.audit?.log({
      userId: user?.id,
      userName: user?.name,
      action: 'TEST_PLAN_DELETED',
      entityType: 'TEST_PLAN',
      entityId: id,
      details: { title: plan.title, projectId },
    });
    return deleted;
  }

  async toggleLock(projectId: string, id: string, isLocked: boolean) {
    await this.findOne(projectId, id);
    return this.prisma.testPlan.update({
      where: { id },
      data: { isLocked: Boolean(isLocked) },
    });
  }

  async syncPointVersion(projectId: string, planId: string, pointId: string) {
    const plan = await this.findOne(projectId, planId);
    if (plan.isLocked) {
      throw new BadRequestException('Тест-план заморожен и недоступен для редактирования');
    }
    const point = await this.prisma.testPoint.findFirst({
      where: { id: pointId, testPlanId: planId },
      include: { testCase: { select: { version: true } } },
    });
    if (!point) {
      throw new NotFoundException('Точка тестирования не найдена');
    }
    return this.prisma.testPoint.update({
      where: { id: pointId },
      data: { testCaseVersion: point.testCase.version },
    });
  }

  // --- Test Plan Suites ---

  async createSuite(
    projectId: string,
    planId: string,
    dto: { name: string; parentId?: string },
  ) {
    const plan = await this.findOne(projectId, planId);
    if (plan.isLocked) {
      throw new BadRequestException('Тест-план заморожен и недоступен для редактирования');
    }
    const count = await this.prisma.testPlanSuite.count({
      where: { testPlanId: planId },
    });
    return this.prisma.testPlanSuite.create({
      data: {
        testPlanId: planId,
        name: dto.name,
        parentId: dto.parentId || null,
        order: count,
      },
    });
  }

  async updateSuite(
    projectId: string,
    planId: string,
    suiteId: string,
    dto: { name?: string; order?: number },
  ) {
    await this.findOne(projectId, planId);
    return this.prisma.testPlanSuite.update({
      where: { id: suiteId },
      data: {
        name: dto.name,
        order: dto.order,
      },
    });
  }

  async removeSuite(projectId: string, planId: string, suiteId: string) {
    await this.findOne(projectId, planId);
    return this.prisma.testPlanSuite.delete({
      where: { id: suiteId },
    });
  }

  // --- Test Points ---

  async addPointsToSuite(
    projectId: string,
    planId: string,
    suiteId: string,
    dto: {
      testCaseIds: string[];
      configurationIds?: string[];
      assigneeId?: string | null;
    },
  ) {
    const plan = await this.findOne(projectId, planId);
    if (plan.isLocked) {
      throw new BadRequestException('Тест-план заморожен и недоступен для редактирования');
    }
    if (!dto.testCaseIds || dto.testCaseIds.length === 0) {
      throw new BadRequestException('Выберите хотя бы один тест-кейс');
    }

    const configs =
      dto.configurationIds && dto.configurationIds.length > 0
        ? dto.configurationIds
        : [null];

    const cases = await this.prisma.testCase.findMany({
      where: { id: { in: dto.testCaseIds } },
      select: { id: true, version: true },
    });
    const versionMap = new Map(cases.map((c) => [c.id, c.version]));

    const existing = await this.prisma.testPoint.findMany({
      where: { testPlanSuiteId: suiteId },
      select: { testCaseId: true, configurationId: true },
    });

    const existingSet = new Set(
      existing.map((e) => `${e.testCaseId}::${e.configurationId ?? 'null'}`),
    );

    const toCreate: Array<{
      testPlanId: string;
      testPlanSuiteId: string;
      testCaseId: string;
      testCaseVersion: number;
      configurationId: string | null;
      assigneeId: string | null;
    }> = [];

    for (const tcId of dto.testCaseIds) {
      for (const cfgId of configs) {
        const key = `${tcId}::${cfgId ?? 'null'}`;
        if (!existingSet.has(key)) {
          toCreate.push({
            testPlanId: planId,
            testPlanSuiteId: suiteId,
            testCaseId: tcId,
            testCaseVersion: versionMap.get(tcId) ?? 1,
            configurationId: cfgId,
            assigneeId: dto.assigneeId || null,
          });
        }
      }
    }

    if (toCreate.length > 0) {
      await this.prisma.testPoint.createMany({ data: toCreate });
    }

    return { created: toCreate.length };
  }

  async bulkUpdatePoints(
    projectId: string,
    planId: string,
    dto: {
      pointIds: string[];
      assigneeId?: string | null;
      status?: TestPointStatus;
      configurationId?: string | null;
    },
  ) {
    const plan = await this.findOne(projectId, planId);
    if (plan.isLocked) {
      throw new BadRequestException('Тест-план заморожен и недоступен для редактирования');
    }
    if (!dto.pointIds || dto.pointIds.length === 0) {
      return { updated: 0 };
    }

    const data: any = {};
    if (dto.assigneeId !== undefined) data.assigneeId = dto.assigneeId;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.configurationId !== undefined) data.configurationId = dto.configurationId;

    const res = await this.prisma.testPoint.updateMany({
      where: { id: { in: dto.pointIds }, testPlanId: planId },
      data,
    });

    if (this.notifications && dto.assigneeId) {
      await this.notifications.createNotification({
        userId: dto.assigneeId,
        projectId,
        type: 'ASSIGNMENT',
        title: `Назначение в тест-плане «${plan.title}»`,
        message: `Вам назначено тест-поинтов: ${res.count}`,
        link: `test-plan:${planId}`,
      });
    }

    return { updated: res.count };
  }

  async bulkDeletePoints(
    projectId: string,
    planId: string,
    dto: { pointIds: string[] },
  ) {
    const plan = await this.findOne(projectId, planId);
    if (plan.isLocked) {
      throw new BadRequestException('Тест-план заморожен и недоступен для редактирования');
    }
    if (!dto.pointIds || dto.pointIds.length === 0) {
      return { deleted: 0 };
    }
    const res = await this.prisma.testPoint.deleteMany({
      where: { id: { in: dto.pointIds }, testPlanId: planId },
    });
    return { deleted: res.count };
  }

  async launchRunFromPlan(
    projectId: string,
    planId: string,
    userId: string,
    dto: {
      title?: string;
      environment?: string;
      pointIds?: string[];
      suiteId?: string;
      configurationId?: string;
    },
  ) {
    const plan = await this.findOne(projectId, planId);

    let points = plan.testPoints;
    if (dto.pointIds && dto.pointIds.length > 0) {
      const set = new Set(dto.pointIds);
      points = points.filter((p) => set.has(p.id));
    } else if (dto.suiteId) {
      points = points.filter((p) => p.testPlanSuiteId === dto.suiteId);
    }
    if (dto.configurationId) {
      points = points.filter((p) => p.configurationId === dto.configurationId);
    }

    // Deduplicate by testCaseId because TestResult has @@unique([testRunId, testCaseId])
    const uniqueByCase = new Map<string, (typeof points)[number]>();
    for (const p of points) {
      if (!uniqueByCase.has(p.testCaseId)) {
        uniqueByCase.set(p.testCaseId, p);
      }
    }

    const selectedPoints = Array.from(uniqueByCase.values());
    if (selectedPoints.length === 0) {
      throw new BadRequestException('Нет точек тестирования для запуска');
    }

    const configName =
      selectedPoints[0]?.configuration?.name || dto.environment || 'Default';

    return this.prisma.testRun.create({
      data: {
        projectId,
        testPlanId: planId,
        configurationId: dto.configurationId || selectedPoints[0]?.configurationId || null,
        createdById: userId || null,
        title: dto.title || `${plan.title} — ${configName}`,
        environment: dto.environment || configName,
        status: TestRunStatus.IN_PROGRESS,
        testResults: {
          create: selectedPoints.map((p) => ({
            testCaseId: p.testCaseId,
            testPointId: p.id,
            status: TestResultStatus.BLOCKED,
          })),
        },
      },
    });
  }
}
