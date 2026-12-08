import React from 'react';
import { X, RotateCcw, ArrowRight } from 'lucide-react';
import { getPriorityLabel, getStatusLabel } from '../../lib/utils';

interface VersionSnapshot {
  id: string;
  version: number;
  title: string;
  description?: string | null;
  preConditions?: string | null;
  postConditions?: string | null;
  priority: string;
  status: string;
  stepsSnapshot?: Array<{ action?: string; expectedResult?: string; stepOrder?: number }> | null;
  createdAt: string;
  changedBy?: { id: string; name: string } | null;
}

interface CurrentSnapshot {
  version: number;
  title: string;
  description?: string;
  preConditions?: string;
  postConditions?: string;
  priority: string;
  status: string;
  steps: Array<{ action: string; expectedResult: string }>;
}

interface TestCaseVersionDiffModalProps {
  targetVersion: VersionSnapshot | null;
  current: CurrentSnapshot;
  isRestoring: boolean;
  onClose: () => void;
  onRestore: (versionNumber: number) => void;
}

function formatConditionsText(raw?: string | null): string {
  if (!raw || !raw.trim()) return '—';
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((s: any, idx: number) =>
          `${idx + 1}. ${s?.action || ''}${s?.expectedResult ? ` → ${s.expectedResult}` : ''}`,
        )
        .join('\n');
    }
  } catch {
    // plain text
  }
  return raw;
}

export const TestCaseVersionDiffModal: React.FC<TestCaseVersionDiffModalProps> = ({
  targetVersion,
  current,
  isRestoring,
  onClose,
  onRestore,
}) => {
  if (!targetVersion) return null;

  const oldSteps = Array.isArray(targetVersion.stepsSnapshot) ? targetVersion.stepsSnapshot : [];
  const newSteps = current.steps || [];
  const maxSteps = Math.max(oldSteps.length, newSteps.length);

  const fields: Array<{ label: string; oldVal: string; newVal: string }> = [
    { label: 'Название', oldVal: targetVersion.title || '—', newVal: current.title || '—' },
    {
      label: 'Статус',
      oldVal: getStatusLabel(targetVersion.status),
      newVal: getStatusLabel(current.status),
    },
    {
      label: 'Приоритет',
      oldVal: getPriorityLabel(targetVersion.priority),
      newVal: getPriorityLabel(current.priority),
    },
    {
      label: 'Описание',
      oldVal: targetVersion.description?.trim() || '—',
      newVal: current.description?.trim() || '—',
    },
    {
      label: 'Предусловия',
      oldVal: formatConditionsText(targetVersion.preConditions),
      newVal: formatConditionsText(current.preConditions),
    },
    {
      label: 'Постусловия',
      oldVal: formatConditionsText(targetVersion.postConditions),
      newVal: formatConditionsText(current.postConditions),
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Сравнение версий</span>
              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-mono text-xs leading-tight">
                v{targetVersion.version}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 font-mono text-xs leading-tight">
                v{current.version} (текущая)
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Автор v{targetVersion.version}: {targetVersion.changedBy?.name || 'Система'} •{' '}
              {new Date(targetVersion.createdAt).toLocaleString('ru-RU')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {targetVersion.version !== current.version && (
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => onRestore(targetVersion.version)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isRestoring ? 'Откат...' : `Восстановить v${targetVersion.version}`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Scalar fields comparison */}
          <div className="space-y-2">
            <div className="grid grid-cols-[120px_1fr_1fr] gap-3 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Поле</span>
              <span>Версия v{targetVersion.version}</span>
              <span>Текущая v{current.version}</span>
            </div>
            {fields.map((f) => {
              const changed = f.oldVal !== f.newVal;
              return (
                <div
                  key={f.label}
                  className={`grid grid-cols-[120px_1fr_1fr] gap-3 p-3 rounded-xl border ${
                    changed
                      ? 'border-amber-300/80 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15'
                      : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30'
                  }`}
                >
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    {f.label}
                    {changed && (
                      <span className="block text-[10px] font-normal text-amber-600 dark:text-amber-400">
                        Изменено
                      </span>
                    )}
                  </div>
                  <div
                    className={`whitespace-pre-wrap break-words rounded-lg p-2 ${
                      changed
                        ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 border border-rose-200/70 dark:border-rose-800/40'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f.oldVal}
                  </div>
                  <div
                    className={`whitespace-pre-wrap break-words rounded-lg p-2 ${
                      changed
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border border-emerald-200/70 dark:border-emerald-800/40'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {f.newVal}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Steps comparison */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Шаги ({oldSteps.length} → {newSteps.length})
            </h4>
            {maxSteps === 0 ? (
              <div className="p-4 text-center text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl">
                Шаги отсутствуют в обеих версиях
              </div>
            ) : (
              <div className="space-y-2">
                {Array.from({ length: maxSteps }).map((_, idx) => {
                  const o = oldSteps[idx];
                  const n = newSteps[idx];
                  const oText = o ? `${o.action || ''}\nОжид.: ${o.expectedResult || '—'}` : '';
                  const nText = n ? `${n.action || ''}\nОжид.: ${n.expectedResult || '—'}` : '';
                  const changed = oText !== nText;

                  return (
                    <div
                      key={idx}
                      className={`grid grid-cols-[50px_1fr_1fr] gap-3 p-2.5 rounded-xl border ${
                        changed
                          ? 'border-amber-300/80 dark:border-amber-500/30'
                          : 'border-slate-200/70 dark:border-slate-800'
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold text-slate-400 pt-1">
                        #{idx + 1}
                      </div>
                      <div
                        className={`p-2 rounded-lg whitespace-pre-wrap break-words ${
                          !o
                            ? 'text-slate-400 italic'
                            : changed
                              ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 border border-rose-200/70 dark:border-rose-800/40'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {o ? (
                          <>
                            <div className="font-medium">{o.action || '—'}</div>
                            <div className="text-[11px] opacity-80 mt-0.5">
                              Ожид.: {o.expectedResult || '—'}
                            </div>
                          </>
                        ) : (
                          'Нет шага'
                        )}
                      </div>
                      <div
                        className={`p-2 rounded-lg whitespace-pre-wrap break-words ${
                          !n
                            ? 'text-slate-400 italic'
                            : changed
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 border border-emerald-200/70 dark:border-emerald-800/40'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {n ? (
                          <>
                            <div className="font-medium">{n.action || '—'}</div>
                            <div className="text-[11px] opacity-80 mt-0.5">
                              Ожид.: {n.expectedResult || '—'}
                            </div>
                          </>
                        ) : (
                          'Удалён'
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
