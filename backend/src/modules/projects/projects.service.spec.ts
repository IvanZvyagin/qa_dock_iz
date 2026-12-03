import { ForbiddenException } from '@nestjs/common';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      project: {
        findUnique: jest.fn().mockResolvedValue({ id: 'prj-1', name: 'Demo', members: [] }),
        delete: jest.fn().mockResolvedValue({ id: 'prj-1' }),
      },
      projectMember: {
        findUnique: jest.fn(),
      },
      apiToken: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'tok-1',
            name: data.name,
            prefix: data.prefix,
            createdAt: new Date(),
          }),
        ),
      },
    };
    service = new ProjectsService(prismaMock);
  });

  it('forbids non-admin user from deleting a project', async () => {
    prismaMock.projectMember.findUnique.mockResolvedValue({ role: 'QA_ENGINEER' });

    await expect(
      service.remove('prj-1', { id: 'user-2', role: 'QA_ENGINEER' }),
    ).rejects.toThrow(ForbiddenException);
    expect(prismaMock.project.delete).not.toHaveBeenCalled();
  });

  it('allows global ADMIN to delete a project', async () => {
    await service.remove('prj-1', { id: 'admin-1', role: 'ADMIN' });
    expect(prismaMock.project.delete).toHaveBeenCalledWith({ where: { id: 'prj-1' } });
  });

  it('allows project ADMIN member to delete a project', async () => {
    prismaMock.projectMember.findUnique.mockResolvedValue({ role: 'ADMIN' });
    await service.remove('prj-1', { id: 'user-1', role: 'QA_ENGINEER' });
    expect(prismaMock.project.delete).toHaveBeenCalledWith({ where: { id: 'prj-1' } });
  });

  it('creates API token with qad_live_ prefix and returns rawToken once', async () => {
    const res = await service.createToken('prj-1', 'GitLab CI');
    expect(res.rawToken).toMatch(/^qad_live_[a-f0-9]{48}$/);
    expect(res.prefix).toBe(`${res.rawToken.slice(0, 16)}...`);
  });
});
