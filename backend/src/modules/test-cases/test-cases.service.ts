import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateTestCaseDto } from './dto/create-test-case.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { BulkActionDto, FilterTestCaseDto } from './dto/filter-test-case.dto';

@Injectable()
export class TestCasesService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(projectId: string, dto: CreateTestCaseDto, userId?: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
    });
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found`);
    }

    const { steps, tagIds, ...caseData } = dto;

    const maxRes = await this.prisma.testCase.aggregate({
      where: { projectId },
      _max: { numericId: true },
    });
    const nextNumericId = (maxRes._max.numericId ?? 100000) + 1;

    const created = await this.prisma.testCase.create({
      data: {
        ...caseData,
        projectId,
        authorId: userId || null,
        numericId: nextNumericId,
        version: 1,
        tags: tagIds && tagIds.length > 0
          ? { connect: tagIds.map((id) => ({ id })) }
          : undefined,
        steps: steps && steps.length > 0
          ? {
              create: steps.map((step, idx) => ({
                action: step.action,
                expectedResult: step.expectedResult,
                stepOrder: step.stepOrder !== undefined ? step.stepOrder : idx,
                sharedTestCaseId: step.sharedTestCaseId || null,
              })),
            }
          : undefined,
      },
      include: {
        author: {
          select: { id: true, name: true, email: true },
        },
        steps: {
          orderBy: { stepOrder: 'asc' },
          include: {
            sharedTestCase: {
              select: {
                id: true,
                title: true,
                preConditions: true,
                steps: {
                  orderBy: { stepOrder: 'asc' },
                },
              },
            },
          },
        },
        tags: true,
      },
    });

    await this.prisma.testCaseVersion.create({
      data: {
        testCaseId: created.id,
        version: 1,
        title: created.title,
        description: created.description,
        preConditions: created.preConditions,
        postConditions: created.postConditions,
        priority: created.priority,
        status: created.status,
        stepsSnapshot: created.steps.map((s) => ({
          action: s.action,
          expectedResult: s.expectedResult,
          stepOrder: s.stepOrder,
        })),
        changedById: userId || null,
      },
    });

    return created;
  }

  async findAll(projectId: string, filter: FilterTestCaseDto, userId?: string) {
    const where: Prisma.TestCaseWhereInput = {
      projectId,
      deletedAt: filter.trashed === 'true' ? { not: null } : null,
    };

    if (filter.isFavorite === 'true') {
      if (userId) {
        where.favoritedBy = { some: { userId } };
      } else {
        where.isFavorite = true;
      }
    }

    if (filter.search) {
      const numericSearch = /^\d+$/.test(filter.search.trim())
        ? parseInt(filter.search.trim(), 10)
        : null;
      where.OR = [
        { title: { contains: filter.search, mode: 'insensitive' } },
        { description: { contains: filter.search, mode: 'insensitive' } },
        { automationId: { contains: filter.search, mode: 'insensitive' } },
        ...(numericSearch !== null ? [{ numericId: numericSearch }] : []),
      ];
    }

    if (filter.priority) {
      where.priority = filter.priority;
    }

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.workItemType) {
      where.workItemType = filter.workItemType;
    }

    if (filter.withoutLinks === 'true') {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { links: { equals: Prisma.DbNull } },
            { links: { equals: [] } },
          ],
        },
      ];
    }

    if (filter.isAutomated !== undefined) {
      where.isAutomated = filter.isAutomated === 'true';
    }

    if (filter.isShared !== undefined) {
      where.isShared = filter.isShared === 'true';
    }

    if (filter.tagId) {
      where.tags = {
        some: { id: filter.tagId },
      };
    }

    if (filter.suiteId) {
      if (filter.suiteId === 'root' || filter.suiteId === 'none') {
        where.suiteId = null;
      } else {
        // Include the selected suite and all of its nested child suites recursively
        const projectSuites = await this.prisma.testSuite.findMany({
          where: { projectId },
          select: { id: true, parentId: true },
        });
        const childrenByParent = new Map<string, string[]>();
        for (const s of projectSuites) {
          if (s.parentId) {
            const list = childrenByParent.get(s.parentId) || [];
            list.push(s.id);
            childrenByParent.set(s.parentId, list);
          }
        }
        const descendantIds = new Set<string>([filter.suiteId]);
        const queue = [filter.suiteId];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          for (const kid of childrenByParent.get(cur) || []) {
            if (!descendantIds.has(kid)) {
              descendantIds.add(kid);
              queue.push(kid);
            }
          }
        }
        where.suiteId = { in: Array.from(descendantIds) };
      }
    }

    const page = filter.page || 1;
    const limit = filter.limit || 50;
    const skip = (page - 1) * limit;

    const validSortFields = ['numericId', 'title', 'priority', 'status', 'createdAt', 'updatedAt', 'isAutomated', 'isShared'];
    const sortBy = validSortFields.includes(filter.sortBy) ? filter.sortBy : 'createdAt';
    const sortOrder = (filter.sortOrder?.toLowerCase() === 'asc') ? 'asc' : 'desc';

    const [items, total] = await Promise.all([
      this.prisma.testCase.findMany({
        where,
        include: {
          suite: {
            select: { id: true, name: true },
          },
          author: {
            select: { id: true, name: true, email: true },
          },
          steps: {
            orderBy: { stepOrder: 'asc' },
            include: {
              sharedTestCase: {
                select: {
                  id: true,
                  title: true,
                  preConditions: true,
                  steps: {
                    orderBy: { stepOrder: 'asc' },
                  },
                },
              },
            },
          },
          tags: true,
          ...(userId
            ? {
                favoritedBy: {
                  where: { userId },
                  select: { id: true },
                },
              }
            : {}),
        },
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      this.prisma.testCase.count({ where }),
    ]);

    const mappedItems = items.map((item: any) => {
      const { favoritedBy, ...rest } = item;
      return {
        ...rest,
        isFavorite: userId ? (favoritedBy?.length || 0) > 0 : Boolean(rest.isFavorite),
      };
    });

    return {
      items: mappedItems,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByNumericId(projectId: string, numericId: number) {
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new BadRequestException('Invalid numericId');
    }
    const found = await this.prisma.testCase.findFirst({
      where: { projectId, numericId, deletedAt: null },
      select: { id: true, numericId: true, title: true },
    });
    if (!found) {
      throw new NotFoundException(`Test case #${numericId} not found in project ${projectId}`);
    }
    return found;
  }

  async findOne(projectId: string, id: string, userId?: string) {
    const testCase = await this.prisma.testCase.findFirst({
      where: { id, projectId },
      include: {
        ...(userId
          ? {
              favoritedBy: {
                where: { userId },
                select: { id: true },
              },
            }
          : {}),
        steps: {
          orderBy: { stepOrder: 'asc' },
          include: {
            sharedTestCase: {
              select: {
                id: true,
                title: true,
                preConditions: true,
                steps: {
                  orderBy: { stepOrder: 'asc' },
                },
              },
            },
          },
        },
        tags: true,
        author: {
          select: { id: true, name: true, email: true },
        },
        versions: {
          orderBy: { version: 'desc' },
          include: {
            changedBy: {
              select: { id: true, name: true },
            },
          },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            size: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        project: {
          select: { id: true, name: true, key: true },
        },
        testResults: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            testRun: {
              select: { id: true, title: true, environment: true, createdAt: true },
            },
          },
        },
      },
    });

    if (!testCase) {
      throw new NotFoundException(`Test case with ID ${id} not found in project ${projectId}`);
    }

    const { favoritedBy, ...rest } = testCase as any;
    return {
      ...rest,
      isFavorite: userId ? (favoritedBy?.length || 0) > 0 : Boolean(rest.isFavorite),
    };
  }

  async update(projectId: string, id: string, dto: UpdateTestCaseDto, userId?: string) {
    await this.findOne(projectId, id);

    const { steps, tagIds, ...caseData } = dto;

    return this.prisma.$transaction(async (tx) => {
      // If steps are provided, replace all existing steps with the new ordered set
      if (steps !== undefined) {
        await tx.testStep.deleteMany({
          where: { testCaseId: id },
        });

        if (steps.length > 0) {
          await tx.testStep.createMany({
            data: steps.map((step, idx) => ({
              testCaseId: id,
              action: step.action,
              expectedResult: step.expectedResult,
              stepOrder: step.stepOrder !== undefined ? step.stepOrder : idx,
              sharedTestCaseId: step.sharedTestCaseId || null,
            })),
          });
        }
      }

      // Handle tags if provided
      let tagsUpdate = undefined;
      if (tagIds !== undefined) {
        tagsUpdate = {
          set: tagIds.map((tagId) => ({ id: tagId })),
        };
      }

      const updated = await tx.testCase.update({
        where: { id },
        data: {
          ...caseData,
          version: { increment: 1 },
          tags: tagsUpdate,
        },
        include: {
          author: {
            select: { id: true, name: true, email: true },
          },
          steps: {
            orderBy: { stepOrder: 'asc' },
            include: {
              sharedTestCase: {
                select: {
                  id: true,
                  title: true,
                  preConditions: true,
                  steps: {
                    orderBy: { stepOrder: 'asc' },
                  },
                },
              },
            },
          },
          tags: true,
        },
      });

      await tx.testCaseVersion.create({
        data: {
          testCaseId: updated.id,
          version: updated.version,
          title: updated.title,
          description: updated.description,
          preConditions: updated.preConditions,
          postConditions: updated.postConditions,
          priority: updated.priority,
          status: updated.status,
          stepsSnapshot: updated.steps.map((s) => ({
            action: s.action,
            expectedResult: s.expectedResult,
            stepOrder: s.stepOrder,
          })),
          changedById: userId || null,
        },
      });

      return updated;
    });
  }

  async remove(projectId: string, id: string) {
    await this.findOne(projectId, id);
    return this.prisma.testCase.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async restore(projectId: string, id: string) {
    await this.findOne(projectId, id);
    return this.prisma.testCase.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  async removePermanent(projectId: string, id: string) {
    await this.findOne(projectId, id);
    return this.prisma.testCase.delete({
      where: { id },
    });
  }

  async emptyTrash(projectId: string) {
    return this.prisma.testCase.deleteMany({
      where: { projectId, deletedAt: { not: null } },
    });
  }

  async toggleFavorite(
    projectId: string,
    id: string,
    isFavorite: boolean,
    userId?: string,
  ) {
    await this.findOne(projectId, id);
    if (userId) {
      if (isFavorite) {
        await this.prisma.userFavoriteTestCase.upsert({
          where: { userId_testCaseId: { userId, testCaseId: id } },
          create: { userId, testCaseId: id },
          update: {},
        });
      } else {
        await this.prisma.userFavoriteTestCase.deleteMany({
          where: { userId, testCaseId: id },
        });
      }
      return { id, isFavorite: Boolean(isFavorite) };
    }
    return this.prisma.testCase.update({
      where: { id },
      data: { isFavorite: Boolean(isFavorite) },
    });
  }

  async restoreVersion(
    projectId: string,
    id: string,
    targetVersionNumber: number,
    userId?: string,
  ) {
    if (!Number.isInteger(targetVersionNumber) || targetVersionNumber <= 0) {
      throw new BadRequestException('Invalid version number');
    }
    await this.findOne(projectId, id);

    const targetVersion = await this.prisma.testCaseVersion.findFirst({
      where: { testCaseId: id, version: targetVersionNumber },
    });
    if (!targetVersion) {
      throw new NotFoundException(`Version v${targetVersionNumber} not found`);
    }

    const snapshotSteps = Array.isArray(targetVersion.stepsSnapshot)
      ? (targetVersion.stepsSnapshot as Array<{
          action?: string;
          expectedResult?: string;
          stepOrder?: number;
        }>)
      : [];

    return this.prisma.$transaction(async (tx) => {
      await tx.testStep.deleteMany({ where: { testCaseId: id } });
      if (snapshotSteps.length > 0) {
        await tx.testStep.createMany({
          data: snapshotSteps.map((s, idx) => ({
            testCaseId: id,
            action: String(s.action ?? ''),
            expectedResult: String(s.expectedResult ?? ''),
            stepOrder: typeof s.stepOrder === 'number' ? s.stepOrder : idx,
          })),
        });
      }

      const updated = await tx.testCase.update({
        where: { id },
        data: {
          title: targetVersion.title,
          description: targetVersion.description,
          preConditions: targetVersion.preConditions,
          postConditions: targetVersion.postConditions,
          priority: targetVersion.priority,
          status: targetVersion.status,
          version: { increment: 1 },
        },
        include: {
          steps: { orderBy: { stepOrder: 'asc' } },
          tags: true,
          versions: {
            orderBy: { version: 'desc' },
            include: { changedBy: { select: { id: true, name: true } } },
          },
        },
      });

      await tx.testCaseVersion.create({
        data: {
          testCaseId: updated.id,
          version: updated.version,
          title: updated.title,
          description: updated.description,
          preConditions: updated.preConditions,
          postConditions: updated.postConditions,
          priority: updated.priority,
          status: updated.status,
          stepsSnapshot: updated.steps.map((s) => ({
            action: s.action,
            expectedResult: s.expectedResult,
            stepOrder: s.stepOrder,
          })),
          changedById: userId || null,
        },
      });

      return updated;
    });
  }

  async getComments(projectId: string, testCaseId: string) {
    await this.findOne(projectId, testCaseId);
    return this.prisma.comment.findMany({
      where: { testCaseId },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addComment(
    projectId: string,
    testCaseId: string,
    userId: string,
    dto: { content: string; mentions?: string[] },
  ) {
    const tc = await this.findOne(projectId, testCaseId);
    if (!dto.content?.trim()) {
      throw new BadRequestException('Текст комментария не может быть пустым');
    }
    const comment = await this.prisma.comment.create({
      data: {
        testCaseId,
        authorId: userId || null,
        content: dto.content.trim(),
        mentions: Array.isArray(dto.mentions) ? dto.mentions : [],
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });
    if (this.notifications && comment.mentions.length > 0) {
      await this.notifications.notifyMentions(
        projectId,
        testCaseId,
        tc.title,
        comment.author?.name || 'Пользователь',
        comment.mentions,
      );
    }
    return comment;
  }

  async deleteComment(projectId: string, testCaseId: string, commentId: string) {
    await this.findOne(projectId, testCaseId);
    await this.prisma.comment.deleteMany({
      where: { id: commentId, testCaseId },
    });
    return { success: true };
  }

  async bulkAction(projectId: string, dto: BulkActionDto) {
    const { caseIds, action, priority, status, tagId } = dto;

    if (!caseIds || caseIds.length === 0) {
      throw new BadRequestException('caseIds array cannot be empty');
    }

    // Verify all test cases belong to project
    const count = await this.prisma.testCase.count({
      where: { id: { in: caseIds }, projectId },
    });

    if (count !== caseIds.length) {
      throw new BadRequestException('One or more test cases do not belong to this project');
    }

    switch (action) {
      case 'DELETE':
        return this.prisma.testCase.updateMany({
          where: { id: { in: caseIds }, projectId },
          data: { deletedAt: new Date() },
        });

      case 'SET_PRIORITY':
        if (!priority) throw new BadRequestException('Priority is required for SET_PRIORITY');
        return this.prisma.testCase.updateMany({
          where: { id: { in: caseIds }, projectId },
          data: { priority },
        });

      case 'SET_STATUS':
        if (!status) throw new BadRequestException('Status is required for SET_STATUS');
        return this.prisma.testCase.updateMany({
          where: { id: { in: caseIds }, projectId },
          data: { status },
        });

      case 'ADD_TAG':
        if (!tagId) throw new BadRequestException('tagId is required for ADD_TAG');
        await Promise.all(
          caseIds.map((id) =>
            this.prisma.testCase.update({
              where: { id },
              data: {
                tags: { connect: { id: tagId } },
              },
            }),
          ),
        );
        return { success: true, count: caseIds.length };

      case 'REMOVE_TAG':
        if (!tagId) throw new BadRequestException('tagId is required for REMOVE_TAG');
        await Promise.all(
          caseIds.map((id) =>
            this.prisma.testCase.update({
              where: { id },
              data: {
                tags: { disconnect: { id: tagId } },
              },
            }),
          ),
        );
        return { success: true, count: caseIds.length };

      case 'SET_SUITE':
        await this.prisma.testCase.updateMany({
          where: { id: { in: caseIds }, projectId },
          data: { suiteId: dto.suiteId || null },
        });
        return { success: true, count: caseIds.length };

      default:
        throw new BadRequestException(`Unknown bulk action: ${action}`);
    }
  }

  async addAttachment(
    projectId: string,
    testCaseId: string,
    body: { fileName: string; mimeType: string; size: number; contentBase64: string },
  ) {
    await this.findOne(projectId, testCaseId);
    if (!body.fileName || !body.contentBase64) {
      throw new BadRequestException('fileName and contentBase64 are required');
    }
    return this.prisma.attachment.create({
      data: {
        testCaseId,
        fileName: body.fileName,
        mimeType: body.mimeType || 'application/octet-stream',
        size: body.size || 0,
        contentBase64: body.contentBase64,
      },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
    });
  }

  async getAttachment(projectId: string, testCaseId: string, attachmentId: string) {
    await this.findOne(projectId, testCaseId);
    const att = await this.prisma.attachment.findFirst({
      where: { id: attachmentId, testCaseId },
    });
    if (!att) {
      throw new NotFoundException(`Attachment ${attachmentId} not found`);
    }
    return att;
  }

  async deleteAttachment(projectId: string, testCaseId: string, attachmentId: string) {
    await this.findOne(projectId, testCaseId);
    await this.prisma.attachment.deleteMany({
      where: { id: attachmentId, testCaseId },
    });
    return { success: true };
  }

  async importCases(
    projectId: string,
    userId: string,
    body: {
      defaultSuiteId?: string | null;
      onDuplicate?: 'update' | 'skip';
      items: Array<{
        numericId?: number | string | null;
        title: string;
        description?: string;
        preConditions?: string;
        postConditions?: string;
        priority?: string;
        status?: string;
        workItemType?: string;
        duration?: string;
        isAutomated?: boolean;
        automationId?: string;
        sectionName?: string;
        tags?: string[];
        steps?: Array<{ action: string; expectedResult: string }>;
        links?: any[];
        parameters?: any[];
      }>;
    },
  ) {
    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('Нет тест-кейсов для импорта');
    }

    const onDuplicate = body.onDuplicate === 'skip' ? 'skip' : 'update';

    const maxAgg = await this.prisma.testCase.aggregate({
      where: { projectId },
      _max: { numericId: true },
    });
    let nextNumericId = Math.max(100000, maxAgg._max.numericId || 100000) + 1;

    // Cache existing cases by numericId in this project to preserve Test IT IDs safely
    const existingByNumericId = new Map<number, { id: string; version: number }>();
    if (typeof this.prisma.testCase.findMany === 'function') {
      const existingCases = await this.prisma.testCase.findMany({
        where: { projectId, numericId: { not: null } },
        select: { id: true, numericId: true, version: true },
      });
      for (const c of existingCases) {
        if (typeof c.numericId === 'number') {
          existingByNumericId.set(c.numericId, { id: c.id, version: c.version });
          if (c.numericId >= nextNumericId) {
            nextNumericId = c.numericId + 1;
          }
        }
      }
    }

    // Cache existing suites by (parentId + lowercase name) to support nested section paths
    const existingSuites = await this.prisma.testSuite.findMany({
      where: { projectId },
    });
    const suiteKey = (parentId: string | null, name: string) =>
      `${parentId || 'ROOT'}::${name.trim().toLowerCase()}`;
    const suiteMap = new Map<string, string>();
    const suiteByNameMap = new Map<string, string>();
    for (const s of existingSuites) {
      suiteMap.set(suiteKey(s.parentId || null, s.name), s.id);
      if (!suiteByNameMap.has(s.name.trim().toLowerCase())) {
        suiteByNameMap.set(s.name.trim().toLowerCase(), s.id);
      }
    }

    const resolveSuiteId = async (sectionName?: string): Promise<string | null> => {
      if (!sectionName || !sectionName.trim()) {
        return body.defaultSuiteId || null;
      }
      const parts = sectionName
        .split(/\s*(?:->|→|>|\\)\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length === 0) return body.defaultSuiteId || null;

      // Single-level section: reuse existing suite by name if defaultSuiteId isn't forcing a subtree
      if (parts.length === 1 && !body.defaultSuiteId) {
        const existingId = suiteByNameMap.get(parts[0].toLowerCase());
        if (existingId) return existingId;
      }

      let parentId: string | null = body.defaultSuiteId || null;
      for (const part of parts) {
        const k = suiteKey(parentId, part);
        if (suiteMap.has(k)) {
          parentId = suiteMap.get(k)!;
        } else {
          const createdSuite = await this.prisma.testSuite.create({
            data: {
              projectId,
              name: part,
              parentId,
            },
          });
          suiteMap.set(k, createdSuite.id);
          if (!suiteByNameMap.has(part.toLowerCase())) {
            suiteByNameMap.set(part.toLowerCase(), createdSuite.id);
          }
          parentId = createdSuite.id;
        }
      }
      return parentId;
    };

    // Cache existing tags by lowercase name
    const existingTags = await this.prisma.tag.findMany({
      where: { projectId },
    });
    const tagMap = new Map<string, string>();
    for (const t of existingTags) {
      tagMap.set(t.name.trim().toLowerCase(), t.id);
    }

    const validPriorities = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
    const validStatuses = new Set([
      'DRAFT',
      'ACTIVE',
      'DEPRECATED',
      'READY',
      'NOT_READY',
      'NEEDS_WORK',
    ]);
    const validTypes = new Set(['TEST_CASE', 'CHECKLIST', 'SHARED_STEP']);

    const parseNumericId = (raw: number | string | null | undefined): number | null => {
      if (raw === null || raw === undefined || raw === '') return null;
      if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
      const digits = String(raw).trim().replace(/[^\d]/g, '');
      if (!digits) return null;
      const num = parseInt(digits, 10);
      return Number.isSafeInteger(num) && num > 0 && num <= 2147483647 ? num : null;
    };

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of body.items) {
      if (!item.title || !item.title.trim()) continue;

      const explicitNumericId = parseNumericId(item.numericId);
      const existing = explicitNumericId !== null
        ? existingByNumericId.get(explicitNumericId)
        : undefined;

      if (existing && onDuplicate === 'skip') {
        skippedCount++;
        continue;
      }

      const suiteId = await resolveSuiteId(item.sectionName);

      const tagIds: string[] = [];
      if (Array.isArray(item.tags)) {
        for (const rawTag of item.tags) {
          const tName = String(rawTag).trim();
          if (!tName) continue;
          const tKey = tName.toLowerCase();
          if (tagMap.has(tKey)) {
            tagIds.push(tagMap.get(tKey)!);
          } else {
            const createdTag = await this.prisma.tag.create({
              data: { projectId, name: tName },
            });
            tagMap.set(tKey, createdTag.id);
            tagIds.push(createdTag.id);
          }
        }
      }

      const priority = validPriorities.has(String(item.priority).toUpperCase())
        ? (String(item.priority).toUpperCase() as any)
        : 'MEDIUM';
      const status = validStatuses.has(String(item.status).toUpperCase())
        ? (String(item.status).toUpperCase() as any)
        : 'READY';
      const workItemType = validTypes.has(String(item.workItemType).toUpperCase())
        ? (String(item.workItemType).toUpperCase() as any)
        : 'TEST_CASE';

      const steps = Array.isArray(item.steps)
        ? item.steps
            .filter((s) => s && (s.action?.trim() || s.expectedResult?.trim()))
            .map((s, idx) => ({
              action: s.action?.trim() || '',
              expectedResult: s.expectedResult?.trim() || '',
              stepOrder: idx + 1,
            }))
        : [];

      if (existing) {
        const nextVersion = existing.version + 1;
        await this.prisma.testCase.update({
          where: { id: existing.id },
          data: {
            suiteId,
            title: item.title.trim(),
            description: item.description ?? null,
            preConditions: item.preConditions ?? null,
            postConditions: item.postConditions ?? null,
            priority,
            status,
            workItemType,
            duration: item.duration || null,
            isAutomated: Boolean(item.isAutomated),
            automationId: item.automationId || null,
            links: item.links || undefined,
            parameters: item.parameters || undefined,
            deletedAt: null,
            version: nextVersion,
            tags: { set: tagIds.map((id) => ({ id })) },
            steps: {
              deleteMany: {},
              ...(steps.length > 0 ? { create: steps } : {}),
            },
          },
        });

        await this.prisma.testCaseVersion.create({
          data: {
            testCaseId: existing.id,
            version: nextVersion,
            title: item.title.trim(),
            description: item.description ?? null,
            preConditions: item.preConditions ?? null,
            postConditions: item.postConditions ?? null,
            priority,
            status,
            stepsSnapshot: steps,
            changedById: userId || null,
          },
        });

        existingByNumericId.set(explicitNumericId!, {
          id: existing.id,
          version: nextVersion,
        });
        updatedCount++;
        continue;
      }

      let assignedNumericId: number;
      if (explicitNumericId !== null) {
        assignedNumericId = explicitNumericId;
        if (assignedNumericId >= nextNumericId) {
          nextNumericId = assignedNumericId + 1;
        }
      } else {
        while (existingByNumericId.has(nextNumericId)) {
          nextNumericId++;
        }
        assignedNumericId = nextNumericId++;
      }

      const created = await this.prisma.testCase.create({
        data: {
          projectId,
          suiteId,
          authorId: userId || null,
          numericId: assignedNumericId,
          title: item.title.trim(),
          description: item.description || null,
          preConditions: item.preConditions || null,
          postConditions: item.postConditions || null,
          priority,
          status,
          workItemType,
          duration: item.duration || null,
          isAutomated: Boolean(item.isAutomated),
          automationId: item.automationId || null,
          links: item.links || undefined,
          parameters: item.parameters || undefined,
          tags: tagIds.length > 0 ? { connect: tagIds.map((id) => ({ id })) } : undefined,
          steps: steps.length > 0 ? { create: steps } : undefined,
        },
      });

      existingByNumericId.set(assignedNumericId, { id: created.id, version: 1 });

      await this.prisma.testCaseVersion.create({
        data: {
          testCaseId: created.id,
          version: 1,
          title: created.title,
          description: created.description,
          preConditions: created.preConditions,
          postConditions: created.postConditions,
          priority: created.priority,
          status: created.status,
          stepsSnapshot: steps,
          changedById: userId || null,
        },
      });

      importedCount++;
    }

    return {
      imported: importedCount,
      updated: updatedCount,
      skipped: skippedCount,
      totalProcessed: importedCount + updatedCount + skippedCount,
    };
  }
}
