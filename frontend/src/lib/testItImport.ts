import type * as XLSXTypes from 'xlsx';

export interface ParsedCase {
  numericId?: number;
  title: string;
  description?: string;
  preConditions?: string;
  postConditions?: string;
  priority?: string;
  status?: string;
  workItemType?: string;
  duration?: string;
  isAutomated?: boolean;
  automationId?: string;
  sectionName?: string;
  authorName?: string;
  tags?: string[];
  steps?: Array<{ action: string; expectedResult: string }>;
  links?: Array<{ title: string; url: string }>;
  parameters?: any[];
}

export interface ParsedPlanPoint {
  numericId?: number;
  title: string;
  suiteName?: string;
  configurationName?: string;
  status?: 'NOT_STARTED' | 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED';
  assigneeName?: string;
  priority?: string;
  isAutomated?: boolean;
  preConditions?: string;
  postConditions?: string;
  steps?: Array<{ action: string; expectedResult: string }>;
}

interface RichCell {
  text: string;
  hyperlink?: string;
}

export const mapPriority = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['critical', 'highest', 'критический', 'наивысший', 'блокер'].includes(v)) return 'CRITICAL';
  if (['high', 'высокий'].includes(v)) return 'HIGH';
  if (['low', 'lowest', 'низкий', 'наименьший'].includes(v)) return 'LOW';
  return 'MEDIUM';
};

export const mapStatus = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['ready', 'готов'].includes(v)) return 'READY';
  if (['notready', 'not_ready', 'не готов'].includes(v)) return 'NOT_READY';
  if (['needswork', 'needs_work', 'требуется доработка', 'нужна доработка'].includes(v)) return 'NEEDS_WORK';
  if (['draft', 'черновик'].includes(v)) return 'DRAFT';
  if (['deprecated', 'устарел'].includes(v)) return 'DEPRECATED';
  if (['active', 'активен'].includes(v)) return 'ACTIVE';
  return 'READY';
};

export const mapType = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['checklist', 'чек-лист', 'чеклист'].includes(v)) return 'CHECKLIST';
  if (['sharedstep', 'shared_step', 'общий шаг', 'общие шаги'].includes(v)) return 'SHARED_STEP';
  return 'TEST_CASE';
};

export const mapPointStatus = (
  val?: string,
): 'NOT_STARTED' | 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED' => {
  const v = (val || '').trim().toLowerCase();
  if (['passed', 'пройден', 'успешно', 'ok'].includes(v)) return 'PASSED';
  if (['failed', 'провален', 'ошибка', 'не пройден'].includes(v)) return 'FAILED';
  if (['blocked', 'заблокирован', 'блок'].includes(v)) return 'BLOCKED';
  if (['skipped', 'пропущен'].includes(v)) return 'SKIPPED';
  return 'NOT_STARTED';
};

