import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Upload,
  Download,
  X,
  FileSpreadsheet,
  FileJson,
  Check,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  defaultSuiteId?: string | null;
  currentCases: any[];
}

interface ParsedCase {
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

const mapPriority = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['critical', 'highest', 'критический', 'наивысший', 'блокер'].includes(v)) return 'CRITICAL';
  if (['high', 'высокий'].includes(v)) return 'HIGH';
  if (['low', 'lowest', 'низкий', 'наименьший'].includes(v)) return 'LOW';
  return 'MEDIUM';
};

const mapStatus = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['ready', 'готов'].includes(v)) return 'READY';
  if (['notready', 'not_ready', 'не готов'].includes(v)) return 'NOT_READY';
  if (['needswork', 'needs_work', 'требуется доработка'].includes(v)) return 'NEEDS_WORK';
  if (['draft', 'черновик'].includes(v)) return 'DRAFT';
  if (['deprecated', 'устарел'].includes(v)) return 'DEPRECATED';
  if (['active', 'активен'].includes(v)) return 'ACTIVE';
  return 'READY';
};

const mapType = (val?: string): string => {
  const v = (val || '').trim().toLowerCase();
  if (['checklist', 'чек-лист', 'чеклист'].includes(v)) return 'CHECKLIST';
  if (['sharedstep', 'shared_step', 'общий шаг', 'общие шаги'].includes(v)) return 'SHARED_STEP';
  return 'TEST_CASE';
};

// RFC-4180 style CSV parser supporting multiline quoted cells and ; or , delimiter
function parseCsvRows(text: string): string[][] {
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

function parseTestItCsv(text: string): ParsedCase[] {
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
      // Continuation row for multi-row Test IT CSV steps
      current.steps!.push({ action: action || '', expectedResult: expected || '' });
    }
  }
  if (current) cases.push(current);
  return cases;
}

