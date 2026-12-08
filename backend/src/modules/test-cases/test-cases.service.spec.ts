import { TestCasesService } from './test-cases.service';

describe('TestCasesService', () => {
  let service: TestCasesService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      testCase: {
        aggregate: jest.fn().mockResolvedValue({ _max: { numericId: 100005 } }),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: `tc-${data.numericId}`,
            ...data,
          }),
        ),
        update: jest.fn().mockImplementation(({ where, data }) =>
          Promise.resolve({
            id: where.id,
            ...data,
          }),
        ),
      },
      testSuite: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'suite-1', name: 'Auth' }),
      },
      tag: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'tag-1', name: 'smoke' }),
      },
      testCaseVersion: {
        create: jest.fn().mockResolvedValue({ id: 'ver-1' }),
        findFirst: jest.fn(),
      },
      testStep: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      userFavoriteTestCase: {
        upsert: jest.fn().mockResolvedValue({ id: 'fav-tc-1' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn().mockImplementation((fn: any) => fn(prismaMock)),
    };
    prismaMock.testCase.findFirst = jest.fn().mockResolvedValue({ id: 'tc-1', projectId: 'prj-1' });
    service = new TestCasesService(prismaMock);
  });

  it('imports Test IT cases with sequential 6-digit numericId, auto-created suite and tag', async () => {
    const res = await service.importCases('prj-1', 'user-1', {
      items: [
        {
          title: 'Login test',
          sectionName: 'Auth',
          tags: ['smoke'],
          priority: 'HIGH',
          status: 'READY',
          steps: [{ action: 'Open /login', expectedResult: 'Form visible' }],
        },
        {
          title: 'Logout test',
          sectionName: 'Auth',
          priority: 'LOW',
        },
      ],
    });

    expect(res.imported).toBe(2);
    expect(prismaMock.testSuite.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.tag.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.testCase.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          numericId: 100006,
          title: 'Login test',
          suiteId: 'suite-1',
        }),
      }),
    );
    expect(prismaMock.testCase.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          numericId: 100007,
          title: 'Logout test',
        }),
      }),
    );
    expect(prismaMock.testCaseVersion.create).toHaveBeenCalledTimes(2);
  });

  it('preserves explicit Test IT numericId and updates or skips duplicates', async () => {
    prismaMock.testCase.findMany.mockResolvedValue([
      { id: 'existing-109467', numericId: 109467, version: 2 },
    ]);

    const updatedRes = await service.importCases('prj-1', 'user-1', {
      onDuplicate: 'update',
      items: [
        {
          numericId: 109467,
          title: 'Авторизация Аннотатора (обновлённый)',
          sectionName: 'ГК МЦ Платформа Разметки',
          priority: 'MEDIUM',
          status: 'NEEDS_WORK',
        },
        {
          numericId: 109468,
          title: 'Новый кейс с родным ID',
          sectionName: 'ГК МЦ Платформа Разметки',
        },
      ],
    });

    expect(updatedRes.updated).toBe(1);
    expect(updatedRes.imported).toBe(1);
    expect(prismaMock.testCase.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'existing-109467' },
        data: expect.objectContaining({
          title: 'Авторизация Аннотатора (обновлённый)',
          version: 3,
        }),
      }),
    );
    expect(prismaMock.testCase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          numericId: 109468,
          title: 'Новый кейс с родным ID',
        }),
      }),
    );

    const skippedRes = await service.importCases('prj-1', 'user-1', {
      onDuplicate: 'skip',
      items: [{ numericId: 109467, title: 'Should be skipped' }],
    });
    expect(skippedRes.skipped).toBe(1);
    expect(skippedRes.imported).toBe(0);
  });

  it('restores a previous test case version snapshot and records a new version entry', async () => {
    prismaMock.testCaseVersion.findFirst.mockResolvedValue({
      id: 'ver-1',
      testCaseId: 'tc-1',
      version: 1,
      title: 'Старый заголовок',
      description: 'Старое описание',
      preConditions: null,
      postConditions: null,
      priority: 'HIGH',
      status: 'ACTIVE',
      stepsSnapshot: [{ action: 'Шаг 1', expectedResult: 'ОК', stepOrder: 0 }],
    });
    prismaMock.testCase.update.mockResolvedValue({
      id: 'tc-1',
      version: 4,
      title: 'Старый заголовок',
      description: 'Старое описание',
      preConditions: null,
      postConditions: null,
      priority: 'HIGH',
      status: 'ACTIVE',
      steps: [{ action: 'Шаг 1', expectedResult: 'ОК', stepOrder: 0 }],
    });

    const restored = await service.restoreVersion('prj-1', 'tc-1', 1, 'user-1');
    expect(restored.title).toBe('Старый заголовок');
    expect(prismaMock.testStep.deleteMany).toHaveBeenCalledWith({ where: { testCaseId: 'tc-1' } });
    expect(prismaMock.testStep.createMany).toHaveBeenCalledWith({
      data: [{ testCaseId: 'tc-1', action: 'Шаг 1', expectedResult: 'ОК', stepOrder: 0 }],
    });
    expect(prismaMock.testCaseVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          testCaseId: 'tc-1',
          version: 4,
          title: 'Старый заголовок',
        }),
      }),
    );
  });

  it('stores test case favorites per user via userFavoriteTestCase', async () => {
    const res = await service.toggleFavorite('prj-1', 'tc-1', true, 'user-7');
    expect(res).toEqual({ id: 'tc-1', isFavorite: true });
    expect(prismaMock.userFavoriteTestCase.upsert).toHaveBeenCalledWith({
      where: { userId_testCaseId: { userId: 'user-7', testCaseId: 'tc-1' } },
      create: { userId: 'user-7', testCaseId: 'tc-1' },
      update: {},
    });
  });
});
