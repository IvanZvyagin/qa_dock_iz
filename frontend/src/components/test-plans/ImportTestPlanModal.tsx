import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Upload,
  X,
  Check,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../ui/Toast';
import {
  ParsedPlanPoint,
  parseTestItPlanCsv,
  parseTestItPlanXlsx,
} from '../../lib/testItImport';

interface ImportTestPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  onImported: (planId: string) => void;
}

export const ImportTestPlanModal: React.FC<ImportTestPlanModalProps> = ({
  isOpen,
  onClose,
  projectId,
  onImported,
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [planTitle, setPlanTitle] = useState('');
  const [build, setBuild] = useState('');
  const [productName, setProductName] = useState('');
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [points, setPoints] = useState<ParsedPlanPoint[]>([]);
  const [createMissingCases, setCreateMissingCases] = useState(false);

  // Load existing project cases to preview exact numericId matches before import
  const { data: existingCases = [] } = useQuery({
    queryKey: ['test-cases-numeric-index', projectId],
    queryFn: async () => {
      const res = await api.get(`/projects/${projectId}/test-cases?limit=5000`);
      return (res.data?.items || []) as Array<{
        id: string;
        numericId?: number | null;
        title: string;
      }>;
    },
    enabled: isOpen && !!projectId,
  });

  const existingById = useMemo(() => {
    const map = new Map<number, { id: string; title: string }>();
    for (const tc of existingCases) {
      if (typeof tc.numericId === 'number') {
        map.set(tc.numericId, { id: tc.id, title: tc.title });
      }
    }
    return map;
  }, [existingCases]);

  const existingByTitle = useMemo(() => {
    const map = new Map<string, { id: string; numericId?: number | null }>();
    for (const tc of existingCases) {
      const key = tc.title.trim().toLowerCase();
      if (!map.has(key)) map.set(key, { id: tc.id, numericId: tc.numericId });
    }
    return map;
  }, [existingCases]);

  const matchStats = useMemo(() => {
    let matched = 0;
    let missing = 0;
    const suites = new Set<string>();
    const configs = new Set<string>();

    const annotated = points.map((p) => {
      if (p.suiteName) suites.add(p.suiteName);
      if (p.configurationName) configs.add(p.configurationName);
      const found =
        p.numericId !== undefined
          ? existingById.has(p.numericId)
          : existingByTitle.has(p.title.trim().toLowerCase());
      if (found) matched++;
      else missing++;
      return { ...p, _found: found };
    });

    return {
      annotated,
      matched,
      missing,
      suiteCount: suites.size,
      configCount: configs.size,
    };
  }, [points, existingById, existingByTitle]);

  const importMutation = useMutation({
    mutationFn: async () => {
      const finalTitle = planTitle.trim() || fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'Импортированный тест-план';
      const res = await api.post(`/projects/${projectId}/test-plans/import`, {
        title: finalTitle,
        build: build.trim() || undefined,
        productName: productName.trim() || undefined,
        createMissingCases,
        items: points,
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['test-plans', projectId] });
      queryClient.invalidateQueries({ queryKey: ['test-cases'] });
      queryClient.invalidateQueries({ queryKey: ['configurations', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });

      const details = [`точек: ${data.matchedPoints}`];
      if (data.createdCases > 0) details.push(`создано кейсов: ${data.createdCases}`);
      if (data.unmatchedCount > 0) details.push(`не найдено: ${data.unmatchedCount}`);

      toast.success('Тест-план импортирован', details.join(', '));
      const createdPlanId = data.plan?.id;
      setPoints([]);
      setFileName('');
      setPlanTitle('');
      setBuild('');
      setProductName('');
      onClose();
      if (createdPlanId) onImported(createdPlanId);
    },
    onError: (err: any) => {
      toast.error('Ошибка импорта тест-плана', err.response?.data?.message || err.message);
    },
  });

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setParseError(null);
    setFileName(file.name);
    if (!planTitle.trim()) {
      setPlanTitle(file.name.replace(/\.(xlsx|xls|csv)$/i, ''));
    }
    try {
      const lower = file.name.toLowerCase();
      let parsed: ParsedPlanPoint[];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        parsed = await parseTestItPlanXlsx(buf);
      } else {
        const text = await file.text();
        parsed = parseTestItPlanCsv(text);
      }
      if (parsed.length === 0) {
        setParseError('Не удалось распознать строки тест-плана в файле. Проверьте заголовки колонок.');
      }
      setPoints(parsed);
    } catch (e: any) {
      setParseError('Ошибка чтения файла: ' + e.message);
      setPoints([]);
    }
  };

  const canImport =
    points.length > 0 &&
    (matchStats.matched > 0 || createMissingCases) &&
    !importMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#111318] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Импорт тест-плана из Test IT (.XLSX / .CSV)
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Название тест-плана
              </label>
              <input
                type="text"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="Например: Регресс 2.4 (из Test IT)"
                className="w-full px-3 py-2 rounded-lg border border-slate-800 bg-[#0b0e14] text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Сборка (опционально)
              </label>
              <input
                type="text"
                value={build}
                onChange={(e) => setBuild(e.target.value)}
                placeholder="v1.0.0"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0b0e14] text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Продукт (опционально)
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Платформа разметки"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0b0e14] text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-700 hover:border-indigo-500/60 rounded-xl p-6 text-center cursor-pointer bg-[#0b0e14] transition-colors">
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            <Upload className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
            <div className="text-xs font-medium text-slate-200">
              {fileName
                ? `Выбран файл: ${fileName}`
                : 'Нажмите или перетащите выгрузку тест-плана (.XLSX / .CSV) из Test IT'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Кейсы связываются с библиотекой строго по ID из Test IT (колонка ID / GlobalId).
              Сьюты и конфигурации создаются автоматически.
            </p>
          </label>

          {parseError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {parseError}
            </div>
          )}

          {points.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-lg border border-slate-800 bg-[#0b0e14]">
                  <div className="text-[10px] text-slate-500">Точек в файле</div>
                  <div className="text-sm font-semibold text-slate-100">{points.length}</div>
                </div>
                <div className="p-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5">
                  <div className="text-[10px] text-emerald-400">Найдено по ID</div>
                  <div className="text-sm font-semibold text-emerald-300">{matchStats.matched}</div>
                </div>
                <div className="p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5">
                  <div className="text-[10px] text-amber-400">Нет в библиотеке</div>
                  <div className="text-sm font-semibold text-amber-300">{matchStats.missing}</div>
                </div>
                <div className="p-2.5 rounded-lg border border-slate-800 bg-[#0b0e14]">
                  <div className="text-[10px] text-slate-500">Сьютов / Конфигов</div>
                  <div className="text-sm font-semibold text-slate-100">
                    {matchStats.suiteCount} / {matchStats.configCount}
                  </div>
                </div>
              </div>

              {matchStats.missing > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMissingCases}
                    onChange={(e) => setCreateMissingCases(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600 bg-slate-900 text-indigo-600"
                  />
                  <div className="text-xs text-amber-200">
                    <div className="font-medium">
                      Создать недостающие тест-кейсы ({matchStats.missing} шт.) с их ID из файла
                    </div>
                    <div className="text-[11px] text-amber-300/75 mt-0.5">
                      Если галочка снята — ненайденные ID будут пропущены (рекомендуется сначала загрузить библиотеку кейсов).
                    </div>
                  </div>
                </label>
              )}

              <div className="border border-slate-800 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-800/60 bg-[#0b0e14]">
                {matchStats.annotated.slice(0, 60).map((p, idx) => (
                  <div key={idx} className="px-3 py-2 text-xs flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        {p.numericId && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                            #{p.numericId}
                          </span>
                        )}
                        <span className="text-slate-200 font-medium truncate">{p.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        {p.suiteName && <span>Сьют: {p.suiteName}</span>}
                        {p.configurationName && <span>Конфиг: {p.configurationName}</span>}
                        {p.assigneeName && <span>Исполнитель: {p.assigneeName}</span>}
                      </div>
                    </div>
                    {p._found ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Найден
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        Нет в базе
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300"
          >
            Отмена
          </button>
          <button
            onClick={() => importMutation.mutate()}
            disabled={!canImport}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            Импортировать тест-план
          </button>
        </div>
      </div>
    </div>
  );
};
