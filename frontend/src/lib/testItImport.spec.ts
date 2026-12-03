import { describe, it, expect } from 'vitest';
import { parseTestItCsv, parseTestItJson } from './testItImport';

describe('Test IT Import Parsers', () => {
  it('parses Test IT CSV with semicolon delimiter and multi-row steps', () => {
    const csv = [
      '\uFEFFНаименование;Секция;Статус;Приоритет;Шаги;Ожидаемый результат;Теги;Автоматизирован',
      'Авторизация;Auth;Готов;Высокий;Открыть /login;Форма видна;"smoke, auth";Да',
      ';;;;Ввести пароль;Успешный вход;;',
    ].join('\n');

    const result = parseTestItCsv(csv);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Авторизация');
    expect(result[0].sectionName).toBe('Auth');
    expect(result[0].status).toBe('READY');
    expect(result[0].priority).toBe('HIGH');
    expect(result[0].isAutomated).toBe(true);
    expect(result[0].tags).toEqual(['smoke', 'auth']);
    expect(result[0].steps).toEqual([
      { action: 'Открыть /login', expectedResult: 'Форма видна' },
      { action: 'Ввести пароль', expectedResult: 'Успешный вход' },
    ]);
  });

  it('parses Test IT JSON workItems format', () => {
    const json = JSON.stringify({
      workItems: [
        {
          name: 'Чек-лист оплаты',
          entityTypeName: 'Checklist',
          state: 'NeedsWork',
          priority: 'Critical',
          section: { name: 'Billing' },
          tags: [{ name: 'payments' }],
          steps: [{ title: 'Проверить карту', expected: 'Оплата прошла' }],
        },
      ],
    });

    const result = parseTestItJson(json);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Чек-лист оплаты');
    expect(result[0].workItemType).toBe('CHECKLIST');
    expect(result[0].status).toBe('NEEDS_WORK');
    expect(result[0].priority).toBe('CRITICAL');
    expect(result[0].sectionName).toBe('Billing');
    expect(result[0].tags).toEqual(['payments']);
    expect(result[0].steps).toEqual([
      { action: 'Проверить карту', expectedResult: 'Оплата прошла' },
    ]);
  });
});
