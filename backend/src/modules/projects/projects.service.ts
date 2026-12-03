import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Role } from '@prisma/client';

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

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
            testCases: true,
            testPlans: true,
            testRuns: true,
          },
        },
      },
    });
  }

  async findAll(userId: string) {
    return this.prisma.project.findMany({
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
        _count: {
          select: {
            testCases: true,
            testPlans: true,
            testRuns: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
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
            testCases: true,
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
            testCases: true,
            testPlans: true,
            testRuns: true,
          },
        },
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.project.delete({
      where: { id },
    });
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
        where: { projectId },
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
}
