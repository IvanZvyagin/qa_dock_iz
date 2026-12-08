import { NotFoundException } from '@nestjs/common';
import { TestResultStatus, TestRunStatus } from '@prisma/client';
import { TestRunsService } from './test-runs.service';

describe('TestRunsService', () => {
  let service: TestRunsService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      testRun: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'run-1', ...data })),
        findFirst: jest.fn().mockResolvedValue({
          id: 'run-1',
          projectId: 'p1',
          title: 'Regression Run',
          testResults: [
            { id: 'res-1', status: TestResultStatus.NOT_STARTED },
            { id: 'res-2', status: TestResultStatus.PASSED },
          ],
        }),
        update: jest.fn().mockResolvedValue({ id: 'run-1', title: 'Regression Run', status: TestRunStatus.COMPLETED }),
      },
      testResult: {
        findFirst: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      testPoint: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    service = new TestRunsService(prismaMock);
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

  it('rejects updating a testResult that does not belong to the run (prevents IDOR)', async () => {
    prismaMock.testResult.findFirst.mockResolvedValue(null);

    await expect(
      service.updateResult('p1', 'run-1', 'foreign-result-id', { status: TestResultStatus.PASSED }),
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

    await service.updateResult('p1', 'run-1', 'res-1', { status: TestResultStatus.BLOCKED });

    expect(prismaMock.testResult.count).toHaveBeenCalledWith({
      where: { testRunId: 'run-1', status: TestResultStatus.NOT_STARTED },
    });
    expect(prismaMock.testRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: { status: TestRunStatus.COMPLETED },
    });
  });
});
