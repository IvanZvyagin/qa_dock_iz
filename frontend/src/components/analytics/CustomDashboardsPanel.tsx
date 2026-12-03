import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Share2,
  Lock,
  LayoutGrid,
  Maximize2,
  Minimize2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { useToast } from '../ui/Toast';
import { getPriorityLabel, getStatusLabel } from '../../lib/utils';

const WIDGET_TYPES = [
  { value: 'KPI_SUMMARY', label: 'Ключевые метрики (KPI)' },
  { value: 'AUTOMATION_COVERAGE', label: 'Покрытие автоматизацией' },
  { value: 'CASES_BY_STATUS', label: 'Кейсы по статусам' },
  { value: 'CASES_BY_PRIORITY', label: 'Кейсы по приоритетам' },
  { value: 'RECENT_RUNS', label: 'Последние тест-раны' },
  { value: 'TOP_FAILING', label: 'Топ падающих кейсов' },
  { value: 'FLAKY_AUTOTESTS', label: 'Flaky автотесты' },
];

const WidgetCard: React.FC<{
  projectId: string;
  dashboardId: string;
  widget: any;
  canEdit: boolean;
  onDelete: () => void;
  onToggleWidth: () => void;
}> = ({ projectId, widget, canEdit, onDelete, onToggleWidth }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['widget-data', projectId, widget.id, widget.widgetType, widget.filters],
    queryFn: async () =>
      (
        await api.post(`/projects/${projectId}/dashboards/widget-data`, {
          widgetType: widget.widgetType,
          filters: widget.filters || {},
        })
      ).data,
  });

  return (
    <div
      className={`p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] flex flex-col gap-3 ${
        widget.width === 2 ? 'md:col-span-2' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{widget.title}</h4>
          {widget.filters?.priority && (
            <span className="text-[10px] text-indigo-400">Фильтр: {widget.filters.priority}</span>
          )}
        </div>
        {canEdit && (
          <div className="flex items-center gap-1">
            <button
              onClick={onToggleWidth}
              className="p-1 text-slate-400 hover:text-slate-200 rounded"
              title={widget.width === 2 ? 'Сделать 1/2 ширины' : 'Растянуть на всю ширину'}
            >
              {widget.width === 2 ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onDelete}
              className="p-1 text-slate-400 hover:text-rose-500 rounded"
              title="Удалить виджет"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="text-xs text-slate-500 py-4">Загрузка...</div>
      ) : widget.widgetType === 'KPI_SUMMARY' || widget.widgetType === 'AUTOMATION_COVERAGE' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70">
            <div className="text-[11px] text-slate-400">Всего кейсов</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">{data?.totalCases ?? 0}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70">
            <div className="text-[11px] text-slate-400">Автоматизация</div>
            <div className="text-xl font-bold text-cyan-400 mt-1">{data?.automationRate ?? 0}%</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70">
            <div className="text-[11px] text-slate-400">Тест-планов</div>
            <div className="text-xl font-bold text-amber-400 mt-1">{data?.totalPlans ?? 0}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70">
            <div className="text-[11px] text-slate-400">Тест-ранов</div>
            <div className="text-xl font-bold text-indigo-400 mt-1">{data?.totalRuns ?? 0}</div>
          </div>
        </div>
      ) : widget.widgetType === 'CASES_BY_STATUS' || widget.widgetType === 'CASES_BY_PRIORITY' ? (
        <div className="space-y-2">
          {(data || []).length === 0 ? (
            <div className="text-xs text-slate-500">Нет данных</div>
          ) : (
            (data || []).map((row: any) => {
              const total = (data || []).reduce((s: number, x: any) => s + x.count, 0) || 1;
              const pct = Math.round((row.count / total) * 100);
              const label =
                widget.widgetType === 'CASES_BY_STATUS'
                  ? getStatusLabel(row.label)
                  : getPriorityLabel(row.label);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{label}</span>
                    <span className="text-slate-400 font-mono">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : widget.widgetType === 'RECENT_RUNS' ? (
        <div className="divide-y divide-slate-800/60">
          {(data || []).length === 0 ? (
            <div className="text-xs text-slate-500">Нет тест-ранов</div>
          ) : (
            (data || []).map((r: any) => (
              <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate max-w-[60%]">{r.title}</span>
                <div className="flex items-center gap-3">
                  <span className="text-emerald-400 font-mono">{r.passRate}%</span>
                  <span className="text-slate-500">
                    {r.passed}/{r.total}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : widget.widgetType === 'TOP_FAILING' ? (
        <div className="divide-y divide-slate-800/60">
          {(data || []).length === 0 ? (
            <div className="text-xs text-slate-500">Падений не зафиксировано</div>
          ) : (
            (data || []).map((item: any) => (
              <div key={item.testCaseId} className="py-2 flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate">
                  {item.numericId ? `#${item.numericId} ` : ''}
                  {item.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 font-mono">
                  {item.failCount}
                </span>
              </div>
            ))
          )}
        </div>
      ) : widget.widgetType === 'FLAKY_AUTOTESTS' ? (
        <div className="divide-y divide-slate-800/60">
          {(data || []).length === 0 ? (
            <div className="text-xs text-slate-500">Flaky автотесты не обнаружены</div>
          ) : (
            (data || []).map((at: any) => (
              <div key={at.id} className="py-2 flex items-center justify-between text-xs">
                <span className="text-slate-200 truncate flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {at.name}
                </span>
                <span className="text-amber-400 font-mono">
                  {at.flakyCount}/{at.totalRuns}
                </span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
};

export const CustomDashboardsPanel: React.FC = () => {
  const { currentProject, user } = useAppStore();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newShared, setNewShared] = useState(true);
  const [widgetTitle, setWidgetTitle] = useState('');
  const [widgetType, setWidgetType] = useState('KPI_SUMMARY');
  const [widgetWidth, setWidgetWidth] = useState<1 | 2>(1);
  const [widgetPriority, setWidgetPriority] = useState('');

  const { data: dashboards = [], isLoading } = useQuery<any[]>({
    queryKey: ['dashboards', currentProject?.id],
    queryFn: async () => (await api.get(`/projects/${currentProject!.id}/dashboards`)).data,
    enabled: Boolean(currentProject?.id),
  });

  const activeDashboard =
    dashboards.find((d) => d.id === selectedId) || dashboards[0] || null;

  const canEdit =
    Boolean(activeDashboard) &&
    (activeDashboard.ownerId === user?.id || user?.role === 'ADMIN');

  const createDashMutation = useMutation({
    mutationFn: () =>
      api.post(`/projects/${currentProject!.id}/dashboards`, {
        title: newTitle,
        isShared: newShared,
        withDefaults: true,
      }),
    onSuccess: (res) => {
      toast.success('Дашборд создан');
      setNewTitle('');
      setSelectedId(res.data.id);
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка создания'),
  });

  const toggleShareMutation = useMutation({
    mutationFn: (isShared: boolean) =>
      api.patch(`/projects/${currentProject!.id}/dashboards/${activeDashboard.id}`, { isShared }),
    onSuccess: () => {
      toast.success('Настройки доступа обновлены');
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
  });

  const deleteDashMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/projects/${currentProject!.id}/dashboards/${id}`),
    onSuccess: () => {
      toast.success('Дашборд удалён');
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
  });

  const addWidgetMutation = useMutation({
    mutationFn: () =>
      api.post(`/projects/${currentProject!.id}/dashboards/${activeDashboard.id}/widgets`, {
        title:
          widgetTitle.trim() ||
          WIDGET_TYPES.find((w) => w.value === widgetType)?.label ||
          widgetType,
        widgetType,
        width: widgetWidth,
        filters: widgetPriority ? { priority: widgetPriority } : undefined,
      }),
    onSuccess: () => {
      toast.success('Виджет добавлен');
      setWidgetTitle('');
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
  });

  const deleteWidgetMutation = useMutation({
    mutationFn: (widgetId: string) =>
      api.delete(`/projects/${currentProject!.id}/dashboards/${activeDashboard.id}/widgets/${widgetId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
  });

  const toggleWidgetWidthMutation = useMutation({
    mutationFn: ({ widgetId, width }: { widgetId: string; width: number }) =>
      api.patch(`/projects/${currentProject!.id}/dashboards/${activeDashboard.id}/widgets/${widgetId}`, {
        width,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboards', currentProject?.id] });
    },
  });

  if (!currentProject) return null;

  return (
    <div className="space-y-5">
      {/* Create & Select Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {dashboards.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedId(d.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                activeDashboard?.id === d.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {d.title}
              {d.isShared ? <Share2 className="w-3 h-3 opacity-70" /> : <Lock className="w-3 h-3 opacity-70" />}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Новый дашборд..."
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
          />
          <label className="flex items-center gap-1 text-xs text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={newShared}
              onChange={(e) => setNewShared(e.target.checked)}
            />
            Общий
          </label>
          <button
            onClick={() => createDashMutation.mutate()}
            disabled={!newTitle.trim() || createDashMutation.isPending}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Создать
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-xs text-slate-400">Загрузка дашбордов...</div>
      ) : !activeDashboard ? (
        <div className="p-10 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
          Создайте первый пользовательский дашборд с настраиваемыми виджетами.
        </div>
      ) : (
        <>
          {/* Active Dashboard Controls */}
          {canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={widgetType}
                  onChange={(e) => setWidgetType(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  {WIDGET_TYPES.map((wt) => (
                    <option key={wt.value} value={wt.value}>
                      {wt.label}
                    </option>
                  ))}
                </select>
                <input
                  value={widgetTitle}
                  onChange={(e) => setWidgetTitle(e.target.value)}
                  placeholder="Заголовок виджета (опц.)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <select
                  value={widgetPriority}
                  onChange={(e) => setWidgetPriority(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="">Все приоритеты</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
                <select
                  value={widgetWidth}
                  onChange={(e) => setWidgetWidth(Number(e.target.value) as 1 | 2)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value={1}>1/2 ширины</option>
                  <option value={2}>Полная ширина</option>
                </select>
                <button
                  onClick={() => addWidgetMutation.mutate()}
                  disabled={addWidgetMutation.isPending}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить виджет
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleShareMutation.mutate(!activeDashboard.isShared)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 flex items-center gap-1.5"
                >
                  {activeDashboard.isShared ? <Share2 className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5" />}
                  {activeDashboard.isShared ? 'Общий доступ' : 'Личный'}
                </button>
                <button
                  onClick={() => deleteDashMutation.mutate(activeDashboard.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg border border-slate-800"
                  title="Удалить дашборд"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Widgets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(activeDashboard.widgets || []).map((w: any) => (
              <WidgetCard
                key={w.id}
                projectId={currentProject.id}
                dashboardId={activeDashboard.id}
                widget={w}
                canEdit={canEdit}
                onDelete={() => deleteWidgetMutation.mutate(w.id)}
                onToggleWidth={() =>
                  toggleWidgetWidthMutation.mutate({
                    widgetId: w.id,
                    width: w.width === 2 ? 1 : 2,
                  })
                }
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
