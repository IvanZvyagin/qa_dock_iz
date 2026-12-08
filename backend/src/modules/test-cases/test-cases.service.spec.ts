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
      },
    };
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
});
