import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardsService {
  constructor(private prisma: PrismaService) {}

  async list(projectId: string, userId: string, userRole: string) {
    const memberships = await this.prisma.userGroupMember.findMany({
      where: { userId },
      select: { groupId: true },
    });
    const groupIds = memberships.map((m) => m.groupId);

    const all = await this.prisma.dashboard.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        widgets: { orderBy: { position: 'asc' } },
      },
    });

    if (userRole === 'ADMIN') return all;

    return all.filter(
      (d) =>
        d.ownerId === userId ||
        d.isShared ||
        d.sharedUserIds.includes(userId) ||
        d.sharedGroupIds.some((gid) => groupIds.includes(gid)),
    );
  }

  async create(
    projectId: string,
    userId: string,
    dto: {
      title: string;
      description?: string;
      isShared?: boolean;
      sharedUserIds?: string[];
      sharedGroupIds?: string[];
      withDefaults?: boolean;
    },
  ) {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Название дашборда обязательно');
    }

    const defaultWidgets = dto.withDefaults
      ? [
          { title: 'Ключевые метрики', widgetType: 'KPI_SUMMARY', position: 0, width: 2 },
          { title: 'Кейсы по статусам', widgetType: 'CASES_BY_STATUS', position: 1, width: 1 },
          { title: 'Кейсы по приоритетам', widgetType: 'CASES_BY_PRIORITY', position: 2, width: 1 },
          { title: 'Последние тест-раны', widgetType: 'RECENT_RUNS', position: 3, width: 2 },
        ]
      : [];

    return this.prisma.dashboard.create({
      data: {
        projectId,
        ownerId: userId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        isShared: dto.isShared ?? false,
        sharedUserIds: dto.sharedUserIds || [],
        sharedGroupIds: dto.sharedGroupIds || [],
        widgets: defaultWidgets.length > 0 ? { create: defaultWidgets } : undefined,
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        widgets: { orderBy: { position: 'asc' } },
      },
    });
  }

  async update(
    projectId: string,
    id: string,
    userId: string,
    userRole: string,
    dto: {
      title?: string;
      description?: string;
      isShared?: boolean;
      sharedUserIds?: string[];
      sharedGroupIds?: string[];
    },
  ) {
    const existing = await this.prisma.dashboard.findFirst({ where: { id, projectId } });
    if (!existing) throw new NotFoundException('Дашборд не найден');
    if (existing.ownerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenException('Редактировать дашборд может только владелец или администратор');
    }

    return this.prisma.dashboard.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.isShared !== undefined ? { isShared: dto.isShared } : {}),
        ...(dto.sharedUserIds !== undefined ? { sharedUserIds: dto.sharedUserIds } : {}),
        ...(dto.sharedGroupIds !== undefined ? { sharedGroupIds: dto.sharedGroupIds } : {}),
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        widgets: { orderBy: { position: 'asc' } },
      },
    });
  }

  async remove(projectId: string, id: string, userId: string, userRole: string) {
    const existing = await this.prisma.dashboard.findFirst({ where: { id, projectId } });
    if (!existing) throw new NotFoundException('Дашборд не найден');
    if (existing.ownerId !== userId && userRole !== 'ADMIN') {
      throw new ForbiddenException('Удалить дашборд может только владелец или администратор');
    }
    await this.prisma.dashboard.delete({ where: { id } });
    return { deleted: true };
  }

  async addWidget(
    projectId: string,
    dashboardId: string,
    dto: { title: string; widgetType: string; filters?: any; width?: number },
  ) {
    const dash = await this.prisma.dashboard.findFirst({
      where: { id: dashboardId, projectId },
      include: { widgets: true },
    });
    if (!dash) throw new NotFoundException('Дашборд не найден');

    const maxPos = dash.widgets.reduce((m, w) => Math.max(m, w.position), -1);
    return this.prisma.dashboardWidget.create({
      data: {
        dashboardId,
        title: dto.title?.trim() || dto.widgetType,
        widgetType: dto.widgetType,
        filters: dto.filters ?? undefined,
        width: dto.width === 2 ? 2 : 1,
        position: maxPos + 1,
      },
    });
  }

  async updateWidget(
    projectId: string,
    dashboardId: string,
    widgetId: string,
    dto: { title?: string; filters?: any; width?: number; position?: number },
  ) {
    const dash = await this.prisma.dashboard.findFirst({ where: { id: dashboardId, projectId } });
    if (!dash) throw new NotFoundException('Дашборд не найден');

    return this.prisma.dashboardWidget.update({
      where: { id: widgetId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.filters !== undefined ? { filters: dto.filters } : {}),
        ...(dto.width !== undefined ? { width: dto.width === 2 ? 2 : 1 } : {}),
        ...(dto.position !== undefined ? { position: dto.position } : {}),
      },
    });
  }

  async removeWidget(projectId: string, dashboardId: string, widgetId: string) {
    const dash = await this.prisma.dashboard.findFirst({ where: { id: dashboardId, projectId } });
    if (!dash) throw new NotFoundException('Дашборд не найден');
    await this.prisma.dashboardWidget.deleteMany({ where: { id: widgetId, dashboardId } });
    return { deleted: true };
  }

  async getWidgetData(projectId: string, widgetType: string, filters: any = {}) {
    const caseWhere: any = { projectId, deletedAt: null };
    if (filters?.priority) caseWhere.priority = filters.priority;
    if (filters?.status) caseWhere.status = filters.status;

    if (widgetType === 'KPI_SUMMARY' || widgetType === 'AUTOMATION_COVERAGE') {
      const [totalCases, automatedCases, totalPlans, totalRuns, autoTests] = await Promise.all([
        this.prisma.testCase.count({ where: caseWhere }),
        this.prisma.testCase.count({ where: { ...caseWhere, isAutomated: true } }),
        this.prisma.testPlan.count({ where: { projectId } }),
        this.prisma.testRun.count({ where: { projectId } }),
        this.prisma.autoTest.count({ where: { projectId } }),
      ]);
      return {
        totalCases,
        automatedCases,
        manualCases: totalCases - automatedCases,
        automationRate: totalCases > 0 ? Math.round((automatedCases / totalCases) * 100) : 0,
        totalPlans,
        totalRuns,
        autoTests,
      };
    }

    if (widgetType === 'CASES_BY_STATUS') {
      const grouped = await this.prisma.testCase.groupBy({
        by: ['status'],
        where: caseWhere,
        _count: { _all: true },
      });
      return grouped.map((g) => ({ label: g.status, count: g._count._all }));
    }

    if (widgetType === 'CASES_BY_PRIORITY') {
      const grouped = await this.prisma.testCase.groupBy({
        by: ['priority'],
        where: caseWhere,
        _count: { _all: true },
      });
      return grouped.map((g) => ({ label: g.priority, count: g._count._all }));
    }

    if (widgetType === 'RECENT_RUNS') {
      const days = Number(filters?.days) || 30;
      const since = new Date(Date.now() - days * 86400000);
      const runs = await this.prisma.testRun.findMany({
        where: { projectId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { testResults: { select: { status: true } } },
      });
      return runs.map((r) => {
        const total = r.testResults.length;
        const passed = r.testResults.filter((x) => x.status === 'PASSED').length;
        const failed = r.testResults.filter((x) => x.status === 'FAILED').length;
        return {
          id: r.id,
          title: r.title,
          status: r.status,
          total,
          passed,
          failed,
          passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
          createdAt: r.createdAt,
        };
      });
    }

    if (widgetType === 'TOP_FAILING') {
      const failed = await this.prisma.testResult.groupBy({
        by: ['testCaseId'],
        where: { status: 'FAILED', testRun: { projectId } },
        _count: { _all: true },
        orderBy: { _count: { testCaseId: 'desc' } },
        take: 6,
      });
      const ids = failed.map((f) => f.testCaseId);
      const cases = await this.prisma.testCase.findMany({
        where: { id: { in: ids } },
        select: { id: true, numericId: true, title: true },
      });
      const map = new Map(cases.map((c) => [c.id, c]));
      return failed.map((f) => ({
        testCaseId: f.testCaseId,
        numericId: map.get(f.testCaseId)?.numericId,
        title: map.get(f.testCaseId)?.title || 'Test Case',
        failCount: f._count._all,
      }));
    }

    if (widgetType === 'FLAKY_AUTOTESTS') {
      return this.prisma.autoTest.findMany({
        where: { projectId, isFlaky: true },
        orderBy: { flakyCount: 'desc' },
        take: 8,
        select: { id: true, name: true, externalId: true, flakyCount: true, totalRuns: true },
      });
    }

    return {};
  }
}