export const parseNumericId = (raw?: string | number | null): number | undefined => {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  const s = String(raw).trim();
  if (!s) return undefined;
  // Exact integer or prefix like TC-109467 / #109467
  const direct = s.match(/^(?:[a-zа-яё_-]*#?\s*)?(\d+)$/i);
  if (direct) {
    const n = parseInt(direct[1], 10);
    if (Number.isSafeInteger(n) && n > 0 && n <= 2147483647) return n;
  }
  return undefined;
};

const extractMarkdownLink = (raw: string): { text: string; url?: string } => {
  const m = raw.trim().match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
  if (m) return { text: m[1].trim(), url: m[2].trim() };
  return { text: raw.trim() };
};

const extractIdFromUrl = (url?: string): number | undefined => {
  if (!url) return undefined;
  const m = url.match(/\/(?:tests|workitems|work-items)\/(\d+)/i);
  return m ? parseNumericId(m[1]) : undefined;
};

/**
 * Parses Excel HYPERLINK formulas like:
 *   =HYPERLINK("http://tms/projects/1/tests/109467", "Авторизация с ролью ""Аннотатор""")
 *   HYPERLINK("http://tms/projects/1/tests/109467";"Название")
 * Test IT Excel exports often omit cached <v> values on formula cells, so SheetJS only populates cell.f.
 */
export function parseExcelHyperlinkFormula(
  formula?: string | null,
): { url?: string; text?: string } | null {
  if (!formula) return null;
  const trimmed = String(formula).trim();
  const match = trimmed.match(/^=?\s*(?:_xlfn\.)?HYPERLINK\s*\(([\s\S]*)\)\s*$/i);
  if (!match) return null;

  const argsStr = match[1];
  const args: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    const next = argsStr[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',' || ch === ';') {
        args.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
  }
  if (current.length > 0 || args.length > 0) {
    args.push(current.trim());
  }

  const url = args[0] || undefined;
  const text = args[1] || undefined;
  if (!url && !text) return null;
  return { url, text };
}

function stripHtmlOrXml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractRichCell(cell: XLSXTypes.CellObject | undefined): RichCell {
  if (!cell) return { text: '' };

  let text = '';
  let hyperlink = cell.l?.Target ? String(cell.l.Target).trim() : undefined;

  // 1. Standard formatted / raw cell value (ignore stub cells with t === 'z', where SheetJS sets v: 0)
  if (cell.t !== 'z') {
    const rawVal =
      cell.w !== undefined && cell.w !== null && String(cell.w).trim() !== ''
        ? String(cell.w).trim()
        : cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== ''
          ? String(cell.v).trim()
          : '';

    if (rawVal) {
      const fromValFormula = parseExcelHyperlinkFormula(rawVal);
      if (fromValFormula) {
        text = fromValFormula.text || '';
        if (!hyperlink && fromValFormula.url) hyperlink = fromValFormula.url;
      } else {
        text = rawVal;
      }
    }
  }

  // 2. Excel formula cell (e.g. =HYPERLINK("url", "friendly name")) — Test IT often omits cached <v>
  if (cell.f) {
    const parsedFormula = parseExcelHyperlinkFormula(cell.f);
    if (parsedFormula) {
      if (!hyperlink && parsedFormula.url) {
        hyperlink = parsedFormula.url;
      }
      // Prefer friendly_name from HYPERLINK formula whenever cached text is empty, stubbed, or just the raw URL
      if (
        parsedFormula.text &&
        (!text || text === '0' || text === parsedFormula.url || /^https?:\/\//i.test(text))
      ) {
        text = parsedFormula.text;
      }
    }
  }

  // 3. Rich text / HTML fallback (e.g. styled runs inside Excel shared strings)
  if (!text && cell.t !== 'z' && typeof cell.r === 'string' && cell.r.trim()) {
    text = stripHtmlOrXml(cell.r);
  }
  if (!text && cell.t !== 'z' && typeof cell.h === 'string' && cell.h.trim()) {
    text = stripHtmlOrXml(cell.h);
  }

  // 4. Hyperlink display / tooltip fallback (only if it's not a bare URL)
  if (!text && cell.l?.Tooltip && !/^https?:\/\//i.test(cell.l.Tooltip.trim())) {
    text = String(cell.l.Tooltip).trim();
  }

  return { text, hyperlink };
}

export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > semiCount && tabCount > commaCount
      ? '\t'
      : semiCount >= commaCount
        ? ';'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

function worksheetToRichRows(
  sheet: XLSXTypes.WorkSheet,
  XLSX: typeof XLSXTypes,
): RichCell[][] {
  const ref = sheet['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const rows: RichCell[][] = [];

  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: RichCell[] = [];
    let hasContent = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const rich = extractRichCell(sheet[addr]);
      if (rich.text || rich.hyperlink) hasContent = true;
      row.push(rich);
    }
    if (hasContent) rows.push(row);
  }
  return rows;
}

function findHeaderRowIndex(rows: RichCell[][]): number {
  const headerKeywords = [
    'наименование',
    'название',
    'title',
    'name',
    'расположение',
    'секция',
    'раздел',
    'шаги',
    'предусловия',
    'ожидаемый результат',
    'сьют',
    'набор',
    'конфигурация',
  ];
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const cells = rows[i].map((c) => c.text.toLowerCase().trim());
    const hits = cells.filter((c) =>
      c === 'id' || headerKeywords.some((kw) => c === kw || c.includes(kw)),
    ).length;
    if (hits >= 2) return i;
  }
  return 0;
}

function findColumn(
  headers: string[],
  exactCandidates: string[],
  containsCandidates: string[] = [],
): number {
  const exactIdx = headers.findIndex((h) => exactCandidates.includes(h));
  if (exactIdx >= 0) return exactIdx;
  if (containsCandidates.length > 0) {
    return headers.findIndex((h) => containsCandidates.some((c) => h.includes(c)));
  }
  return -1;
}

export function parseTestItRichRows(rows: RichCell[][]): ParsedCase[] {
  if (rows.length < 2) return [];

  const headerIdx = findHeaderRowIndex(rows);
  const headers = rows[headerIdx].map((h) => h.text.toLowerCase().trim());

  const colId = findColumn(
    headers,
    ['id', 'globalid', 'global id', 'id тест-кейса', 'номер'],
    ['globalid', 'id тест'],
  );
  const colTitle = findColumn(
    headers,
    ['наименование', 'название', 'title', 'name', 'тест-кейс'],
    ['наименование', 'название', 'title'],
  );
  const colSection = findColumn(
    headers,
    ['расположение', 'секция', 'раздел', 'section', 'location', 'suite', 'папка'],
    ['расположение', 'секция', 'раздел', 'section', 'location', 'suite'],
  );
  const colStatus = findColumn(
    headers,
    ['статус', 'status', 'state', 'состояние'],
    ['статус', 'status', 'state'],
  );
  const colPriority = findColumn(
    headers,
    ['приоритет', 'priority'],
    ['приоритет', 'priority'],
  );
  const colType = findColumn(
    headers,
    ['тип', 'type', 'workitemtype', 'тип сущности'],
    ['workitemtype', 'тип сущности'],
  );
  const colDesc = findColumn(
    headers,
    ['описание', 'description'],
    ['описание', 'description'],
  );
  const colPre = findColumn(
    headers,
    ['предусловия', 'предусловие', 'preconditions', 'precondition'],
    ['предуслов', 'precondition'],
  );
  const colPost = findColumn(
    headers,
    ['постусловия', 'постусловие', 'postconditions', 'postcondition'],
    ['постуслов', 'postcondition'],
  );
  const colAction = findColumn(
    headers,
    ['шаги', 'шаг', 'действие', 'action', 'step', 'steps'],
    ['шаги', 'действие', 'action', 'step'],
  );
  const colExpected = findColumn(
    headers,
    ['ожидаемый результат', 'ожидаемые результаты', 'expected', 'expected result'],
    ['ожидаем', 'expected'],
  );
  const colTestData = findColumn(
    headers,
    ['тестовые данные', 'test data', 'testdata'],
    ['тестовые данные', 'test data'],
  );
  const colComments = findColumn(
    headers,
    ['комментарии', 'комментарий', 'comments', 'comment'],
    ['комментар', 'comment'],
  );
  const colIterations = findColumn(
    headers,
    ['итерации', 'итерация', 'iterations', 'параметры', 'parameters'],
    ['итерац', 'iteration'],
  );
  const colTags = findColumn(
    headers,
    ['тег', 'теги', 'tag', 'tags'],
    ['тег', 'tag'],
  );
  const colDuration = findColumn(
    headers,
    ['длительность', 'продолжительность', 'duration'],
    ['длительность', 'продолжительность', 'duration'],
  );
  const colAuto = findColumn(
    headers,
    ['автоматизирован', 'isautomated', 'automated'],
    ['автоматизир', 'automated'],
  );
  const colAutoId = findColumn(
    headers,
    ['automation id', 'automationid', 'externalid', 'external id'],
    ['automation id', 'automationid', 'externalid'],
  );
  const colAuthor = findColumn(
    headers,
    ['автор', 'author'],
    ['автор', 'author'],
  );

  interface InternalCase extends ParsedCase {
    _preLines: string[];
    _postLines: string[];
    _descLines: string[];
    _tagSet: Set<string>;
  }

  const cases: InternalCase[] = [];
  let current: InternalCase | null = null;

  const getCell = (r: RichCell[], idx: number): RichCell =>
    idx >= 0 && idx < r.length ? r[idx] : { text: '' };

  const finalize = (c: InternalCase): ParsedCase => {
    const out: ParsedCase = {
      numericId: c.numericId,
      title: c.title,
      description: c._descLines.length > 0 ? c._descLines.join('\n') : undefined,
      preConditions: c._preLines.length > 0 ? c._preLines.join('\n') : undefined,
      postConditions: c._postLines.length > 0 ? c._postLines.join('\n') : undefined,
      priority: c.priority,
      status: c.status,
      workItemType: c.workItemType,
      duration: c.duration,
      isAutomated: c.isAutomated,
      automationId: c.automationId,
      sectionName: c.sectionName,
      authorName: c.authorName,
      tags: Array.from(c._tagSet),
      steps: c.steps,
      links: c.links && c.links.length > 0 ? c.links : undefined,
      parameters: c.parameters && c.parameters.length > 0 ? c.parameters : undefined,
    };
    return out;
  };

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];

    const idCell = getCell(r, colId);
    const titleCell = colTitle >= 0 ? getCell(r, colTitle) : getCell(r, colId >= 0 ? 1 : 0);
    const mdTitle = extractMarkdownLink(titleCell.text);
    const cleanTitle = mdTitle.text;
    const titleUrl = titleCell.hyperlink || mdTitle.url;

    const rowId = parseNumericId(idCell.text) ?? extractIdFromUrl(titleUrl);

    const pre = getCell(r, colPre).text;
    const post = getCell(r, colPost).text;
    const action = getCell(r, colAction).text;
    const expected = getCell(r, colExpected).text;
    const testData = getCell(r, colTestData).text;
    const comment = getCell(r, colComments).text;
    const desc = getCell(r, colDesc).text;
    const rawTags = getCell(r, colTags).text;
    const rawIterations = getCell(r, colIterations).text;

    const isSameRepeatedCase =
      current !== null &&
      ((rowId !== undefined && current.numericId === rowId) ||
        (rowId === undefined && cleanTitle !== '' && cleanTitle === current.title && !getCell(r, colStatus).text));

    const startsNewCase =
      !isSameRepeatedCase &&
      (cleanTitle !== '' || (rowId !== undefined && current?.numericId !== rowId));

    if (startsNewCase) {
      const rawAuto = getCell(r, colAuto).text.toLowerCase();
      const links: Array<{ title: string; url: string }> = [];
      if (titleUrl) {
        links.push({
          title: rowId ? `Test IT #${rowId}` : 'Test IT',
          url: titleUrl,
        });
      }

      current = {
        numericId: rowId,
        title: cleanTitle || (rowId ? `Тест-кейс #${rowId}` : 'Без названия'),
        sectionName: getCell(r, colSection).text || undefined,
        status: colStatus >= 0 ? mapStatus(getCell(r, colStatus).text) : 'READY',
        priority: colPriority >= 0 ? mapPriority(getCell(r, colPriority).text) : 'MEDIUM',
        workItemType: colType >= 0 ? mapType(getCell(r, colType).text) : 'TEST_CASE',
        duration: getCell(r, colDuration).text || undefined,
        isAutomated: ['true', 'да', '1', 'yes', '+'].includes(rawAuto),
        automationId: getCell(r, colAutoId).text || undefined,
        authorName: getCell(r, colAuthor).text || undefined,
        steps: [],
        links,
        _preLines: [],
        _postLines: [],
        _descLines: [],
        _tagSet: new Set<string>(),
      };
      cases.push(current);
    }

    if (!current) continue;

    if (desc) {
      current._descLines.push(desc);
    }

    if (rawTags) {
      rawTags
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => current!._tagSet.add(t));
    }

    if (rawIterations) {
      current._descLines.push(`Итерации: ${rawIterations}`);
    }

    // Handle multi-row Preconditions (Test IT puts each precondition step on its own row)
    if (pre) {
      const line =
        !action && expected ? `${pre} — Ожидаемый результат: ${expected}` : pre;
      current._preLines.push(line);
    }

    // Handle multi-row Postconditions
    if (post) {
      const line =
        !action && !pre && expected ? `${post} — Ожидаемый результат: ${expected}` : post;
      current._postLines.push(line);
    }

    // Handle Step + Expected Result (+ optional Test Data & Comment attached to step)
    const isStepRow = Boolean(action) || Boolean(expected && !pre && !post);
    if (isStepRow) {
      let stepAction = action;
      let stepExpected = expected;
      if (testData) {
        stepAction = stepAction
          ? `${stepAction}\n\nТестовые данные:\n${testData}`
          : `Тестовые данные:\n${testData}`;
      }
      if (comment) {
        if (stepExpected) {
          stepExpected = `${stepExpected}\n\nКомментарий:\n${comment}`;
        } else {
          stepAction = stepAction
            ? `${stepAction}\n\nКомментарий:\n${comment}`
            : `Комментарий:\n${comment}`;
        }
      }
      current.steps!.push({
        action: stepAction,
        expectedResult: stepExpected,
      });
    } else {
      // Non-step row test data / comment -> preserve in description
      if (testData) current._descLines.push(`Тестовые данные: ${testData}`);
      if (comment) current._descLines.push(`Комментарий: ${comment}`);
    }
  }

  return cases.map(finalize);
}

