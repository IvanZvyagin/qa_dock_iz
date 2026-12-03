import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from './audit.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBlocked: true,
        createdAt: true,
        _count: {
          select: {
            projectMembers: true,
            groupMemberships: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(
    actor: { id: string; name: string },
    dto: { name: string; email: string; password: string; role?: Role },
  ) {
    const email = dto.email?.trim().toLowerCase();
    const name = dto.name?.trim();
    if (!email || !name || !dto.password || dto.password.length < 6) {
      throw new BadRequestException('Укажите имя, email и пароль (минимум 6 символов)');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Пользователь с таким email уже существует');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    const created = await this.prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: dto.role || 'QA_ENGINEER',
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBlocked: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: created.id,
      details: { email: created.email, role: created.role },
    });

    return created;
  }

  async updateUser(
    actor: { id: string; name: string },
    targetUserId: string,
    dto: { name?: string; role?: Role; isBlocked?: boolean },
  ) {
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Пользователь не найден');
    }

    if (targetUserId === actor.id && dto.isBlocked === true) {
      throw new BadRequestException('Нельзя заблокировать собственный аккаунт');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.isBlocked !== undefined ? { isBlocked: dto.isBlocked } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBlocked: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: dto.isBlocked !== undefined ? (dto.isBlocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED') : 'USER_UPDATED',
      entityType: 'USER',
      entityId: updated.id,
      details: { email: updated.email, role: updated.role, isBlocked: updated.isBlocked },
    });

    return updated;
  }

  async resetPassword(
    actor: { id: string; name: string },
    targetUserId: string,
    newPassword: string,
  ) {
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('Пароль должен содержать минимум 6 символов');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Пользователь не найден');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: 'USER_PASSWORD_RESET',
      entityType: 'USER',
      entityId: targetUserId,
      details: { email: target.email },
    });

    return { success: true };
  }

  async deleteUser(actor: { id: string; name: string }, targetUserId: string) {
    if (targetUserId === actor.id) {
      throw new BadRequestException('Нельзя удалить собственный аккаунт');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Пользователь не найден');
    }

    await this.prisma.user.delete({ where: { id: targetUserId } });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: 'USER_DELETED',
      entityType: 'USER',
      entityId: targetUserId,
      details: { email: target.email, name: target.name },
    });

    return { success: true };
  }

  // --- User Groups ---

  async listGroups() {
    return this.prisma.userGroup.findMany({
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true, isBlocked: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createGroup(
    actor: { id: string; name: string },
    dto: { name: string; description?: string },
  ) {
    const name = dto.name?.trim();
    if (!name) {
      throw new BadRequestException('Название группы обязательно');
    }
    const existing = await this.prisma.userGroup.findUnique({ where: { name } });
    if (existing) {
      throw new ConflictException('Группа с таким названием уже существует');
    }

    const group = await this.prisma.userGroup.create({
      data: {
        name,
        description: dto.description?.trim() || null,
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true, isBlocked: true } },
          },
        },
      },
    });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: 'GROUP_CREATED',
      entityType: 'USER_GROUP',
      entityId: group.id,
      details: { name: group.name },
    });

    return group;
  }

  async updateGroup(groupId: string, dto: { name?: string; description?: string }) {
    const group = await this.prisma.userGroup.findUnique({ where: { id: groupId } });
    if (!group) {
      throw new NotFoundException('Группа не найдена');
    }
    return this.prisma.userGroup.update({
      where: { id: groupId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true, isBlocked: true } },
          },
        },
      },
    });
  }

  async deleteGroup(actor: { id: string; name: string }, groupId: string) {
    const group = await this.prisma.userGroup.findUnique({ where: { id: groupId } });
    if (!group) {
      throw new NotFoundException('Группа не найдена');
    }
    await this.prisma.userGroup.delete({ where: { id: groupId } });

    await this.audit.log({
      userId: actor.id,
      userName: actor.name,
      action: 'GROUP_DELETED',
      entityType: 'USER_GROUP',
      entityId: groupId,
      details: { name: group.name },
    });

    return { success: true };
  }

  async addGroupMember(groupId: string, userId: string) {
    const group = await this.prisma.userGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new NotFoundException('Группа не найдена');

    await this.prisma.userGroupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      create: { groupId, userId },
      update: {},
    });

    return this.prisma.userGroup.findUnique({
      where: { id: groupId },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true, isBlocked: true } },
          },
        },
      },
    });
  }

  async removeGroupMember(groupId: string, userId: string) {
    await this.prisma.userGroupMember.deleteMany({
      where: { groupId, userId },
    });
    return { success: true };
  }

  // --- Audit Logs ---

  async listAuditLogs(query: { action?: string; entityType?: string; limit?: number }) {
    const take = Math.min(Math.max(Number(query.limit) || 100, 1), 500);
    return this.prisma.auditLog.findMany({
      where: {
        ...(query.action ? { action: query.action } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
