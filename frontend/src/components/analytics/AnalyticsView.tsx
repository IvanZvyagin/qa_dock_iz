import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bot,
  CheckCircle2,
  FileCheck2,
  Layers,
  PlaySquare,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { cn, getPriorityLabel, getStatusLabel } from '../../lib/utils';
import { CustomDashboardsPanel } from './CustomDashboardsPanel';

export const AnalyticsView: React.FC = () => {
  const { currentProject, setActiveTestRunId } = useAppStore();
  const [viewMode, setViewMode] = useState<'overview' | 'dashboards'>('overview');

  const { data, isLoading } = useQuery({
    queryKey: ['project-analytics', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return null;
      const res = await api.get(`/projects/${currentProject.id}/analytics`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  if (isLoading || !data) {
    return (
      <div className="flex-1 p-6 bg-slate-50 dark:bg-[#0b0e14] text-xs text-slate-400">
        Загрузка аналитики проекта...
      </div>
    );
  }

  const { summary, byStatus, byPriority, recentRuns, topFailing } = data;

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-[#0b0e14] space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-500" />
            Аналитика проекта
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Сводные метрики покрытия, автоматизации и стабильности прогонов
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-900 p-1 rounded-lg border border-slate-300 dark:border-slate-800">
          <button
            onClick={() => setViewMode('overview')}
            className={cn(
              'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              viewMode === 'overview'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
            )}
          >
            Обзор проекта
          </button>
          <button
            onClick={() => setViewMode('dashboards')}
            className={cn(
              'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
              viewMode === 'dashboards'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
            )}
          >
            Пользовательские дашборды
          </button>
        </div>
      </div>

      {viewMode === 'dashboards' ? (
        <CustomDashboardsPanel />
      ) : (
        <>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Всего кейсов</span>
            <FileCheck2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary.totalCases}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Автоматизация</span>
            <Bot className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-400 mt-2">
            {summary.automationRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.automatedCases} из {summary.totalCases}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Средний Pass Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-2">
            {summary.avgPassRate}%
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Тест-планов</span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary.totalPlans}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Тест-ранов</span>
            <PlaySquare className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary.totalRuns}
          </div>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            По статусам тест-кейсов
          </h3>
          <div className="space-y-2.5">
            {Object.entries(byStatus).map(([st, count]: [string, any]) => {
              const pct = summary.totalCases > 0 ? Math.round((count / summary.totalCases) * 100) : 0;
              return (
                <div key={st} className="text-xs">
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>{getStatusLabel(st)}</span>
                    <span>
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div style={{ width: `${pct}%` }} className="h-full bg-indigo-500" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            По приоритетам
          </h3>
          <div className="space-y-2.5">
            {Object.entries(byPriority).map(([pr, count]: [string, any]) => {
              const pct = summary.totalCases > 0 ? Math.round((count / summary.totalCases) * 100) : 0;
              return (
                <div key={pr} className="text-xs">
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>{getPriorityLabel(pr)}</span>
                    <span>
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div style={{ width: `${pct}%` }} className="h-full bg-amber-500" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Runs & Top Failing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Динамика последних прогонов
          </h3>
          {recentRuns.length === 0 ? (
            <div className="text-xs text-slate-500">Прогонов пока нет</div>
          ) : (
            <div className="space-y-2.5">
              {recentRuns.map((r: any) => (
                <div
                  key={r.id}
                  onClick={() => setActiveTestRunId(r.id)}
                  className="cursor-pointer hover:bg-slate-800/40 p-2 rounded-lg transition-colors"
                >
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span className="truncate font-medium">{r.title}</span>
                    <span className="shrink-0 ml-2 text-emerald-400">{r.passRate}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
                    {r.total > 0 && (
                      <>
                        <div
                          style={{ width: `${(r.passed / r.total) * 100}%` }}
                          className="bg-emerald-500"
                        />
                        <div
                          style={{ width: `${(r.failed / r.total) * 100}%` }}
                          className="bg-rose-500"
                        />
                        <div
                          style={{ width: `${(r.blocked / r.total) * 100}%` }}
                          className="bg-amber-500"
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            Часто падающие тест-кейсы
          </h3>
          {topFailing.length === 0 ? (
            <div className="text-xs text-slate-500">Падений не зафиксировано</div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {topFailing.map((tc: any) => (
                <div key={tc.id} className="py-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-slate-500">{tc.numericId}</span>
                    <span className="text-slate-200 truncate">{tc.title}</span>
                  </div>
                  <span className={cn('px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 font-medium shrink-0')}>
                    {tc.failCount} падений
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
