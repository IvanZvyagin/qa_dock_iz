import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  userId?: string | null;
  userName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, any>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: input.userId || null,
          userName: input.userName || null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId || null,
          details: input.details ?? undefined,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to write audit log (${input.action}): ${err.message}`);
    }
  }
}
