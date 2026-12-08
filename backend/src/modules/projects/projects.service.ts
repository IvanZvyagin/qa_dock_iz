import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Role } from '@prisma/client';
import * as crypto from 'crypto';
import { AuditService } from '../admin/audit.service';
import { assertSafeOutboundUrl } from '../../common/utils/url-safety';

@Injectable()
export class ProjectsService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async create(userId: string, dto: CreateProjectDto) {
    const existingKey = await this.prisma.project.findUnique({
      where: { key: dto.key.toUpperCase() },
    });

    if (existingKey) {
      throw new ConflictException(`Project key "${dto.key}" already exists`);
    }

    return this.prisma.project.create({
      data: {
        name: dto.name,
        key: dto.key.toUpperCase(),
        description: dto.description,
        members: {
          create: {
            userId,
            role: Role.ADMIN,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        _count: {
          select: {
            testCases: { where: { deletedAt: null } },
            testPlans: true,
            testRuns: true,
          },
        },
      },
    });
  }

  async findAll(userId: string) {
    const projects = await this.prisma.project.findMany({
      where: {
        members: {
          some: {
            userId,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        favoritedBy: {
          where: { userId },
          select: { id: true },
        },
        _count: {
          select: {
            testCases: { where: { deletedAt: null } },
            testPlans: true,
            testRuns: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return projects.map(({ favoritedBy, ...project }) => ({
      ...project,
      isFavorite: (favoritedBy?.length || 0) > 0,
    }));
  }

  async toggleFavorite(projectId: string, userId: string, isFavorite: boolean) {
    await this.findOne(projectId);
    if (isFavorite) {
      await this.prisma.userFavoriteProject.upsert({
        where: { userId_projectId: { userId, projectId } },
        create: { userId, projectId },
        update: {},
      });
    } else {
      await this.prisma.userFavoriteProject.deleteMany({
        where: { userId, projectId },
      });
    }
    return { id: projectId, isFavorite: Boolean(isFavorite) };
  }

  async searchProject(projectId: string, rawQuery: string) {
    const q = (rawQuery || '').trim();
    const numericMatch = q.match(/^(?:#|[A-Za-z0-9_-]+-)?(\d+)$/);
    const numericId = numericMatch ? parseInt(numericMatch[1], 10) : null;

    const [testCases, testPlans, testRuns] = await Promise.all([
      this.prisma.testCase.findMany({
        where: {
          projectId,
          deletedAt: null,
          ...(q
            ? {
                OR: [
                  ...(numericId !== null && Number.isSafeInteger(numericId) && numericId <= 2147483647
                    ? [{ numericId }]
                    : []),
                  { title: { contains: q, mode: 'insensitive' } },
                  { automationId: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          numericId: true,
          title: true,
          priority: true,
          status: true,
          suite: { select: { id: true, name: true } },
        },
        orderBy: [{ updatedAt: 'desc' }],
        take: 10,
      }),
      this.prisma.testPlan.findMany({
        where: {
          projectId,
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: 'insensitive' } },
                  { build: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          title: true,
          status: true,
          build: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      this.prisma.testRun.findMany({
        where: {
          projectId,
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: 'insensitive' } },
                  { environment: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          title: true,
          status: true,
          environment: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
    ]);

    return { testCases, testPlans, testRuns };
  }

  async findOne(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        tags: true,
        _count: {
          select: {
            testCases: { where: { deletedAt: null } },
            testPlans: true,
            testRuns: true,
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }

    return project;
  }

  async update(id: string, dto: UpdateProjectDto) {
    await this.findOne(id);

    if (dto.key) {
      const existingKey = await this.prisma.project.findUnique({
        where: { key: dto.key.toUpperCase() },
      });
      if (existingKey && existingKey.id !== id) {
        throw new ConflictException(`Project key "${dto.key}" already exists`);
      }
    }

    return this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name,
        key: dto.key ? dto.key.toUpperCase() : undefined,
        description: dto.description,
      },
      include: {
        _count: {
          select: {
            testCases: { where: { deletedAt: null } },
            testPlans: true,
            testRuns: true,
          },
        },
      },
    });
  }

  async remove(id: string, user?: { id: string; name?: string; role?: string }) {
    const project = await this.findOne(id);
    if (user && user.role !== Role.ADMIN) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: id, userId: user.id } },
      });
      if (member?.role !== Role.ADMIN) {
        throw new ForbiddenException('Удаление проекта доступно только администратору');
      }
    }
    const deleted = await this.prisma.project.delete({
      where: { id },
    });
    await this.audit?.log({
      userId: user?.id,
      userName: user?.name,
      action: 'PROJECT_DELETED',
      entityType: 'PROJECT',
      entityId: id,
      details: { name: project.name, key: project.key },
    });
    return deleted;
  }

  async getMembers(projectId: string) {
    await this.findOne(projectId);
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });
  }

  async addMember(projectId: string, userEmail: string, role: Role = Role.QA_ENGINEER) {
    await this.findOne(projectId);

    const user = await this.prisma.user.findUnique({
      where: { email: userEmail.toLowerCase() },
    });

    if (!user) {
      throw new NotFoundException(`User with email "${userEmail}" not found`);
    }

    return this.prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId,
          userId: user.id,
        },
      },
      update: { role },
      create: {
        projectId,
        userId: user.id,
        role,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });
  }

  async removeMember(projectId: string, userId: string) {
    return this.prisma.projectMember.delete({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
    });
  }

  async getAnalytics(projectId: string) {
    const [cases, runs, plans] = await Promise.all([
      this.prisma.testCase.findMany({
        where: { projectId, deletedAt: null },
        select: {
          id: true,
          numericId: true,
          title: true,
          status: true,
          priority: true,
          workItemType: true,
          isAutomated: true,
        },
      }),
      this.prisma.testRun.findMany({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          testResults: {
            select: {
              status: true,
              testCaseId: true,
              failureReason: true,
            },
          },
        },
      }),
      this.prisma.testPlan.count({ where: { projectId } }),
    ]);

    const totalCases = cases.length;
    const automatedCases = cases.filter((c) => c.isAutomated).length;
    const automationRate =
      totalCases > 0 ? Math.round((automatedCases / totalCases) * 100) : 0;

    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    const byType: Record<string, number> = {};
    for (const c of cases) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byPriority[c.priority] = (byPriority[c.priority] || 0) + 1;
      byType[c.workItemType] = (byType[c.workItemType] || 0) + 1;
    }

    const recentRuns = runs
      .slice()
      .reverse()
      .map((r) => {
        const total = r.testResults.length;
        const passed = r.testResults.filter((x) => x.status === 'PASSED').length;
        const failed = r.testResults.filter((x) => x.status === 'FAILED').length;
        const blocked = r.testResults.filter((x) => x.status === 'BLOCKED').length;
        const skipped = r.testResults.filter((x) => x.status === 'SKIPPED').length;
        return {
          id: r.id,
          title: r.title,
          createdAt: r.createdAt,
          total,
          passed,
          failed,
          blocked,
          skipped,
          passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
        };
      });

    const avgPassRate =
      recentRuns.length > 0
        ? Math.round(
            recentRuns.reduce((acc, r) => acc + r.passRate, 0) / recentRuns.length,
          )
        : 0;

    // Top failing test cases
    const failCounts = new Map<string, number>();
    for (const r of runs) {
      for (const res of r.testResults) {
        if (res.status === 'FAILED') {
          failCounts.set(res.testCaseId, (failCounts.get(res.testCaseId) || 0) + 1);
        }
      }
    }
    const caseMap = new Map(cases.map((c) => [c.id, c]));
    const topFailing = Array.from(failCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({
        id,
        numericId: caseMap.get(id)?.numericId,
        title: caseMap.get(id)?.title || 'Удалённый кейс',
        failCount: count,
      }));

    return {
      summary: {
        totalCases,
        automatedCases,
        automationRate,
        totalPlans: plans,
        totalRuns: runs.length,
        avgPassRate,
      },
      byStatus,
      byPriority,
      byType,
      recentRuns,
      topFailing,
    };
  }

  // --- API Tokens ---

  async getTokens(projectId: string) {
    return this.prisma.apiToken.findMany({
      where: { projectId },
      select: {
        id: true,
        name: true,
        prefix: true,
        lastUsedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createToken(projectId: string, name: string) {
    const raw = `qad_live_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const prefix = `${raw.slice(0, 16)}...`;

    const created = await this.prisma.apiToken.create({
      data: {
        projectId,
        name: name.trim() || 'API Token',
        tokenHash,
        prefix,
      },
      select: {
        id: true,
        name: true,
        prefix: true,
        createdAt: true,
      },
    });

    return { ...created, rawToken: raw };
  }

  async deleteToken(projectId: string, tokenId: string) {
    await this.prisma.apiToken.deleteMany({
      where: { id: tokenId, projectId },
    });
    return { success: true };
  }

  // --- Webhooks ---

  async getWebhooks(projectId: string) {
    return this.prisma.webhook.findMany({
      where: { projectId },
      select: {
        id: true,
        projectId: true,
        name: true,
        url: true,
        events: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createWebhook(
    projectId: string,
    dto: { name: string; url: string; events: string[]; secret?: string },
  ) {
    assertSafeOutboundUrl(dto.url);
    return this.prisma.webhook.create({
      data: {
        projectId,
        name: dto.name,
        url: dto.url.trim(),
        events: dto.events || ['TEST_RUN_COMPLETED'],
        secret: dto.secret || null,
        isActive: true,
      },
      select: {
        id: true,
        projectId: true,
        name: true,
        url: true,
        events: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async updateWebhook(
    projectId: string,
    webhookId: string,
    dto: { name?: string; url?: string; events?: string[]; isActive?: boolean },
  ) {
    if (dto.url !== undefined) {
      assertSafeOutboundUrl(dto.url);
    }
    await this.prisma.webhook.updateMany({
      where: { id: webhookId, projectId },
      data: {
        name: dto.name,
        url: dto.url !== undefined ? dto.url.trim() : undefined,
        events: dto.events,
        isActive: dto.isActive,
      },
    });
    return this.prisma.webhook.findFirst({
      where: { id: webhookId, projectId },
      select: {
        id: true,
        projectId: true,
        name: true,
        url: true,
        events: true,
        isActive: true,
        updatedAt: true,
      },
    });
  }

  async deleteWebhook(projectId: string, webhookId: string) {
    await this.prisma.webhook.deleteMany({
      where: { id: webhookId, projectId },
    });
    return { success: true };
  }

  // --- Custom Fields ---

  async getCustomFields(projectId: string) {
    return this.prisma.customField.findMany({
      where: { projectId },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createCustomField(
    projectId: string,
    dto: { name: string; fieldType?: 'TEXT' | 'NUMBER' | 'SELECT' | 'CHECKBOX'; options?: string[]; isRequired?: boolean },
  ) {
    const name = dto.name?.trim();
    if (!name) {
      throw new ConflictException('Название поля обязательно');
    }
    const existing = await this.prisma.customField.findUnique({
      where: { projectId_name: { projectId, name } },
    });
    if (existing) {
      throw new ConflictException(`Поле "${name}" уже существует`);
    }
    return this.prisma.customField.create({
      data: {
        projectId,
        name,
        fieldType: dto.fieldType || 'TEXT',
        options: dto.options ?? undefined,
        isRequired: Boolean(dto.isRequired),
      },
    });
  }

  async updateCustomField(
    projectId: string,
    fieldId: string,
    dto: { name?: string; fieldType?: 'TEXT' | 'NUMBER' | 'SELECT' | 'CHECKBOX'; options?: string[]; isRequired?: boolean },
  ) {
    await this.prisma.customField.updateMany({
      where: { id: fieldId, projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.fieldType !== undefined ? { fieldType: dto.fieldType } : {}),
        ...(dto.options !== undefined ? { options: dto.options } : {}),
        ...(dto.isRequired !== undefined ? { isRequired: dto.isRequired } : {}),
      },
    });
    return this.prisma.customField.findFirst({ where: { id: fieldId, projectId } });
  }

  async deleteCustomField(projectId: string, fieldId: string) {
    await this.prisma.customField.deleteMany({
      where: { id: fieldId, projectId },
    });
    return { success: true };
  }

  // --- Saved Filters ---

  async getSavedFilters(projectId: string, userId: string) {
    return this.prisma.savedFilter.findMany({
      where: {
        projectId,
        OR: [{ isShared: true }, { authorId: userId }],
      },
      include: {
        author: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createSavedFilter(
    projectId: string,
    userId: string,
    dto: { name: string; criteria: Record<string, any>; isShared?: boolean },
  ) {
    return this.prisma.savedFilter.create({
      data: {
        projectId,
        authorId: userId,
        name: dto.name?.trim() || 'Фильтр',
        criteria: dto.criteria || {},
        isShared: dto.isShared !== undefined ? dto.isShared : true,
      },
      include: {
        author: { select: { id: true, name: true } },
      },
    });
  }

  async deleteSavedFilter(projectId: string, filterId: string) {
    await this.prisma.savedFilter.deleteMany({
      where: { id: filterId, projectId },
    });
    return { success: true };
  }
}
