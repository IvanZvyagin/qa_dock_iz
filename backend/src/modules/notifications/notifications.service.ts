import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { assertSafeOutboundUrl } from '../../common/utils/url-safety';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private prisma: PrismaService) {}

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { ok: true };
  }

  async createNotification(data: {
    userId: string;
    projectId?: string;
    type: string;
    title: string;
    message: string;
    link?: string;
  }) {
    try {
      return await this.prisma.notification.create({ data });
    } catch (err) {
      this.logger.warn(`Failed to create notification: ${err}`);
      return null;
    }
  }

  async notifyMentions(
    projectId: string,
    testCaseId: string,
    testCaseTitle: string,
    authorName: string,
    mentions: string[],
  ) {
    if (!mentions || mentions.length === 0) return;
    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          { name: { in: mentions, mode: 'insensitive' } },
          { email: { in: mentions, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    for (const u of users) {
      await this.createNotification({
        userId: u.id,
        projectId,
        type: 'MENTION',
        title: `Упоминание от ${authorName}`,
        message: `Вас упомянули в комментарии к тест-кейсу «${testCaseTitle}»`,
        link: `test-case:${testCaseId}`,
      });
    }
  }

  async dispatchWebhooks(projectId: string, event: string, payload: Record<string, any>) {
    try {
      const webhooks = await this.prisma.webhook.findMany({
        where: { projectId, isActive: true },
      });
      const matching = webhooks.filter(
        (w) => w.events.includes(event) || w.events.includes('*'),
      );
      if (matching.length === 0) return;

      const bodyObj = {
        event,
        projectId,
        timestamp: new Date().toISOString(),
        ...payload,
      };

      for (const wh of matching) {
        try {
          assertSafeOutboundUrl(wh.url);
        } catch (err: any) {
          this.logger.warn(`Blocked unsafe webhook URL for ${wh.name}: ${err.message}`);
          continue;
        }
        let bodyStr = JSON.stringify(bodyObj);
        if (wh.url.includes('hooks.slack.com')) {
          bodyStr = JSON.stringify({
            text: `[QA Dock] *${event}*: ${payload.title || payload.message || JSON.stringify(payload)}`,
          });
        } else if (wh.url.includes('api.telegram.org')) {
          bodyStr = JSON.stringify({
            text: `[QA Dock] ${event}: ${payload.title || payload.message || ''}`,
          });
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-QADock-Event': event,
        };
        if (wh.secret) {
          const sig = crypto
            .createHmac('sha256', wh.secret)
            .update(bodyStr)
            .digest('hex');
          headers['X-QADock-Signature'] = `sha256=${sig}`;
        }

        fetch(wh.url, {
          method: 'POST',
          headers,
          body: bodyStr,
          signal: AbortSignal.timeout(5000),
        }).catch((err) => {
          this.logger.warn(`Webhook ${wh.name} (${wh.url}) failed: ${err.message}`);
        });
      }
    } catch (err) {
      this.logger.warn(`dispatchWebhooks error: ${err}`);
    }
  }
}
