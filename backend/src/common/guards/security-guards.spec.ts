import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import * as crypto from 'crypto';
import { ProjectAccessGuard } from './project-access.guard';
import { ApiTokenOrJwtGuard } from './api-token-or-jwt.guard';
import { PROJECT_ADMIN_ROLES, PROJECT_AUTHOR_ROLES } from '../decorators/project-roles.decorator';
import { assertSafeOutboundUrl } from '../utils/url-safety';

function makeContext(request: any, roles?: Role[]) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
    _roles: roles,
  } as any;
}

describe('ProjectAccessGuard', () => {
  let prismaMock: any;
  let reflectorMock: any;
  let guard: ProjectAccessGuard;

  beforeEach(() => {
    prismaMock = {
      projectMember: {
        findUnique: jest.fn(),
      },
    };
    reflectorMock = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    };
    guard = new ProjectAccessGuard(prismaMock, reflectorMock as Reflector);
  });

  it('allows global ADMIN without querying project membership', async () => {
    const req = { user: { id: 'u1', role: Role.ADMIN }, params: { projectId: 'p1' } };
    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);
    expect(prismaMock.projectMember.findUnique).not.toHaveBeenCalled();
  });

  it('rejects non-member with ForbiddenException (prevents IDOR)', async () => {
    prismaMock.projectMember.findUnique.mockResolvedValue(null);
    const req = { user: { id: 'u2', role: Role.QA_ENGINEER }, params: { projectId: 'other-prj' } };
    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });

  it('allows VIEWER on read routes but blocks VIEWER on write routes', async () => {
    prismaMock.projectMember.findUnique.mockResolvedValue({ role: Role.VIEWER });
    const req = { user: { id: 'u3', role: Role.QA_ENGINEER }, params: { projectId: 'p1' } };

    // Read route (no ProjectRoles metadata)
    reflectorMock.getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);

    // Write route
    reflectorMock.getAllAndOverride.mockReturnValue(PROJECT_AUTHOR_ROLES);
    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });

  it('blocks QA_ENGINEER from ADMIN-only project settings routes', async () => {
    prismaMock.projectMember.findUnique.mockResolvedValue({ role: Role.QA_ENGINEER });
    reflectorMock.getAllAndOverride.mockReturnValue(PROJECT_ADMIN_ROLES);
    const req = { user: { id: 'u4', role: Role.QA_ENGINEER }, params: { id: 'p1' } };
    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });
});

describe('ApiTokenOrJwtGuard', () => {
  let prismaMock: any;
  let guard: ApiTokenOrJwtGuard;

  beforeEach(() => {
    prismaMock = {
      apiToken: {
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      projectMember: {
        findUnique: jest.fn(),
      },
    };
    guard = new ApiTokenOrJwtGuard(prismaMock);
  });

  it('accepts valid project PrivateToken matching projectId', async () => {
    const raw = 'qad_live_secret123';
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    prismaMock.apiToken.findFirst.mockResolvedValue({
      id: 'tok-1',
      name: 'CI',
      projectId: 'p1',
      userId: null,
      tokenHash: hash,
    });

    const req = {
      params: { projectId: 'p1' },
      headers: { authorization: `PrivateToken ${raw}` },
    };

    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);
    expect(prismaMock.apiToken.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tok-1' } }),
    );
  });

  it('rejects project API token used against another project', async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue({
      id: 'tok-1',
      name: 'CI',
      projectId: 'p1',
      userId: null,
    });

    const req = {
      params: { projectId: 'p2' },
      headers: { authorization: 'Bearer qad_live_secret123' },
    };

    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(ForbiddenException);
  });

  it('rejects invalid API token with UnauthorizedException', async () => {
    prismaMock.apiToken.findFirst.mockResolvedValue(null);
    const req = {
      params: { projectId: 'p1' },
      headers: { authorization: 'PrivateToken bad_token' },
    };
    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(UnauthorizedException);
  });
});

describe('assertSafeOutboundUrl (SSRF protection)', () => {
  const prevEnv = process.env.ALLOW_PRIVATE_WEBHOOKS;

  afterEach(() => {
    if (prevEnv === undefined) delete process.env.ALLOW_PRIVATE_WEBHOOKS;
    else process.env.ALLOW_PRIVATE_WEBHOOKS = prevEnv;
  });

  it('allows public https webhook URLs', () => {
    delete process.env.ALLOW_PRIVATE_WEBHOOKS;
    expect(() => assertSafeOutboundUrl('https://hooks.slack.com/services/T00/B00/XXX')).not.toThrow();
  });

  it('blocks localhost, Docker internal hostnames, and AWS metadata IPs by default', () => {
    delete process.env.ALLOW_PRIVATE_WEBHOOKS;
    expect(() => assertSafeOutboundUrl('http://localhost:8080/admin')).toThrow(BadRequestException);
    expect(() => assertSafeOutboundUrl('http://keycloak:8080/realms/qa-dock')).toThrow(BadRequestException);
    expect(() => assertSafeOutboundUrl('http://169.254.169.254/latest/meta-data/')).toThrow(BadRequestException);
    expect(() => assertSafeOutboundUrl('http://192.168.1.10/api')).toThrow(BadRequestException);
    expect(() => assertSafeOutboundUrl('file:///etc/passwd')).toThrow(BadRequestException);
  });

  it('allows private URLs when ALLOW_PRIVATE_WEBHOOKS=true (on-prem)', () => {
    process.env.ALLOW_PRIVATE_WEBHOOKS = 'true';
    expect(() => assertSafeOutboundUrl('http://192.168.1.10:8080/jira')).not.toThrow();
  });
});
