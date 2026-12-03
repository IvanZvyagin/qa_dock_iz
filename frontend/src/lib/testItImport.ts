export interface ParsedCase {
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
  tags?: string[];
  steps?: Array<{ action: string; expectedResult: string }>;
  links?: any[];
  parameters?: any[];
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
  if (['needswork', 'needs_work', 'требуется доработка'].includes(v)) return 'NEEDS_WORK';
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

export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount ? ';' : ',';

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

export function parseTestItCsv(text: string): ParsedCase[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const colTitle = findCol(['наименование', 'название', 'title', 'name']);
  const colSection = findCol(['секция', 'раздел', 'section', 'suite']);
  const colStatus = findCol(['статус', 'status', 'state']);
  const colPriority = findCol(['приоритет', 'priority']);
  const colType = findCol(['тип', 'type', 'workitemtype']);
  const colDesc = findCol(['описание', 'description']);
  const colPre = findCol(['предусловия', 'precondition']);
  const colPost = findCol(['постусловия', 'postcondition']);
  const colAction = findCol(['шаги', 'действие', 'action', 'step']);
  const colExpected = findCol(['ожидаемый результат', 'expected']);
  const colTags = findCol(['теги', 'tags']);
  const colDuration = findCol(['длительность', 'продолжительность', 'duration']);
  const colAuto = findCol(['автоматизирован', 'isautomated', 'automated']);
  const colAutoId = findCol(['automation id', 'automationid', 'externalid']);

  const cases: ParsedCase[] = [];
  let current: ParsedCase | null = null;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rawTitle = colTitle >= 0 ? r[colTitle] : r[0];
    const action = colAction >= 0 ? r[colAction] : '';
    const expected = colExpected >= 0 ? r[colExpected] : '';

    if (rawTitle && rawTitle.trim()) {
      if (current) cases.push(current);
      const rawTags = colTags >= 0 ? r[colTags] : '';
      const rawAuto = colAuto >= 0 ? (r[colAuto] || '').toLowerCase() : '';
      current = {
        title: rawTitle.trim(),
        sectionName: colSection >= 0 ? r[colSection] : undefined,
        status: colStatus >= 0 ? mapStatus(r[colStatus]) : 'READY',
        priority: colPriority >= 0 ? mapPriority(r[colPriority]) : 'MEDIUM',
        workItemType: colType >= 0 ? mapType(r[colType]) : 'TEST_CASE',
        description: colDesc >= 0 ? r[colDesc] : undefined,
        preConditions: colPre >= 0 ? r[colPre] : undefined,
        postConditions: colPost >= 0 ? r[colPost] : undefined,
        duration: colDuration >= 0 ? r[colDuration] : undefined,
        isAutomated: ['true', 'да', '1', 'yes', '+'].includes(rawAuto),
        automationId: colAutoId >= 0 ? r[colAutoId] : undefined,
        tags: rawTags
          ? rawTags
              .split(/[,;]/)
              .map((t) => t.trim())
              .filter(Boolean)
          : [],
        steps: [],
      };
      if (action || expected) {
        current.steps!.push({ action: action || '', expectedResult: expected || '' });
      }
    } else if (current && (action || expected)) {
      current.steps!.push({ action: action || '', expectedResult: expected || '' });
    }
  }
  if (current) cases.push(current);
  return cases;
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
