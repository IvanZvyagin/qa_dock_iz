import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  FileCheck2,
  ListTodo,
  PlaySquare,
  X,
  CornerDownLeft,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { cn, getStatusColor, getStatusLabel } from '../../lib/utils';

interface SearchEntry {
  kind: 'case' | 'plan' | 'run';
  id: string;
  numericId?: number | null;
  title: string;
  subtitle?: string;
  status?: string;
}

export const GlobalSearchModal: React.FC = () => {
  const {
    currentProject,
    isSearchModalOpen,
    closeSearchModal,
    setActiveTab,
    openEditor,
    setActiveTestPlanId,
    setActiveTestRunId,
  } = useAppStore();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isSearchModalOpen) {
      setQuery('');
      setDebouncedQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isSearchModalOpen]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 150);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isFetching } = useQuery<{
    testCases: any[];
    testPlans: any[];
    testRuns: any[];
  }>({
    queryKey: ['global-search', currentProject?.id, debouncedQuery],
    queryFn: async () => {
      if (!currentProject?.id) return { testCases: [], testPlans: [], testRuns: [] };
      const res = await api.get(`/projects/${currentProject.id}/search`, {
        params: { q: debouncedQuery },
      });
      return res.data;
    },
    enabled: isSearchModalOpen && Boolean(currentProject?.id),
  });

  const entries: SearchEntry[] = useMemo(() => {
    if (!data) return [];
    const list: SearchEntry[] = [];
    for (const tc of data.testCases || []) {
      list.push({
        kind: 'case',
        id: tc.id,
        numericId: tc.numericId,
        title: tc.title,
        subtitle: tc.suite?.name || 'Без секции',
        status: tc.status,
      });
    }
    for (const plan of data.testPlans || []) {
      list.push({
        kind: 'plan',
        id: plan.id,
        title: plan.title,
        subtitle: plan.build ? `Сборка: ${plan.build}` : 'Тест-план',
        status: plan.status,
      });
    }
    for (const run of data.testRuns || []) {
      list.push({
        kind: 'run',
        id: run.id,
        title: run.title,
        subtitle: run.environment || 'Тест-ран',
        status: run.status,
      });
    }
    return list;
  }, [data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [entries.length, debouncedQuery]);

  const handleSelect = (item: SearchEntry) => {
    closeSearchModal();
    if (item.kind === 'case') {
      setActiveTab('test-cases');
      openEditor(item.id, item.numericId ?? null);
    } else if (item.kind === 'plan') {
      setActiveTestPlanId(item.id);
    } else if (item.kind === 'run') {
      setActiveTestRunId(item.id);
    }
  };

  if (!isSearchModalOpen) return null;

  return (
    <div
      onClick={closeSearchModal}
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] bg-black/60 dark:bg-black/75 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#11141b] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          {isFetching ? (
            <Loader2 className="w-4 h-4 text-indigo-500 animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  entries.length > 0 ? Math.min(entries.length - 1, prev + 1) : 0,
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter' && entries[activeIndex]) {
                e.preventDefault();
                handleSelect(entries[activeIndex]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                closeSearchModal();
              }
            }}
            placeholder="Поиск по #ID кейса, названию, тест-планам и прогонам..."
            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={closeSearchModal}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {!currentProject ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Сначала выберите проект
            </div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {debouncedQuery
                ? `Ничего не найдено по запросу «${debouncedQuery}»`
                : 'Начните вводить #ID или название (например, #109467 или Авторизация)'}
            </div>
          ) : (
            entries.map((item, idx) => {
              const isSelected = idx === activeIndex;
              const Icon =
                item.kind === 'case'
                  ? FileCheck2
                  : item.kind === 'plan'
                    ? ListTodo
                    : PlaySquare;
              const kindLabel =
                item.kind === 'case'
                  ? 'Кейс'
                  : item.kind === 'plan'
                    ? 'План'
                    : 'Прогон';

              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-3 transition-colors',
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60',
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0',
                        item.kind === 'case'
                          ? 'text-indigo-500'
                          : item.kind === 'plan'
                            ? 'text-violet-500'
                            : 'text-emerald-500',
                      )}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate flex items-center gap-1.5">
                        {item.numericId && (
                          <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 shrink-0">
                            #{item.numericId}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {kindLabel}
                        {item.subtitle ? ` • ${item.subtitle}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status && (
                      <span
                        className={cn(
                          'inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded-full text-[9px] font-semibold border uppercase leading-tight',
                          getStatusColor(item.status),
                        )}
                      >
                        {getStatusLabel(item.status)}
                      </span>
                    )}
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-indigo-500" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-[10px] text-slate-400">
          <span>↑/↓ — выбор • Enter — открыть • Esc — закрыть</span>
          <span>Проект: {currentProject?.key || '—'}</span>
        </div>
      </div>
    </div>
  );
};