function parseTestItJson(text: string): ParsedCase[] {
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

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  onClose,
  projectId,
  defaultSuiteId,
  currentCases,
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [mode, setMode] = useState<'import' | 'export'>('import');
  const [parsedCases, setParsedCases] = useState<ParsedCase[]>([]);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  const importMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/projects/${projectId}/test-cases/import`, {
        defaultSuiteId: defaultSuiteId || null,
        items: parsedCases,
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['test-cases'] });
      queryClient.invalidateQueries({ queryKey: ['test-suites'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Импорт завершён', `Загружено тест-кейсов: ${data.imported}`);
      setParsedCases([]);
      setFileName('');
      onClose();
    },
    onError: (err: any) => {
      toast.error('Ошибка импорта', err.response?.data?.message || err.message);
    },
  });

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setParseError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const items = lower.endsWith('.json')
        ? parseTestItJson(text)
        : parseTestItCsv(text);
      if (items.length === 0) {
        setParseError('Не удалось распознать тест-кейсы в файле. Проверьте формат CSV/JSON.');
      }
      setParsedCases(items);
    } catch (e: any) {
      setParseError('Ошибка чтения файла: ' + e.message);
      setParsedCases([]);
    }
  };

  const handleExportJson = () => {
    const payload = currentCases.map((tc) => ({
      numericId: tc.numericId,
      title: tc.title,
      sectionName: tc.suite?.name || '',
      status: tc.status,
      priority: tc.priority,
      workItemType: tc.workItemType,
      description: tc.description || '',
      preConditions: tc.preConditions || '',
      postConditions: tc.postConditions || '',
      duration: tc.duration || '',
      isAutomated: tc.isAutomated,
      automationId: tc.automationId || '',
      tags: (tc.tags || []).map((t: any) => t.name),
      steps: (tc.steps || []).map((s: any) => ({
        action: s.action,
        expectedResult: s.expectedResult,
      })),
      links: tc.links || [],
      parameters: tc.parameters || [],
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `test-cases-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Экспорт JSON', `Выгружено кейсов: ${payload.length}`);
  };

  const handleExportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'ID',
      'Наименование',
      'Секция',
      'Статус',
      'Приоритет',
      'Предусловия',
      'Шаги',
      'Ожидаемый результат',
      'Постусловия',
      'Теги',
      'Длительность',
      'Автоматизирован',
      'Automation ID',
    ].join(';');

    const lines: string[] = [header];
    for (const tc of currentCases) {
      const steps = tc.steps && tc.steps.length > 0 ? tc.steps : [{ action: '', expectedResult: '' }];
      steps.forEach((st: any, idx: number) => {
        if (idx === 0) {
          lines.push(
            [
              esc(tc.numericId || ''),
              esc(tc.title),
              esc(tc.suite?.name || ''),
              esc(tc.status),
              esc(tc.priority),
              esc(tc.preConditions || ''),
              esc(st.action || ''),
              esc(st.expectedResult || ''),
              esc(tc.postConditions || ''),
              esc((tc.tags || []).map((t: any) => t.name).join(', ')),
              esc(tc.duration || ''),
              esc(tc.isAutomated ? 'Да' : 'Нет'),
              esc(tc.automationId || ''),
            ].join(';'),
          );
        } else {
          lines.push(
            ['', '', '', '', '', '', esc(st.action || ''), esc(st.expectedResult || ''), '', '', '', '', ''].join(';'),
          );
        }
      });
    }

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `test-cases-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Экспорт CSV', `Выгружено кейсов: ${currentCases.length}`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#111318] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode('import')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors',
                mode === 'import'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800',
              )}
            >
              <Upload className="w-3.5 h-3.5" />
              Импорт из Test IT (CSV / JSON)
            </button>
            <button
              onClick={() => setMode('export')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors',
                mode === 'export'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800',
              )}
            >
              <Download className="w-3.5 h-3.5" />
              Экспорт ({currentCases.length})
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'import' ? (
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            <label className="block border-2 border-dashed border-slate-700 hover:border-indigo-500/60 rounded-xl p-8 text-center cursor-pointer bg-[#0b0e14] transition-colors">
              <input
                type="file"
                accept=".csv,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
              <Upload className="w-7 h-7 text-indigo-400 mx-auto mb-2" />
              <div className="text-xs font-medium text-slate-200">
                {fileName ? `Выбран файл: ${fileName}` : 'Нажмите или перетащите файл .CSV или .JSON из Test IT'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Поддерживаются экспорты Test IT (разделители ; и ,, многострочные шаги, секции, теги, статусы и приоритеты)
              </p>
            </label>

            {parseError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {parseError}
              </div>
            )}

            {parsedCases.length > 0 && (
              <div>
                <div className="text-xs font-medium text-slate-300 mb-2">
                  Предпросмотр: найдено тест-кейсов — {parsedCases.length}
                </div>
                <div className="border border-slate-800 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-800/60 bg-[#0b0e14]">
                  {parsedCases.slice(0, 50).map((c, idx) => (
                    <div key={idx} className="px-3 py-2 text-xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-slate-200 font-medium truncate">{c.title}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          {c.sectionName && <span>Секция: {c.sectionName}</span>}
                          <span>Шагов: {c.steps?.length || 0}</span>
                          {c.tags && c.tags.length > 0 && <span>Теги: {c.tags.join(', ')}</span>}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 shrink-0">
                        {c.priority}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <p className="text-xs text-slate-400">
              Будут выгружены текущие отображаемые тест-кейсы ({currentCases.length} шт.) со всеми шагами, предусловиями, постусловиями и тегами.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleExportCsv}
                disabled={currentCases.length === 0}
                className="p-4 rounded-xl border border-slate-800 bg-[#0b0e14] hover:border-indigo-500/50 flex flex-col items-center gap-2 text-xs text-slate-200 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-7 h-7 text-emerald-400" />
                <span className="font-medium">Скачать CSV (Excel / Test IT)</span>
              </button>
              <button
                onClick={handleExportJson}
                disabled={currentCases.length === 0}
                className="p-4 rounded-xl border border-slate-800 bg-[#0b0e14] hover:border-indigo-500/50 flex flex-col items-center gap-2 text-xs text-slate-200 disabled:opacity-50"
              >
                <FileJson className="w-7 h-7 text-indigo-400" />
                <span className="font-medium">Скачать JSON</span>
              </button>
            </div>
          </div>
        )}

        <div className="px-5 py-3 border-t border-slate-800 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300"
          >
            Закрыть
          </button>
          {mode === 'import' && (
            <button
              onClick={() => importMutation.mutate()}
              disabled={parsedCases.length === 0 || importMutation.isPending}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Импортировать ({parsedCases.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