export function parseTestItCsv(text: string): ParsedCase[] {
  const stringRows = parseCsvRows(text);
  const richRows: RichCell[][] = stringRows.map((r) => r.map((text) => ({ text })));
  return parseTestItRichRows(richRows);
}

export async function parseTestItXlsx(buffer: ArrayBuffer): Promise<ParsedCase[]> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellHTML: true,
    cellFormula: true,
    sheetStubs: true,
  });
  const allCases: ParsedCase[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const richRows = worksheetToRichRows(sheet, XLSX);
    const parsed = parseTestItRichRows(richRows);
    if (parsed.length > 0) {
      allCases.push(...parsed);
      // Primary sheet parsed; avoid duplicating from summary/meta sheets unless they also contain cases
      break;
    }
  }
  return allCases;
}

export function parseTestItPlanRichRows(rows: RichCell[][]): ParsedPlanPoint[] {
  if (rows.length < 2) return [];

  const headerIdx = findHeaderRowIndex(rows);
  const headers = rows[headerIdx].map((h) => h.text.toLowerCase().trim());

  const colId = findColumn(
    headers,
    ['id', 'globalid', 'global id', 'id тест-кейса', 'workitemid', 'work item id', 'номер'],
    ['globalid', 'id тест', 'workitem'],
  );
  const colTitle = findColumn(
    headers,
    ['наименование', 'название', 'тест-кейс', 'title', 'name', 'work item'],
    ['наименование', 'название', 'тест-кейс', 'title'],
  );
  const colSuite = findColumn(
    headers,
    ['сьют', 'набор', 'тестовый набор', 'suite', 'test suite', 'расположение', 'секция', 'раздел', 'section'],
    ['сьют', 'набор', 'suite', 'расположение', 'секция', 'раздел'],
  );
  const colConfig = findColumn(
    headers,
    ['конфигурация', 'configuration', 'config', 'окружение', 'environment'],
    ['конфигурац', 'config'],
  );
  const colStatus = findColumn(
    headers,
    ['статус выполнения', 'результат', 'outcome', 'result', 'статус точки', 'статус', 'status'],
    ['статус выполнен', 'результат', 'outcome', 'статус', 'status'],
  );
  const colAssignee = findColumn(
    headers,
    ['тестировщик', 'исполнитель', 'tester', 'assignee', 'назначен', 'автор'],
    ['тестировщ', 'исполнител', 'tester', 'assignee'],
  );

  // If the file is a full 16-column Test IT case export (has Предусловия/Шаги), reuse full case parser
  // so missing cases can optionally be created with all their steps!
  const hasStepsCol = headers.some((h) => ['шаги', 'действие', 'action', 'steps'].includes(h));
  const hasConfigCol = colConfig >= 0;

  if (hasStepsCol && !hasConfigCol) {
    const fullCases = parseTestItRichRows(rows);
    return fullCases.map((c) => ({
      numericId: c.numericId,
      title: c.title,
      suiteName: c.sectionName || 'Основной набор',
      status: 'NOT_STARTED',
      assigneeName: c.authorName,
      priority: c.priority,
      isAutomated: c.isAutomated,
      preConditions: c.preConditions,
      postConditions: c.postConditions,
      steps: c.steps,
    }));
  }

  const getCell = (r: RichCell[], idx: number): RichCell =>
    idx >= 0 && idx < r.length ? r[idx] : { text: '' };

  const points: ParsedPlanPoint[] = [];
  let lastSuite = 'Основной набор';

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const idCell = getCell(r, colId);
    const titleCell = getCell(r, colTitle);
    const mdTitle = extractMarkdownLink(titleCell.text);
    const title = mdTitle.text;
    const url = titleCell.hyperlink || mdTitle.url;
    const numericId = parseNumericId(idCell.text) ?? extractIdFromUrl(url);

    const suiteText = getCell(r, colSuite).text;
    if (suiteText) lastSuite = suiteText;

    // Skip continuation rows (empty ID and empty title)
    if (numericId === undefined && !title) continue;

    const configText = getCell(r, colConfig).text || undefined;
    const statusText = getCell(r, colStatus).text;
    const assigneeText = getCell(r, colAssignee).text || undefined;

    points.push({
      numericId,
      title: title || (numericId ? `Тест-кейс #${numericId}` : 'Без названия'),
      suiteName: suiteText || lastSuite,
      configurationName: configText,
      status: mapPointStatus(statusText),
      assigneeName: assigneeText,
    });
  }

  return points;
}

