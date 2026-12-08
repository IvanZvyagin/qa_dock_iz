import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  parseTestItCsv,
  parseTestItJson,
  parseTestItXlsx,
  parseTestItPlanXlsx,
  parseExcelHyperlinkFormula,
} from './testItImport';

describe('Test IT Import Parsers', () => {
  it('parses Test IT CSV with semicolon delimiter and multi-row steps', () => {
    const csv = [
      '\uFEFFID;Наименование;Секция;Статус;Приоритет;Шаги;Ожидаемый результат;Теги;Автоматизирован',
      '109467;Авторизация;Auth;Готов;Высокий;Открыть /login;Форма видна;"smoke, auth";Да',
      ';;;;;Ввести пароль;Успешный вход;;',
    ].join('\n');

    const result = parseTestItCsv(csv);
    expect(result).toHaveLength(1);
    expect(result[0].numericId).toBe(109467);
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

  it('parses real Test IT 16-column XLSX export with hyperlink, multi-row preconditions, steps and singular Тег', async () => {
    const aoa = [
      [
        'ID',
        'Расположение',
        'Наименование',
        'Автоматизирован',
        'Предусловия',
        'Шаги',
        'Постусловия',
        'Ожидаемый результат',
        'Тестовые данные',
        'Комментарии',
        'Итерации',
        'Приоритет',
        'Статус',
        'Дата создания',
        'Автор',
        'Тег',
      ],
      [
        109467,
        'ГК МЦ Платформа Разметки',
        'Авторизация пользователя с ролью "Аннотатор"',
        'Нет',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'Средний',
        'Требуется доработка',
        '10/1/2026 08:48:05',
        'Лана Л',
        'uat, auth',
      ],
      ['', '', '', '', 'Существует подтвержденная учетная запись.', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', 'Пользователю назначена роль "Аннотатор".', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', 'Открыта страница авторизации на стенде UAT', '', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', 'Нажать на кнопку "Авторизоваться"', '', 'Переход на страницу ЕСИА', '', '', '', '', '', '', ''],
      ['', '', '', '', '', 'Ввести логин пользователя.', '', 'Логин отображается в поле', 'user@example.com', '', '', '', '', '', ''],
      ['', '', '', '', '', '', 'Выйти из системы', '', '', '', '', '', '', '', '', ''],
    ];

    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    sheet['C2'].l = { Target: 'http://tmslt-1.video.rt.ru/projects/95924/tests/109467' };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'WorkItems');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const result = await parseTestItXlsx(buf);
    expect(result).toHaveLength(1);
    expect(result[0].numericId).toBe(109467);
    expect(result[0].sectionName).toBe('ГК МЦ Платформа Разметки');
    expect(result[0].title).toBe('Авторизация пользователя с ролью "Аннотатор"');
    expect(result[0].isAutomated).toBe(false);
    expect(result[0].priority).toBe('MEDIUM');
    expect(result[0].status).toBe('NEEDS_WORK');
    expect(result[0].tags).toEqual(['uat', 'auth']);
    expect(result[0].links).toEqual([
      {
        title: 'Test IT #109467',
        url: 'http://tmslt-1.video.rt.ru/projects/95924/tests/109467',
      },
    ]);
    expect(result[0].preConditions).toBe(
      [
        'Существует подтвержденная учетная запись.',
        'Пользователю назначена роль "Аннотатор".',
        'Открыта страница авторизации на стенде UAT',
      ].join('\n'),
    );
    expect(result[0].postConditions).toBe('Выйти из системы');
    expect(result[0].steps).toEqual([
      {
        action: 'Нажать на кнопку "Авторизоваться"',
        expectedResult: 'Переход на страницу ЕСИА',
      },
      {
        action: 'Ввести логин пользователя.\n\nТестовые данные:\nuser@example.com',
        expectedResult: 'Логин отображается в поле',
      },
    ]);
  });

  it('parses Test IT Test Plan XLSX with ID, suite, configuration and status', async () => {
    const aoa = [
      ['ID', 'Сьют', 'Наименование', 'Конфигурация', 'Статус выполнения', 'Тестировщик'],
      [109467, 'Авторизация', 'Авторизация Аннотатора', 'Chrome / UAT', 'Пройден', 'Лана Л'],
      [109468, 'Авторизация', 'Проверка ролей', 'Firefox / UAT', 'Провален', 'Лана Л'],
    ];

    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'TestPoints');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const points = await parseTestItPlanXlsx(buf);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({
      numericId: 109467,
      suiteName: 'Авторизация',
      title: 'Авторизация Аннотатора',
      configurationName: 'Chrome / UAT',
      status: 'PASSED',
      assigneeName: 'Лана Л',
    });
    expect(points[1]).toMatchObject({
      numericId: 109468,
      status: 'FAILED',
    });
  });

  it('parses Test IT JSON workItems format including globalId', () => {
    const json = JSON.stringify({
      workItems: [
        {
          globalId: 109500,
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
    expect(result[0].numericId).toBe(109500);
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

  it('extracts title and url from Excel =HYPERLINK(...) formula cells without cached value', async () => {
    expect(
      parseExcelHyperlinkFormula(
        '=HYPERLINK("http://tmslt-1.video.rt.ru/projects/95924/tests/109504", "Авторизация с ролью ""Аннотатор""")',
      ),
    ).toEqual({
      url: 'http://tmslt-1.video.rt.ru/projects/95924/tests/109504',
      text: 'Авторизация с ролью "Аннотатор"',
    });

    expect(
      parseExcelHyperlinkFormula(
        'HYPERLINK("http://tms/tests/110491";"Проверка прав доступа")',
      ),
    ).toEqual({
      url: 'http://tms/tests/110491',
      text: 'Проверка прав доступа',
    });

    // Build real XLSX where C2 is a raw XML formula cell with NO cached <v> tag (exactly like Test IT / EPPlus exports)
    const sheet: XLSX.WorkSheet = XLSX.utils.aoa_to_sheet([
      ['ID', 'Расположение', 'Наименование', 'Приоритет', 'Статус'],
      [109504, 'Ардос -> Ролевая модель -> Аннотатор', '', 'Средний', 'Требуется доработка'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'WorkItems');
    const baseBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const cfb = XLSX.CFB.read(new Uint8Array(baseBuf), { type: 'array' });
    const entry = XLSX.CFB.find(cfb, '/xl/worksheets/sheet1.xml')!;
    const rawXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>
<row r="1">
  <c r="A1" t="inlineStr"><is><t>ID</t></is></c>
  <c r="B1" t="inlineStr"><is><t>Расположение</t></is></c>
  <c r="C1" t="inlineStr"><is><t>Наименование</t></is></c>
  <c r="D1" t="inlineStr"><is><t>Приоритет</t></is></c>
  <c r="E1" t="inlineStr"><is><t>Статус</t></is></c>
</row>
<row r="2">
  <c r="A2"><v>109504</v></c>
  <c r="B2" t="inlineStr"><is><t>Ардос -&gt; Ролевая модель -&gt; Аннотатор</t></is></c>
  <c r="C2"><f>HYPERLINK("http://tmslt-1.video.rt.ru/projects/95924/tests/109504","Авторизация пользователя с ролью ""Аннотатор""")</f></c>
  <c r="D2" t="inlineStr"><is><t>Средний</t></is></c>
  <c r="E2" t="inlineStr"><is><t>Требуется доработка</t></is></c>
</row>
</sheetData>
</worksheet>`;
    entry.content = new TextEncoder().encode(rawXml);
    const patchedBuf = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }) as ArrayBuffer;

    const parsed = await parseTestItXlsx(patchedBuf);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].numericId).toBe(109504);
    expect(parsed[0].title).toBe('Авторизация пользователя с ролью "Аннотатор"');
    expect(parsed[0].sectionName).toBe('Ардос -> Ролевая модель -> Аннотатор');
    expect(parsed[0].links).toEqual([
      {
        title: 'Test IT #109504',
        url: 'http://tmslt-1.video.rt.ru/projects/95924/tests/109504',
      },
    ]);
  });
});
