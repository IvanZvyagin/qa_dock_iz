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
      userFavoriteProject: {
        upsert: jest.fn().mockResolvedValue({ id: 'fav-1' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      testCase: {
        findMany: jest.fn().mockResolvedValue([{ id: 'tc-1', numericId: 109467, title: 'Auth' }]),
      },
      testPlan: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      testRun: {
        findMany: jest.fn().mockResolvedValue([]),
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

  it('toggles personal project favorite per user without mutating global project state', async () => {
    const added = await service.toggleFavorite('prj-1', 'user-1', true);
    expect(added).toEqual({ id: 'prj-1', isFavorite: true });
    expect(prismaMock.userFavoriteProject.upsert).toHaveBeenCalledWith({
      where: { userId_projectId: { userId: 'user-1', projectId: 'prj-1' } },
      create: { userId: 'user-1', projectId: 'prj-1' },
      update: {},
    });

    const removed = await service.toggleFavorite('prj-1', 'user-1', false);
    expect(removed).toEqual({ id: 'prj-1', isFavorite: false });
    expect(prismaMock.userFavoriteProject.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', projectId: 'prj-1' },
    });
  });

  it('searches project test cases by #numericId prefix, plans, and runs', async () => {
    const res = await service.searchProject('prj-1', '#109467');
    expect(res.testCases).toHaveLength(1);
    expect(prismaMock.testCase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          projectId: 'prj-1',
          deletedAt: null,
          OR: expect.arrayContaining([{ numericId: 109467 }]),
        }),
      }),
    );
  });
});
