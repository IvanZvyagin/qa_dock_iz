import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { assertSafeOutboundUrl } from '../../common/utils/url-safety';

@Injectable()
export class IntegrationsService {
  constructor(private prisma: PrismaService) {}

  async list(projectId: string) {
    return this.prisma.projectIntegration.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        projectId: true,
        type: true,
        name: true,
        baseUrl: true,
        projectKey: true,
        username: true,
        isActive: true,
        config: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async create(
    projectId: string,
    dto: {
      type: string;
      name: string;
      baseUrl: string;
      projectKey?: string;
      apiToken?: string;
      username?: string;
      isActive?: boolean;
      config?: any;
    },
  ) {
    if (!dto.name?.trim() || !dto.baseUrl?.trim() || !dto.type?.trim()) {
      throw new BadRequestException('type, name and baseUrl are required');
    }
    assertSafeOutboundUrl(dto.baseUrl);
    return this.prisma.projectIntegration.create({
      data: {
        projectId,
        type: dto.type.toUpperCase(),
        name: dto.name.trim(),
        baseUrl: dto.baseUrl.trim().replace(/\/+$/, ''),
        projectKey: dto.projectKey?.trim() || null,
        apiToken: dto.apiToken?.trim() || null,
        username: dto.username?.trim() || null,
        isActive: dto.isActive ?? true,
        config: dto.config ?? undefined,
      },
      select: {
        id: true,
        projectId: true,
        type: true,
        name: true,
        baseUrl: true,
        projectKey: true,
        username: true,
        isActive: true,
        config: true,
        createdAt: true,
      },
    });
  }

  async update(
    projectId: string,
    id: string,
    dto: {
      name?: string;
      baseUrl?: string;
      projectKey?: string;
      apiToken?: string;
      username?: string;
      isActive?: boolean;
      config?: any;
    },
  ) {
    const existing = await this.prisma.projectIntegration.findFirst({
      where: { id, projectId },
    });
    if (!existing) throw new NotFoundException('Integration not found');
    if (dto.baseUrl !== undefined) {
      assertSafeOutboundUrl(dto.baseUrl);
    }

    return this.prisma.projectIntegration.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.baseUrl !== undefined ? { baseUrl: dto.baseUrl.trim().replace(/\/+$/, '') } : {}),
        ...(dto.projectKey !== undefined ? { projectKey: dto.projectKey?.trim() || null } : {}),
        ...(dto.apiToken !== undefined && dto.apiToken !== '' ? { apiToken: dto.apiToken.trim() } : {}),
        ...(dto.username !== undefined ? { username: dto.username?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.config !== undefined ? { config: dto.config } : {}),
      },
      select: {
        id: true,
        projectId: true,
        type: true,
        name: true,
        baseUrl: true,
        projectKey: true,
        username: true,
        isActive: true,
        config: true,
        updatedAt: true,
      },
    });
  }

  async remove(projectId: string, id: string) {
    const existing = await this.prisma.projectIntegration.findFirst({
      where: { id, projectId },
    });
    if (!existing) throw new NotFoundException('Integration not found');
    await this.prisma.projectIntegration.delete({ where: { id } });
    return { deleted: true };
  }

  async createIssue(
    projectId: string,
    integrationId: string,
    dto: {
      summary: string;
      description?: string;
      testResultId?: string;
    },
  ) {
    const integration = await this.prisma.projectIntegration.findFirst({
      where: { id: integrationId, projectId, isActive: true },
    });
    if (!integration) throw new NotFoundException('Active integration not found');
    assertSafeOutboundUrl(integration.baseUrl);

    let issueUrl = '';
    let issueKey = '';
    let mode: 'api' | 'prefill' = 'prefill';

    if (integration.type === 'JIRA') {
      if (integration.apiToken && integration.username && integration.projectKey) {
        try {
          const auth = Buffer.from(`${integration.username}:${integration.apiToken}`).toString('base64');
          const res = await fetch(`${integration.baseUrl}/rest/api/2/issue`, {
            method: 'POST',
            headers: {
              Authorization: `Basic ${auth}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              fields: {
                project: { key: integration.projectKey },
                summary: dto.summary,
                description: dto.description || '',
                issuetype: { name: 'Bug' },
              },
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (res.ok) {
            const data: any = await res.json();
            issueKey = data.key || '';
            issueUrl = `${integration.baseUrl}/browse/${issueKey}`;
            mode = 'api';
          }
        } catch {
          // fallback to prefill URL
        }
      }
      if (!issueUrl) {
        const params = new URLSearchParams({
          summary: dto.summary,
          description: dto.description || '',
        });
        if (integration.projectKey) params.set('pid', integration.projectKey);
        issueUrl = `${integration.baseUrl}/secure/CreateIssueDetails!init.jspa?${params.toString()}`;
      }
    } else if (integration.type === 'YOUTRACK') {
      if (integration.apiToken && integration.projectKey) {
        try {
          const res = await fetch(`${integration.baseUrl}/api/issues?fields=idReadable`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${integration.apiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              project: { shortName: integration.projectKey },
              summary: dto.summary,
              description: dto.description || '',
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (res.ok) {
            const data: any = await res.json();
            issueKey = data.idReadable || '';
            issueUrl = `${integration.baseUrl}/issue/${issueKey}`;
            mode = 'api';
          }
        } catch {
          // fallback to prefill URL
        }
      }
      if (!issueUrl) {
        const params = new URLSearchParams({
          summary: dto.summary,
          description: dto.description || '',
        });
        if (integration.projectKey) params.set('project', integration.projectKey);
        issueUrl = `${integration.baseUrl}/newIssue?${params.toString()}`;
      }
    } else {
      throw new BadRequestException('Issue creation is supported only for JIRA and YOUTRACK');
    }

    if (dto.testResultId && issueUrl) {
      await this.prisma.testResult.updateMany({
        where: { id: dto.testResultId, testRun: { projectId } },
        data: { defectUrl: issueUrl },
      });
    }

    return { issueUrl, issueKey, mode };
  }
}
