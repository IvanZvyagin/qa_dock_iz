import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { PROJECT_AUTHOR_ROLES } from '../decorators/project-roles.decorator';

/**
 * Authenticates CI/CD automation ingestion endpoints via either:
 *  - Authorization: PrivateToken <qad_live_... | qad_usr_...>
 *  - Authorization: Bearer <qad_live_... | qad_usr_...>
 *  - X-API-Key: <qad_live_... | qad_usr_...>
 *  - Standard Authorization: Bearer <JWT> (with project write/execution role check)
 */
@Injectable()
export class ApiTokenOrJwtGuard implements CanActivate {
  private readonly jwtGuard = new (AuthGuard('jwt'))();

  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const projectId: string | undefined = request.params?.projectId;
    const authHeader: string = String(request.headers?.authorization || '').trim();
    const apiKeyHeader: string = String(request.headers?.['x-api-key'] || '').trim();

    let rawApiToken: string | null = null;
    if (apiKeyHeader) {
      rawApiToken = apiKeyHeader;
    } else if (/^PrivateToken\s+/i.test(authHeader)) {
      rawApiToken = authHeader.replace(/^PrivateToken\s+/i, '').trim();
    } else if (/^Bearer\s+qad_(live|usr)_/i.test(authHeader)) {
      rawApiToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    }

    if (rawApiToken) {
      return this.validateApiToken(rawApiToken, projectId, request);
    }

    // Fallback to standard JWT authentication
    try {
      const ok = await this.jwtGuard.canActivate(context);
      if (!ok) {
        throw new UnauthorizedException('Требуется API-токен (PrivateToken / qad_...) или JWT');
      }
    } catch {
      throw new UnauthorizedException('Требуется API-токен (PrivateToken / qad_...) или JWT');
    }

    const user = request.user;
    if (!user?.id) {
      throw new UnauthorizedException('Пользователь не авторизован');
    }
    if (user.role === Role.ADMIN) return true;

    if (projectId) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: user.id } },
        select: { role: true },
      });
      if (!member || !PROJECT_AUTHOR_ROLES.includes(member.role)) {
        throw new ForbiddenException('Недостаточно прав для отправки результатов автотестов в проект');
      }
    }

    return true;
  }

  private async validateApiToken(
    rawToken: string,
    projectId: string | undefined,
    request: any,
  ): Promise<boolean> {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const token = await this.prisma.apiToken.findFirst({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, isBlocked: true },
        },
      },
    });

    if (!token) {
      throw new UnauthorizedException('Неверный или отозванный API-токен');
    }

    // Project-scoped token must match target project
    if (token.projectId) {
      if (projectId && token.projectId !== projectId) {
        throw new ForbiddenException('API-токен принадлежит другому проекту');
      }
    } else if (token.userId) {
      // Personal token: verify user is active and has write/execution access to project
      if (!token.user || token.user.isBlocked) {
        throw new UnauthorizedException('Владелец API-токена заблокирован');
      }
      if (token.user.role !== Role.ADMIN && projectId) {
        const member = await this.prisma.projectMember.findUnique({
          where: { projectId_userId: { projectId, userId: token.userId } },
          select: { role: true },
        });
        if (!member || !PROJECT_AUTHOR_ROLES.includes(member.role)) {
          throw new ForbiddenException('У владельца токена нет прав отправки результатов в этот проект');
        }
      }
      request.user = token.user;
    }

    request.apiToken = { id: token.id, name: token.name, projectId: token.projectId };

    // Best-effort lastUsedAt update (do not block ingestion on write failure)
    this.prisma.apiToken
      .update({
        where: { id: token.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});

    return true;
  }
}
