import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PROJECT_ROLES_KEY } from '../decorators/project-roles.decorator';

@Injectable()
export class ProjectAccessGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.id) {
      throw new UnauthorizedException('Требуется авторизация');
    }

    const projectId: string | undefined = request.params?.projectId || request.params?.id;
    if (!projectId) {
      return true;
    }

    // Global ADMIN has unrestricted access across projects
    if (user.role === Role.ADMIN) {
      request.projectRole = Role.ADMIN;
      return true;
    }

    const member = await this.prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: user.id,
        },
      },
      select: { role: true },
    });

    if (!member) {
      throw new ForbiddenException('У вас нет доступа к этому проекту');
    }

    request.projectRole = member.role;

    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(PROJECT_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(member.role)) {
      throw new ForbiddenException('Недостаточно прав для выполнения этого действия в проекте');
    }

    return true;
  }
}
