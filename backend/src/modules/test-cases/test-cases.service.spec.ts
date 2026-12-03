import { TestCasesService } from './test-cases.service';

describe('TestCasesService', () => {
  let service: TestCasesService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      testCase: {
        aggregate: jest.fn().mockResolvedValue({ _max: { numericId: 100005 } }),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: `tc-${data.numericId}`,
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
});
