import { TestPlansService } from './test-plans.service';

describe('TestPlansService.importPlan', () => {
  let service: TestPlansService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      testCase: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'tc-uuid-1', numericId: 109467, title: 'Авторизация Аннотатора', version: 2 },
        ]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: `tc-new-${data.numericId}`, ...data }),
        ),
      },
      configuration: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: `cfg-${data.name}`, ...data }),
        ),
      },
      projectMember: {
        findMany: jest.fn().mockResolvedValue([
          { user: { id: 'user-lana', name: 'Лана Л', email: 'lana@example.com' } },
        ]),
      },
      testPlan: {
        create: jest.fn().mockResolvedValue({ id: 'plan-1', title: 'Регресс' }),
        update: jest.fn().mockResolvedValue({ id: 'plan-1' }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'plan-1',
          projectId: 'prj-1',
          title: 'Регресс',
          suites: [],
          testPoints: [],
          testRuns: [],
        }),
      },
      testPlanSuite: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: `ps-${data.name}`, ...data }),
        ),
      },
      testPoint: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    service = new TestPlansService(prismaMock);
  });

  it('matches points strictly by Test IT numericId and skips missing when createMissingCases is false', async () => {
    const res = await service.importPlan('prj-1', 'user-1', {
      title: 'Регресс UAT',
      createMissingCases: false,
      items: [
        {
          numericId: 109467,
          title: 'Авторизация Аннотатора',
          suiteName: 'ГК МЦ Платформа Разметки',
          configurationName: 'Chrome / UAT',
          status: 'PASSED',
          assigneeName: 'Лана Л',
        },
        {
          numericId: 999999,
          title: 'Несуществующий кейс',
          suiteName: 'ГК МЦ Платформа Разметки',
        },
      ],
    });

    expect(res.matchedPoints).toBe(1);
    expect(res.unmatchedCount).toBe(1);
    expect(res.unmatched[0]).toEqual({ numericId: 999999, title: 'Несуществующий кейс' });
    expect(prismaMock.testCase.create).not.toHaveBeenCalled();
    expect(prismaMock.testPoint.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          testPlanId: 'plan-1',
          testCaseId: 'tc-uuid-1',
          testCaseVersion: 2,
          configurationId: 'cfg-Chrome / UAT',
          assigneeId: 'user-lana',
          status: 'PASSED',
        }),
      ],
    });
  });

  it('creates missing test cases preserving their exact Test IT numericId when createMissingCases is true', async () => {
    const res = await service.importPlan('prj-1', 'user-1', {
      title: 'Регресс UAT',
      createMissingCases: true,
      items: [
        {
          numericId: 109467,
          title: 'Авторизация Аннотатора',
          suiteName: 'Авторизация',
        },
        {
          numericId: 109468,
          title: 'Новый кейс из плана',
          suiteName: 'Авторизация',
        },
      ],
    });

    expect(res.matchedPoints).toBe(2);
    expect(res.createdCases).toBe(1);
    expect(res.unmatchedCount).toBe(0);
    expect(prismaMock.testCase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          numericId: 109468,
          title: 'Новый кейс из плана',
        }),
      }),
    );
  });
});
