import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TestResultStatus, TestRunStatus } from '@prisma/client';
import { TestRunsService } from './test-runs.service';

describe('TestRunsService', () => {
  let service: TestRunsService;
  let prismaMock: any;
  let storageMock: any;

  beforeEach(() => {
    prismaMock = {
      testPlan: {
        findFirst: jest.fn(),
      },
      testRun: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'run-new',
            ...data,
            testResults: data.testResults?.create || [],
          }),
        ),
        findFirst: jest.fn().mockResolvedValue({
          id: 'run-1',
          projectId: 'p1',
          testPlanId: 'plan-1',
          configurationId: null,
          title: 'Regression Run',
          environment: 'staging',
          testResults: [
            {
              id: 'res-1',
              testCaseId: 'tc-1',
              testPointId: 'pt-1',
              configurationId: 'cfg-chrome',
              status: TestResultStatus.FAILED,
            },
            {
              id: 'res-2',
              testCaseId: 'tc-1',
              testPointId: 'pt-2',
              configurationId: 'cfg-firefox',
              status: TestResultStatus.BLOCKED,
            },
            {
              id: 'res-3',
              testCaseId: 'tc-2',
              testPointId: 'pt-3',
              configurationId: 'cfg-chrome',
              status: TestResultStatus.PASSED,
            },
          ],
        }),
        update: jest.fn().mockResolvedValue({
          id: 'run-1',
          title: 'Regression Run',
          status: TestRunStatus.COMPLETED,
        }),
      },
      testResult: {
        findFirst: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      testResultAttachment: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'att-1', ...data }),
        ),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({ id: 'att-1' }),
      },
      testPoint: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    storageMock = {
      save: jest.fn().mockResolvedValue({
        storageKey: 'p1/run-1/uuid.png',
        fileName: 'screenshot.png',
        mimeType: 'image/png',
        size: 1234,
      }),
      createReadStream: jest.fn().mockReturnValue({ pipe: jest.fn() }),
      isSafeForInlineDisplay: jest.fn().mockReturnValue(true),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    service = new TestRunsService(prismaMock, undefined, undefined, storageMock);
  });

  it('initializes new test run results with NOT_STARTED status instead of BLOCKED', async () => {
    await service.create('p1', 'user-1', {
      title: 'Smoke Run',
      testCaseIds: ['tc-1', 'tc-2'],
    });

    expect(prismaMock.testRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          testResults: {
            create: [
              { testCaseId: 'tc-1', status: TestResultStatus.NOT_STARTED },
              { testCaseId: 'tc-2', status: TestResultStatus.NOT_STARTED },
            ],
          },
        }),
      }),
    );
  });

  it('preserves multi-configuration test points when creating a run from a testPlanId', async () => {
    prismaMock.testPlan.findFirst.mockResolvedValue({
      id: 'plan-1',
      testPoints: [
        { id: 'pt-1', testCaseId: 'tc-1', configurationId: 'cfg-chrome' },
        { id: 'pt-2', testCaseId: 'tc-1', configurationId: 'cfg-firefox' },
      ],
      testCases: [{ id: 'tc-1' }],
    });

    await service.create('p1', 'user-1', {
      title: 'Multi-config Run',
      testPlanId: 'plan-1',
    });

    expect(prismaMock.testRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          testResults: {
            create: [
              {
                testCaseId: 'tc-1',
                testPointId: 'pt-1',
                configurationId: 'cfg-chrome',
                status: TestResultStatus.NOT_STARTED,
              },
              {
                testCaseId: 'tc-1',
                testPointId: 'pt-2',
                configurationId: 'cfg-firefox',
                status: TestResultStatus.NOT_STARTED,
              },
            ],
          },
        }),
      }),
    );
  });

  it('reruns FAILED and BLOCKED results preserving testPointId, configurationId, and parentRunId', async () => {
    const rerun = await service.rerun('p1', 'run-1', { id: 'user-1', name: 'QA' }, {});

    expect(prismaMock.testRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          projectId: 'p1',
          parentRunId: 'run-1',
          title: 'Regression Run (перезапуск)',
          status: TestRunStatus.IN_PROGRESS,
          testResults: {
            create: [
              {
                testCaseId: 'tc-1',
                testPointId: 'pt-1',
                configurationId: 'cfg-chrome',
                status: TestResultStatus.NOT_STARTED,
              },
              {
                testCaseId: 'tc-1',
                testPointId: 'pt-2',
                configurationId: 'cfg-firefox',
                status: TestResultStatus.NOT_STARTED,
              },
            ],
          },
        }),
      }),
    );
    expect(rerun.stats.total).toBe(2);
    expect(rerun.stats.notStarted).toBe(2);
  });

  it('rejects rerun when no results match requested statuses', async () => {
    await expect(
      service.rerun('p1', 'run-1', { id: 'user-1' }, { statuses: [TestResultStatus.SKIPPED] }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.testRun.create).not.toHaveBeenCalled();
  });

  it('uploads and removes result evidence attachments scoped to project and run', async () => {
    prismaMock.testResult.findFirst.mockResolvedValue({ id: 'res-1' });

    const created = await service.addResultAttachment('p1', 'run-1', 'res-1', 'user-1', {
      originalname: 'screenshot.png',
      mimetype: 'image/png',
      buffer: Buffer.from('png'),
    });

    expect(storageMock.save).toHaveBeenCalledWith('p1/run-1', expect.any(Object));
    expect(created.fileName).toBe('screenshot.png');

    prismaMock.testResultAttachment.findFirst.mockResolvedValue({
      id: 'att-1',
      storageKey: 'p1/run-1/uuid.png',
    });

    const removed = await service.removeResultAttachment('p1', 'run-1', 'res-1', 'att-1');
    expect(removed).toEqual({ deleted: true });
    expect(storageMock.remove).toHaveBeenCalledWith('p1/run-1/uuid.png');
  });

  it('rejects uploading attachment to a result outside the project/run', async () => {
    prismaMock.testResult.findFirst.mockResolvedValue(null);

    await expect(
      service.addResultAttachment('p1', 'run-1', 'foreign-res', 'user-1', {
        originalname: 'a.png',
        buffer: Buffer.from('x'),
      }),
    ).rejects.toThrow(NotFoundException);
    expect(storageMock.save).not.toHaveBeenCalled();
  });

  it('rejects updating a testResult that does not belong to the run (prevents IDOR)', async () => {
    prismaMock.testResult.findFirst.mockResolvedValue(null);

    await expect(
      service.updateResult('p1', 'run-1', 'foreign-result-id', {
        status: TestResultStatus.PASSED,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(prismaMock.testResult.update).not.toHaveBeenCalled();
  });

  it('completes the run when the last NOT_STARTED result is marked BLOCKED', async () => {
    prismaMock.testResult.findFirst.mockResolvedValue({ id: 'res-1' });
    prismaMock.testResult.update.mockResolvedValue({
      id: 'res-1',
      status: TestResultStatus.BLOCKED,
      testPointId: 'pt-1',
    });
    prismaMock.testResult.count.mockResolvedValue(0); // 0 NOT_STARTED remaining

    await service.updateResult('p1', 'run-1', 'res-1', {
      status: TestResultStatus.BLOCKED,
    });

    expect(prismaMock.testResult.count).toHaveBeenCalledWith({
      where: { testRunId: 'run-1', status: TestResultStatus.NOT_STARTED },
    });
    expect(prismaMock.testRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: { status: TestRunStatus.COMPLETED },
    });
  });
});