export async function parseTestItPlanXlsx(buffer: ArrayBuffer): Promise<ParsedPlanPoint[]> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellHTML: true,
    cellFormula: true,
    sheetStubs: true,
  });
  const points: ParsedPlanPoint[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const richRows = worksheetToRichRows(sheet, XLSX);
    const parsed = parseTestItPlanRichRows(richRows);
    if (parsed.length > 0) {
      // If sheet has no explicit suite column, use sheet name when there are multiple sheets
      for (const p of parsed) {
        if (!p.suiteName || p.suiteName === 'Основной набор') {
          if (workbook.SheetNames.length > 1) {
            p.suiteName = sheetName;
          }
        }
        points.push(p);
      }
    }
  }

  return points;
}

export function parseTestItPlanCsv(text: string): ParsedPlanPoint[] {
  const stringRows = parseCsvRows(text);
  const richRows: RichCell[][] = stringRows.map((r) => r.map((t) => ({ text: t })));
  return parseTestItPlanRichRows(richRows);
}

export function parseTestItJson(text: string): ParsedCase[] {
  const parsed = JSON.parse(text);
  const arr = Array.isArray(parsed)
    ? parsed
    : parsed.workItems || parsed.items || parsed.testCases || [];
  if (!Array.isArray(arr)) return [];

  return arr
    .filter((item: any) => item && (item.title || item.name))
    .map((item: any) => {
      const pre =
        typeof item.preConditions === 'string'
          ? item.preConditions
          : Array.isArray(item.preconditionSteps)
            ? item.preconditionSteps.map((s: any) => s.action || s.title || '').join('\n')
            : undefined;
      const post =
        typeof item.postConditions === 'string'
          ? item.postConditions
          : Array.isArray(item.postconditionSteps)
            ? item.postconditionSteps.map((s: any) => s.action || s.title || '').join('\n')
            : undefined;

      const steps = Array.isArray(item.steps)
        ? item.steps.map((s: any) => ({
            action: s.action || s.title || '',
            expectedResult: s.expectedResult || s.expected || '',
          }))
        : [];

      const tags = Array.isArray(item.tags)
        ? item.tags.map((t: any) => (typeof t === 'string' ? t : t.name)).filter(Boolean)
        : [];

      return {
        numericId: parseNumericId(item.numericId ?? item.globalId ?? item.id),
        title: item.title || item.name,
        description: item.description,
        preConditions: pre,
        postConditions: post,
        priority: mapPriority(item.priority),
        status: mapStatus(item.status || item.state),
        workItemType: mapType(item.workItemType || item.entityTypeName),
        duration: item.duration ? String(item.duration) : undefined,
        isAutomated: Boolean(item.isAutomated),
        automationId: item.automationId || item.externalId,
        sectionName: item.sectionName || item.section?.name || item.suite?.name,
        tags,
        steps,
        links: Array.isArray(item.links) ? item.links : undefined,
        parameters: Array.isArray(item.parameters) ? item.parameters : undefined,
      };
    });
}
