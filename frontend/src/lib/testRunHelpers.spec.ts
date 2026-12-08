import { describe, expect, it } from 'vitest';
import {
  buildClipboardScreenshotName,
  buildDefectPayload,
  formatFileSize,
} from './testRunHelpers';

describe('testRunHelpers', () => {
  it('prefills Jira/YouTrack bug payload with case ID, failed step, configuration, actual result, logs, and attachments', () => {
    const payload = buildDefectPayload({
      runTitle: 'Регресс 2.4',
      runId: 'run-42',
      environment: 'staging',
      configurationName: 'Chrome / Windows 11',
      failureReason: 'PRODUCT_BUG',
      testCase: {
        numericId: 109467,
        title: 'Авторизация Аннотатора',
        preConditions: 'Создан активный пользователь',
        steps: [
          { id: 's1', action: 'Открыть страницу логина', expectedResult: 'Форма открыта' },
          { id: 's2', action: 'Нажать Войти', expectedResult: 'Переход на главную' },
        ],
      },
      stepResults: { s1: 'PASSED', s2: 'FAILED' },
      actualResult: 'Ошибка 500 при клике на Войти',
      errorLogs: 'POST /auth/login -> 500 Internal Server Error',
      attachments: [{ fileName: 'screenshot-error.png' }],
    });

    expect(payload.summary).toBe('[QA Dock] #109467 Авторизация Аннотатора');
    expect(payload.description).toContain('Конфигурация: Chrome / Windows 11');
    expect(payload.description).toContain('Причина: Баг продукта');
    expect(payload.description).toContain('Шаг 2 [FAILED]: Нажать Войти');
    expect(payload.description).toContain('Ожидаемый результат: Переход на главную');
    expect(payload.description).not.toContain('Шаг 1');
    expect(payload.description).toContain('Ошибка 500 при клике на Войти');
    expect(payload.description).toContain('POST /auth/login -> 500 Internal Server Error');
    expect(payload.description).toContain('- screenshot-error.png');
  });

  it('formats file sizes cleanly in Russian units', () => {
    expect(formatFileSize(512)).toBe('512 Б');
    expect(formatFileSize(2048)).toBe('2.0 КБ');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 МБ');
  });

  it('generates timestamped clipboard screenshot filename by MIME type', () => {
    const date = new Date(2026, 11, 9, 14, 5, 9);
    expect(buildClipboardScreenshotName('image/png', date)).toBe('screenshot-20261209-140509.png');
    expect(buildClipboardScreenshotName('image/jpeg', date)).toBe('screenshot-20261209-140509.jpg');
  });
});
