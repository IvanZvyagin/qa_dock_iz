import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTestSuiteDto } from './dto/create-test-suite.dto';
import { UpdateTestSuiteDto } from './dto/update-test-suite.dto';

@Injectable()
export class TestSuitesService {
  constructor(private prisma: PrismaService) {}

  async findAll(projectId: string) {
    const suites = await this.prisma.testSuite.findMany({
      where: { projectId },
      include: {
        _count: {
          select: {
            testCases: {
              where: { deletedAt: null },
            },
          },
        },
      },
      orderBy: [
        { order: 'asc' },
        { createdAt: 'asc' },
      ],
    });

    // Build parent -> children map to compute accurate recursive counts across all nesting levels
    const childrenMap = new Map<string, string[]>();
    const directCountMap = new Map<string, number>();
    for (const s of suites) {
      directCountMap.set(s.id, s._count?.testCases || 0);
      if (s.parentId) {
        const list = childrenMap.get(s.parentId) || [];
        list.push(s.id);
        childrenMap.set(s.parentId, list);
      }
    }

    const totalCountCache = new Map<string, number>();
    const computeTotalCount = (id: string, visited = new Set<string>()): number => {
      if (totalCountCache.has(id)) return totalCountCache.get(id)!;
      if (visited.has(id)) return 0;
      visited.add(id);

      let sum = directCountMap.get(id) || 0;
      const kids = childrenMap.get(id) || [];
      for (const kidId of kids) {
        sum += computeTotalCount(kidId, visited);
      }
      totalCountCache.set(id, sum);
      return sum;
    };

    const suitesWithTotals = suites.map((s) => ({
      ...s,
      totalCasesCount: computeTotalCount(s.id),
    }));

    // Count active (non-deleted) test cases without any suite and overall total
    const [unassignedCount, totalCount] = await Promise.all([
      this.prisma.testCase.count({
        where: {
          projectId,
          suiteId: null,
          deletedAt: null,
        },
      }),
      this.prisma.testCase.count({
        where: {
          projectId,
          deletedAt: null,
        },
      }),
    ]);

    return {
      suites: suitesWithTotals,
      counts: {
        total: totalCount,
        unassigned: unassignedCount,
      },
    };
  }

  async findOne(projectId: string, id: string) {
    const suite = await this.prisma.testSuite.findFirst({
      where: { id, projectId },
      include: {
        _count: {
          select: { testCases: true },
        },
        children: {
          include: {
            _count: {
              select: { testCases: true },
            },
          },
        },
      },
    });

    if (!suite) {
      throw new NotFoundException(`Test suite ${id} not found in project ${projectId}`);
    }

    return suite;
  }

  async create(projectId: string, dto: CreateTestSuiteDto) {
    return this.prisma.testSuite.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        parentId: dto.parentId || null,
        projectId,
      },
      include: {
        _count: {
          select: { testCases: true },
        },
      },
    });
  }

  async update(projectId: string, id: string, dto: UpdateTestSuiteDto) {
    await this.findOne(projectId, id);

    if (dto.parentId !== undefined && dto.parentId !== null) {
      if (dto.parentId === id) {
        throw new BadRequestException('Папка не может быть родителем самой себя');
      }
      // Prevent circular nesting (cannot move suite into one of its descendants)
      const allSuites = await this.prisma.testSuite.findMany({
        where: { projectId },
        select: { id: true, parentId: true },
      });
      const parentLookup = new Map(allSuites.map((s) => [s.id, s.parentId]));
      let cur: string | null | undefined = dto.parentId;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        if (cur === id) {
          throw new BadRequestException('Нельзя переместить папку внутрь её собственной подпапки');
        }
        seen.add(cur);
        cur = parentLookup.get(cur);
      }
    }

    return this.prisma.testSuite.update({
      where: { id },
      data: {
        name: dto.name ? dto.name.trim() : undefined,
        description: dto.description !== undefined ? dto.description?.trim() || null : undefined,
        parentId: dto.parentId !== undefined ? dto.parentId || null : undefined,
      },
      include: {
        _count: {
          select: {
            testCases: {
              where: { deletedAt: null },
            },
          },
        },
      },
    });
  }

  async remove(projectId: string, id: string) {
    await this.findOne(projectId, id);

    // Unassign test cases from this suite
    await this.prisma.testCase.updateMany({
      where: { suiteId: id, projectId },
      data: { suiteId: null },
    });

    return this.prisma.testSuite.delete({
      where: { id },
    });
  }
}
