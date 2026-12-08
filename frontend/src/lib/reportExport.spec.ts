import { describe, expect, it } from 'vitest';
import { buildTestPlanHtmlReport, buildTestRunHtmlReport } from './reportExport';

describe('reportExport', () => {
  it('builds XSS-safe HTML report for a test run with stats and configurations', () => {
    const html = buildTestRunHtmlReport(
      {
        title: 'Регресс <script>alert(1)</script>',
        environment: 'staging',
        stats: { total: 2, passed: 1, failed: 1, blocked: 0, skipped: 0, notStarted: 0, passRate: '50.0%' },
        testResults: [
          {
            status: 'FAILED',
            configuration: { name: 'Chrome' },
            failureReason: 'PRODUCT_BUG',
            actualResult: 'Ошибка 500',
            defectUrl: 'https://jira.example.com/browse/BUG-1',
            testCase: { numericId: 109467, title: 'Вход', priority: 'HIGH' },
          },
        ],
      },
      'QA Dock',
    );

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('#109467');
    expect(html).toContain('Chrome');
    expect(html).toContain('Баг продукта');
    expect(html).toContain('50.0%');
  });

  it('builds HTML report for a test plan with points, suites, and assignees', () => {
    const html = buildTestPlanHtmlReport(
      {
        title: 'Релиз 3.0',
        build: '3.0.12',
        testPoints: [
          {
            status: 'PASSED',
            testCaseVersion: 3,
            testCase: { numericId: 100001, title: 'Авторизация' },
            testPlanSuite: { name: 'Auth' },
            configuration: { name: 'Firefox' },
            assignee: { name: 'Анна' },
          },
        ],
      },
      'QA Dock',
    );

    expect(html).toContain('Релиз 3.0');
    expect(html).toContain('3.0.12');
    expect(html).toContain('Firefox');
    expect(html).toContain('Анна');
    expect(html).toContain('100.0%');
  });
});
