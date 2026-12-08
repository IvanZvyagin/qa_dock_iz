import { describe, expect, it } from 'vitest';
import { buildAppUrl, parseAppUrl } from './urlRouting';

describe('urlRouting', () => {
  it('parses deep URLs for cases, plans, runs, and admin', () => {
    expect(parseAppUrl('/projects/QAD/cases/109467')).toEqual({
      projectKey: 'QAD',
      tab: 'test-cases',
      caseRef: '109467',
    });
    expect(parseAppUrl('/projects/QAD/plans/plan-uuid-1')).toEqual({
      projectKey: 'QAD',
      tab: 'test-plans',
      planId: 'plan-uuid-1',
    });
    expect(parseAppUrl('/projects/QAD/runs/run-uuid-9')).toEqual({
      projectKey: 'QAD',
      tab: 'test-runs',
      runId: 'run-uuid-9',
    });
    expect(parseAppUrl('/admin')).toEqual({ tab: 'admin' });
  });

  it('builds canonical deep URLs preferring numericId for test cases', () => {
    expect(
      buildAppUrl({
        projectKey: 'QAD',
        activeTab: 'test-cases',
        editingTestCaseId: 'uuid-1',
        editingTestCaseNumericId: 109467,
      }),
    ).toBe('/projects/QAD/cases/109467');

    expect(
      buildAppUrl({
        projectKey: 'QAD',
        activeTab: 'test-runs',
        activeTestRunId: 'run-42',
      }),
    ).toBe('/projects/QAD/runs/run-42');

    expect(
      buildAppUrl({
        projectKey: 'QAD',
        activeTab: 'test-plans',
        activeTestPlanId: 'plan-7',
      }),
    ).toBe('/projects/QAD/plans/plan-7');
  });
});
