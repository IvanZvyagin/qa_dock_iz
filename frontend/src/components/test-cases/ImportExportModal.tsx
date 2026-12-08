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
import {
  ParsedCase,
  parseTestItCsv,
  parseTestItJson,
  parseTestItXlsx,
} from '../../lib/testItImport';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  defaultSuiteId?: string | null;
  currentCases: any[];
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
  const [onDuplicate, setOnDuplicate] = useState<'update' | 'skip'>('update');

  const importMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/projects/${projectId}/test-cases/import`, {
        defaultSuiteId: defaultSuiteId || null,
        onDuplicate,
        items: parsedCases,
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['test-cases'] });
      queryClient.invalidateQueries({ queryKey: ['test-cases-all'] });
      queryClient.invalidateQueries({ queryKey: ['test-suites'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      const parts: string[] = [];
      if (data.imported) parts.push(`создано: ${data.imported}`);
      if (data.updated) parts.push(`обновлено: ${data.updated}`);
      if (data.skipped) parts.push(`пропущено: ${data.skipped}`);
      toast.success('Импорт завершён', parts.join(', ') || `Загружено тест-кейсов: ${data.imported}`);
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
      const lower = file.name.toLowerCase();
      let items: ParsedCase[];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        items = await parseTestItXlsx(buf);
      } else if (lower.endsWith('.json')) {
        const text = await file.text();
        items = parseTestItJson(text);
      } else {
        const text = await file.text();
        items = parseTestItCsv(text);
      }
      if (items.length === 0) {
        setParseError('Не удалось распознать тест-кейсы в файле. Проверьте формат XLSX/CSV/JSON.');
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
              Импорт из Test IT (XLSX / CSV / JSON)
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
                accept=".xlsx,.xls,.csv,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
              <Upload className="w-7 h-7 text-indigo-400 mx-auto mb-2" />
              <div className="text-xs font-medium text-slate-200">
                {fileName
                  ? `Выбран файл: ${fileName}`
                  : 'Нажмите или перетащите файл .XLSX, .CSV или .JSON из Test IT'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Сохраняются родные ID из Test IT, расположение, многострочные предусловия, шаги, ожидаемые результаты, постусловия, теги и ссылки
              </p>
            </label>

            {parseError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {parseError}
              </div>
            )}

            {parsedCases.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-medium text-slate-300">
                    Предпросмотр: найдено кейсов — {parsedCases.length}
                    {(() => {
                      const withId = parsedCases.filter((c) => c.numericId).length;
                      return withId > 0 ? (
                        <span className="ml-2 text-emerald-400 font-normal">
                          (с родным ID: {withId})
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>При совпадении ID:</span>
                    <select
                      value={onDuplicate}
                      onChange={(e) => setOnDuplicate(e.target.value as 'update' | 'skip')}
                      className="rounded border border-slate-700 bg-[#0b0e14] px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="update">Обновить существующий</option>
                      <option value="skip">Пропустить</option>
                    </select>
                  </div>
                </div>
                <div className="border border-slate-800 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-800/60 bg-[#0b0e14]">
                  {parsedCases.slice(0, 50).map((c, idx) => (
                    <div key={idx} className="px-3 py-2 text-xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          {c.numericId && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                              #{c.numericId}
                            </span>
                          )}
                          <span className="text-slate-200 font-medium truncate">{c.title}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                          {c.sectionName && <span>Секция: {c.sectionName}</span>}
                          {c.preConditions && (
                            <span>
                              Предусловий: {c.preConditions.split('\n').filter(Boolean).length}
                            </span>
                          )}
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
