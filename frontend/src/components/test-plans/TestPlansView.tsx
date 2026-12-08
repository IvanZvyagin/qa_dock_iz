import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Play,
  ChevronLeft,
  X,
  Folder,
  FolderPlus,
  Trash2,
  Edit3,
  Check,
  ListChecks,
  FileText,
  Bot,
  User,
  Calendar,
  Layers,
  BarChart3,
  PlaySquare,
  SlidersHorizontal,
  ExternalLink,
  Lock,
  Unlock,
  RefreshCw,
  Upload,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { cn, getPriorityColor, getPriorityLabel } from '../../lib/utils';
import { exportTestPlanToHtml, exportTestPlanToXlsx } from '../../lib/reportExport';
import { TableSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';
import { ImportTestPlanModal } from './ImportTestPlanModal';

const PLAN_STATUS_META: Record<string, { label: string; cls: string }> = {
  PLANNED: {
    label: 'Новый',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  },
  IN_PROGRESS: {
    label: 'В работе',
    cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  COMPLETED: {
    label: 'Завершён',
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  ARCHIVED: {
    label: 'Архив',
    cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30',
  },
};

const POINT_STATUS_META: Record<string, { label: string; cls: string; dot: string }> = {
  NOT_STARTED: {
    label: 'Не запущен',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    dot: 'bg-slate-400',
  },
  PASSED: {
    label: 'Пройден',
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  FAILED: {
    label: 'Провален',
    cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    dot: 'bg-rose-500',
  },
  BLOCKED: {
    label: 'Заблокирован',
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    dot: 'bg-amber-500',
  },
  SKIPPED: {
    label: 'Пропущен',
    cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30',
    dot: 'bg-zinc-400',
  },
};

export const TestPlansView: React.FC = () => {
  const {
    currentProject,
    setActiveTestRunId,
    activeTestPlanId,
    setActiveTestPlanId,
    user,
  } = useAppStore();
  const queryClient = useQueryClient();
  const toast = useToast();

  const isAdmin =
    user?.role === 'ADMIN' ||
    ((currentProject as any)?.members || []).some(
      (m: any) => m.userId === user?.id && m.role === 'ADMIN',
    );

  // List view state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedPlanId, setSelectedPlanIdState] = useState<string | null>(activeTestPlanId);
  const setSelectedPlanId = (id: string | null) => {
    setSelectedPlanIdState(id);
    setActiveTestPlanId(id);
  };

  useEffect(() => {
    setSelectedPlanIdState(activeTestPlanId);
  }, [activeTestPlanId]);

  // Create Plan modal state
  const [isCreating, setIsCreating] = useState(false);
  const [isImportingPlan, setIsImportingPlan] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [build, setBuild] = useState('');
  const [productName, setProductName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([]);
  const [selectedConfigIds, setSelectedConfigIds] = useState<string[]>([]);
  const [modalSearch, setModalSearch] = useState('');

  // Workspace state
  const [workspaceTab, setWorkspaceTab] = useState<'suites' | 'runs' | 'analytics'>('suites');
  const [selectedSuiteId, setSelectedSuiteId] = useState<string | null>(null);
  const [selectedPointIds, setSelectedPointIds] = useState<string[]>([]);
  const [pointSearch, setPointSearch] = useState('');
  const [pointStatusFilter, setPointStatusFilter] = useState('');
  const [pointConfigFilter, setPointConfigFilter] = useState('');

  // Suite creation / rename
  const [isAddingSuite, setIsAddingSuite] = useState(false);
  const [newSuiteName, setNewSuiteName] = useState('');
  const [editingSuiteId, setEditingSuiteId] = useState<string | null>(null);
  const [editingSuiteName, setEditingSuiteName] = useState('');

  // Add Tests to Suite modal
  const [isAddTestsOpen, setIsAddTestsOpen] = useState(false);
  const [addTestsSearch, setAddTestsSearch] = useState('');
  const [addTestsCaseIds, setAddTestsCaseIds] = useState<string[]>([]);
  const [addTestsConfigIds, setAddTestsConfigIds] = useState<string[]>([]);
  const [addTestsAssigneeId, setAddTestsAssigneeId] = useState<string>('');

  // Fetch Test Plans
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['test-plans', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/test-plans`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  // Fetch Single Plan Details
  const { data: selectedPlan, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId],
    queryFn: async () => {
      if (!currentProject?.id || !selectedPlanId) return null;
      const res = await api.get(`/projects/${currentProject.id}/test-plans/${selectedPlanId}`);
      return res.data;
    },
    enabled: !!currentProject?.id && !!selectedPlanId,
  });

  // Fetch Project Configurations
  const { data: configurations = [] } = useQuery({
    queryKey: ['configurations', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/configurations`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  // Fetch Project Details (for members / assignees)
  const { data: projectDetail } = useQuery({
    queryKey: ['project-detail', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return null;
      const res = await api.get(`/projects/${currentProject.id}`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  const members: Array<{ id: string; name: string; email: string }> = useMemo(() => {
    return (projectDetail?.members || []).map((m: any) => m.user).filter(Boolean);
  }, [projectDetail]);

  // Fetch Available Test Cases for modals
  const { data: testCases = [] } = useQuery({
    queryKey: ['test-cases-all', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/test-cases?limit=300`);
      return res.data.items || [];
    },
    enabled: (isCreating || isAddTestsOpen) && !!currentProject?.id,
  });

  // Mutations
  const createPlanMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) throw new Error('Проект не выбран');
      if (!title.trim()) throw new Error('Введите название тест-плана');
      const res = await api.post(`/projects/${currentProject.id}/test-plans`, {
        title: title.trim(),
        description: description.trim() || undefined,
        build: build.trim() || undefined,
        productName: productName.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        testCaseIds: selectedCaseIds.length > 0 ? selectedCaseIds : undefined,
        configurationIds: selectedConfigIds.length > 0 ? selectedConfigIds : undefined,
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Тест-план создан', `«${title.trim()}»`);
      setIsCreating(false);
      setTitle('');
      setDescription('');
      setBuild('');
      setProductName('');
      setStartDate('');
      setEndDate('');
      setSelectedCaseIds([]);
      setSelectedConfigIds([]);
      setSelectedPlanId(data.id);
      setSelectedSuiteId(null);
    },
    onError: (err: any) => {
      toast.error('Ошибка', err.response?.data?.message || err.message);
    },
  });

  const updatePlanMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.patch(`/projects/${currentProject.id}/test-plans/${selectedPlanId}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
    },
  });

  const deletePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/test-plans/${planId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setSelectedPlanId(null);
      toast.success('Удалено', 'Тест-план удалён');
    },
  });

  const createSuiteMutation = useMutation({
    mutationFn: async (name: string) => {
      if (!currentProject?.id || !selectedPlanId) return;
      const res = await api.post(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/suites`,
        { name },
      );
      return res.data;
    },
    onSuccess: (suite) => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      setIsAddingSuite(false);
      setNewSuiteName('');
      if (suite?.id) setSelectedSuiteId(suite.id);
    },
  });

  const updateSuiteMutation = useMutation({
    mutationFn: async ({ suiteId, name }: { suiteId: string; name: string }) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.patch(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/suites/${suiteId}`,
        { name },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      setEditingSuiteId(null);
    },
  });

  const deleteSuiteMutation = useMutation({
    mutationFn: async (suiteId: string) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.delete(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/suites/${suiteId}`,
      );
    },
    onSuccess: (_, suiteId) => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      if (selectedSuiteId === suiteId) setSelectedSuiteId(null);
    },
  });

  const addPointsMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id || !selectedPlanId) return;
      let targetSuiteId = selectedSuiteId;
      if (!targetSuiteId) {
        if (selectedPlan?.suites?.length > 0) {
          targetSuiteId = selectedPlan.suites[0].id;
        } else {
          const sRes = await api.post(
            `/projects/${currentProject.id}/test-plans/${selectedPlanId}/suites`,
            { name: 'Основной набор' },
          );
          targetSuiteId = sRes.data.id;
        }
      }
      return api.post(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/suites/${targetSuiteId}/points`,
        {
          testCaseIds: addTestsCaseIds,
          configurationIds: addTestsConfigIds.length > 0 ? addTestsConfigIds : undefined,
          assigneeId: addTestsAssigneeId || null,
        },
      );
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
      toast.success('Точки добавлены', `Создано точек тестирования: ${res?.data?.created ?? 0}`);
      setIsAddTestsOpen(false);
      setAddTestsCaseIds([]);
      setAddTestsConfigIds([]);
      setAddTestsAssigneeId('');
    },
    onError: (err: any) => {
      toast.error('Ошибка', err.response?.data?.message || err.message);
    },
  });

  const bulkUpdatePointsMutation = useMutation({
    mutationFn: async (payload: {
      pointIds: string[];
      assigneeId?: string | null;
      status?: string;
    }) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.patch(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/points/bulk`,
        payload,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
    },
  });

  const bulkDeletePointsMutation = useMutation({
    mutationFn: async (pointIds: string[]) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.post(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/points/bulk-delete`,
        { pointIds },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
      setSelectedPointIds([]);
      toast.success('Удалено', 'Выбранные точки удалены');
    },
  });

  const launchRunMutation = useMutation({
    mutationFn: async (payload: { pointIds?: string[]; suiteId?: string; title?: string }) => {
      if (!currentProject?.id || !selectedPlanId) return;
      const res = await api.post(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/run`,
        payload,
      );
      return res.data;
    },
    onSuccess: (run) => {
      queryClient.invalidateQueries({ queryKey: ['test-plan-detail', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-runs', currentProject?.id] });
      toast.success('Тест-ран запущен', run.title);
      setActiveTestRunId(run.id);
    },
    onError: (err: any) => {
      toast.error('Не удалось запустить', err.response?.data?.message || err.message);
    },
  });

  const toggleLockMutation = useMutation({
    mutationFn: async (isLocked: boolean) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.patch(`/projects/${currentProject.id}/test-plans/${selectedPlanId}/lock`, {
        isLocked,
      });
    },
    onSuccess: (_, isLocked) => {
      queryClient.invalidateQueries({ queryKey: ['test-plan', currentProject?.id, selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['test-plans', currentProject?.id] });
      toast.success(isLocked ? 'Тест-план заморожен' : 'Тест-план разморожен');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  const syncPointVersionMutation = useMutation({
    mutationFn: async (pointId: string) => {
      if (!currentProject?.id || !selectedPlanId) return;
      return api.post(
        `/projects/${currentProject.id}/test-plans/${selectedPlanId}/points/${pointId}/sync-version`,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-plan', currentProject?.id, selectedPlanId] });
      toast.success('Версия тест-кейса в точке обновлена');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  // Filtered plans for list view
  const filteredPlans = useMemo(() => {
    return plans.filter((p: any) => {
      const matchSearch =
        !search.trim() ||
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        (p.build || '').toLowerCase().includes(search.toLowerCase());
      const matchStatus = !statusFilter || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [plans, search, statusFilter]);

  // Filtered points for workspace
  const filteredPoints = useMemo(() => {
    const pts = selectedPlan?.testPoints || [];
    return pts.filter((pt: any) => {
      if (selectedSuiteId && pt.testPlanSuiteId !== selectedSuiteId) return false;
      if (pointStatusFilter && pt.status !== pointStatusFilter) return false;
      if (pointConfigFilter && pt.configurationId !== pointConfigFilter) return false;
      if (pointSearch.trim()) {
        const q = pointSearch.toLowerCase();
        const matchTitle = pt.testCase?.title?.toLowerCase().includes(q);
        const matchId = String(pt.testCase?.numericId || '').includes(q);
        if (!matchTitle && !matchId) return false;
      }
      return true;
    });
  }, [selectedPlan, selectedSuiteId, pointStatusFilter, pointConfigFilter, pointSearch]);

  // Plan stats
  const planStats = useMemo(() => {
    const pts = selectedPlan?.testPoints || [];
    const total = pts.length;
    const passed = pts.filter((p: any) => p.status === 'PASSED').length;
    const failed = pts.filter((p: any) => p.status === 'FAILED').length;
    const blocked = pts.filter((p: any) => p.status === 'BLOCKED').length;
    const skipped = pts.filter((p: any) => p.status === 'SKIPPED').length;
    const notStarted = pts.filter((p: any) => p.status === 'NOT_STARTED').length;
    return { total, passed, failed, blocked, skipped, notStarted };
  }, [selectedPlan]);

  const renderProgressBar = (stats: {
    total: number;
    passed: number;
    failed: number;
    blocked: number;
    skipped: number;
    notStarted: number;
  }) => {
    if (!stats || stats.total === 0) {
      return <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden" />;
    }
    const pct = (n: number) => `${(n / stats.total) * 100}%`;
    return (
      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
        {stats.passed > 0 && <div style={{ width: pct(stats.passed) }} className="bg-emerald-500" />}
        {stats.failed > 0 && <div style={{ width: pct(stats.failed) }} className="bg-rose-500" />}
        {stats.blocked > 0 && <div style={{ width: pct(stats.blocked) }} className="bg-amber-500" />}
        {stats.skipped > 0 && <div style={{ width: pct(stats.skipped) }} className="bg-zinc-500" />}
      </div>
    );
  };

  // ============================================================================
  // WORKSPACE VIEW (Selected Test Plan)
  // ============================================================================
  if (selectedPlanId) {
    const suites = selectedPlan?.suites || [];
    const allPoints = selectedPlan?.testPoints || [];

    return (
      <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-[#0b0e14] overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111318] shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => {
                  setSelectedPlanId(null);
                  setSelectedSuiteId(null);
                  setSelectedPointIds([]);
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-500 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Все тест-планы
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                    {selectedPlan?.title || 'Загрузка...'}
                  </h2>
                  {selectedPlan && (
                    <select
                      value={selectedPlan.status}
                      onChange={(e) => updatePlanMutation.mutate({ status: e.target.value })}
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[11px] font-medium border bg-transparent cursor-pointer focus:outline-none',
                        PLAN_STATUS_META[selectedPlan.status]?.cls,
                      )}
                    >
                      {Object.entries(PLAN_STATUS_META).map(([k, v]) => (
                        <option key={k} value={k} className="bg-[#111318] text-slate-200">
                          {v.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                  {selectedPlan?.build && <span>Сборка: {selectedPlan.build}</span>}
                  {selectedPlan?.productName && <span>Продукт: {selectedPlan.productName}</span>}
                  {(selectedPlan?.startDate || selectedPlan?.endDate) && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {selectedPlan.startDate
                        ? new Date(selectedPlan.startDate).toLocaleDateString('ru-RU')
                        : '—'}{' '}
                      –{' '}
                      {selectedPlan.endDate
                        ? new Date(selectedPlan.endDate).toLocaleDateString('ru-RU')
                        : '—'}
                    </span>
                  )}
                  <span>Точек: {planStats.total}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="w-40 hidden md:block">
                <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                  <span>Прогресс</span>
                  <span>
                    {planStats.total > 0
                      ? `${Math.round((planStats.passed / planStats.total) * 100)}%`
                      : '0%'}
                  </span>
                </div>
                {renderProgressBar(planStats)}
              </div>

              <button
                onClick={() =>
                  launchRunMutation.mutate({
                    suiteId: selectedSuiteId || undefined,
                  })
                }
                disabled={planStats.total === 0 || launchRunMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {selectedSuiteId ? 'Запустить набор' : 'Запустить тест-план'}
              </button>

              <button
                onClick={async () => {
                  try {
                    const res = await api.post(`/projects/${currentProject!.id}/automation/trigger`, {
                      testPlanId: selectedPlanId,
                    });
                    if (res.data?.triggered) {
                      toast.success(`CI/CD пайплайн запущен (${res.data.integrationName})`);
                    } else {
                      toast.error(`CI/CD ответил ошибкой: ${res.data?.error || res.data?.httpStatus}`);
                    }
                  } catch (err: any) {
                    toast.error(err.response?.data?.message || 'Настройте CICD_WEBHOOK в Настройках → Интеграции');
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 text-xs font-medium transition-colors"
                title="Запустить CI/CD пайплайн для этого тест-плана"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Запустить CI/CD</span>
              </button>

              <button
                onClick={() => toggleLockMutation.mutate(!selectedPlan?.isLocked)}
                disabled={toggleLockMutation.isPending}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors',
                  selectedPlan?.isLocked
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                    : 'border-slate-800 text-slate-300 hover:bg-slate-800',
                )}
                title={selectedPlan?.isLocked ? 'Разморозить тест-план' : 'Заморозить тест-план'}
              >
                {selectedPlan?.isLocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Заморожен</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Заморозить</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await exportTestPlanToXlsx(selectedPlan, currentProject?.name);
                    toast.success('Отчёт выгружен', 'Формат Excel (.xlsx)');
                  } catch {
                    toast.error('Не удалось выгрузить XLSX-отчёт');
                  }
                }}
                className="flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 text-xs font-medium transition-colors"
                title="Скачать отчёт по тест-плану в Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>XLSX</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  exportTestPlanToHtml(selectedPlan, currentProject?.name);
                  toast.success('Отчёт выгружен', 'Формат HTML');
                }}
                className="flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 text-xs font-medium transition-colors"
                title="Скачать отчёт по тест-плану в HTML"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                <span>HTML</span>
              </button>

              {isAdmin && (
                <button
                  onClick={() => {
                    if (confirm(`Удалить тест-план «${selectedPlan?.title}»?`)) {
                      deletePlanMutation.mutate(selectedPlanId);
                    }
                  }}
                  className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30"
                  title="Удалить тест-план (только администратор)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Workspace Tabs */}
          <div className="flex items-center gap-1 mt-3 -mb-3.5">
            {[
              { id: 'suites' as const, label: 'Тестовые наборы', icon: Layers, count: planStats.total },
              {
                id: 'runs' as const,
                label: 'Запуски',
                icon: PlaySquare,
                count: selectedPlan?.testRuns?.length || 0,
              },
              { id: 'analytics' as const, label: 'Сводка', icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={cn(
                    'flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors',
                    active
                      ? 'border-indigo-500 text-indigo-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200',
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-800 text-slate-300">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        {isLoadingDetail ? (
          <div className="p-6">
            <TableSkeleton />
          </div>
        ) : workspaceTab === 'suites' ? (
          <div className="flex-1 flex overflow-hidden">
            {/* Left Suites Sidebar */}
            <div className="w-64 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111318] flex flex-col shrink-0">
              <div className="px-3 py-2.5 border-b border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Наборы ({suites.length})
                </span>
                <button
                  onClick={() => setIsAddingSuite(true)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-indigo-400"
                  title="Создать набор"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                <button
                  onClick={() => {
                    setSelectedSuiteId(null);
                    setSelectedPointIds([]);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors',
                    selectedSuiteId === null
                      ? 'bg-indigo-600/15 text-indigo-400 font-medium'
                      : 'text-slate-300 hover:bg-slate-800/60',
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    Все точки
                  </span>
                  <span className="text-[10px] text-slate-500">{allPoints.length}</span>
                </button>

                {suites.map((s: any) => {
                  const count = allPoints.filter((p: any) => p.testPlanSuiteId === s.id).length;
                  const isSelected = selectedSuiteId === s.id;
                  return (
                    <div
                      key={s.id}
                      className={cn(
                        'group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer',
                        isSelected
                          ? 'bg-indigo-600/15 text-indigo-400 font-medium'
                          : 'text-slate-300 hover:bg-slate-800/60',
                      )}
                      onClick={() => {
                        setSelectedSuiteId(s.id);
                        setSelectedPointIds([]);
                      }}
                    >
                      {editingSuiteId === s.id ? (
                        <input
                          autoFocus
                          value={editingSuiteName}
                          onChange={(e) => setEditingSuiteName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && editingSuiteName.trim()) {
                              updateSuiteMutation.mutate({
                                suiteId: s.id,
                                name: editingSuiteName.trim(),
                              });
                            } else if (e.key === 'Escape') {
                              setEditingSuiteId(null);
                            }
                          }}
                          onBlur={() => setEditingSuiteId(null)}
                          className="w-full px-1.5 py-0.5 rounded bg-[#0b0e14] border border-indigo-500 text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <>
                          <span className="flex items-center gap-2 truncate">
                            <Folder className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{s.name}</span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] text-slate-500 group-hover:hidden">
                              {count}
                            </span>
                            <div className="hidden group-hover:flex items-center gap-0.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingSuiteId(s.id);
                                  setEditingSuiteName(s.name);
                                }}
                                className="p-0.5 hover:text-white"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`Удалить набор «${s.name}» и все его точки?`)) {
                                    deleteSuiteMutation.mutate(s.id);
                                  }
                                }}
                                className="p-0.5 hover:text-rose-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}

                {isAddingSuite && (
                  <div className="p-1.5">
                    <input
                      autoFocus
                      value={newSuiteName}
                      onChange={(e) => setNewSuiteName(e.target.value)}
                      placeholder="Название набора..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newSuiteName.trim()) {
                          createSuiteMutation.mutate(newSuiteName.trim());
                        } else if (e.key === 'Escape') {
                          setIsAddingSuite(false);
                          setNewSuiteName('');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-indigo-500 text-xs text-white focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right Test Points Table */}
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Points Toolbar */}
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-[#0f1219] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={pointSearch}
                      onChange={(e) => setPointSearch(e.target.value)}
                      placeholder="Поиск по ID или названию..."
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-[#111318] border border-slate-800 text-xs text-slate-200 w-56 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <select
                    value={pointStatusFilter}
                    onChange={(e) => setPointStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#111318] border border-slate-800 text-xs text-slate-300 focus:outline-none"
                  >
                    <option value="">Все статусы</option>
                    {Object.entries(POINT_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>

                  {configurations.length > 0 && (
                    <select
                      value={pointConfigFilter}
                      onChange={(e) => setPointConfigFilter(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#111318] border border-slate-800 text-xs text-slate-300 focus:outline-none"
                    >
                      <option value="">Все конфигурации</option>
                      {configurations.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {selectedPointIds.length > 0 && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30">
                      <span className="text-[11px] text-indigo-300 font-medium">
                        Выбрано: {selectedPointIds.length}
                      </span>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value !== '') {
                            bulkUpdatePointsMutation.mutate({
                              pointIds: selectedPointIds,
                              assigneeId: e.target.value === 'UNASSIGN' ? null : e.target.value,
                            });
                            e.target.value = '';
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-[#111318] border border-slate-700 text-[11px] text-slate-200"
                      >
                        <option value="" disabled>
                          Назначить...
                        </option>
                        <option value="UNASSIGN">Снять исполнителя</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>

                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            bulkUpdatePointsMutation.mutate({
                              pointIds: selectedPointIds,
                              status: e.target.value,
                            });
                            e.target.value = '';
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-[#111318] border border-slate-700 text-[11px] text-slate-200"
                      >
                        <option value="" disabled>
                          Статус...
                        </option>
                        {Object.entries(POINT_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => launchRunMutation.mutate({ pointIds: selectedPointIds })}
                        className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium"
                      >
                        Запустить
                      </button>

                      <button
                        onClick={() => bulkDeletePointsMutation.mutate(selectedPointIds)}
                        className="p-1 text-rose-400 hover:text-rose-300"
                        title="Удалить выбранные"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => {
                      const defaultCfg = configurations.find((c: any) => c.isDefault);
                      setAddTestsConfigIds(defaultCfg ? [defaultCfg.id] : []);
                      setIsAddTestsOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Добавить тесты
                  </button>
                </div>
              </div>

              {/* Points Table */}
              <div className="flex-1 overflow-auto">
                {filteredPoints.length === 0 ? (
                  <div className="p-12 text-center">
                    <Layers className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <div className="text-sm font-medium text-slate-300">
                      Точек тестирования пока нет
                    </div>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      Добавьте тест-кейсы и выберите конфигурации, чтобы сформировать точки тестирования.
                    </p>
                    <button
                      onClick={() => setIsAddTestsOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Добавить тесты
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#111318] border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 z-10">
                      <tr>
                        <th className="py-2.5 px-3 w-9">
                          <input
                            type="checkbox"
                            checked={
                              filteredPoints.length > 0 &&
                              selectedPointIds.length === filteredPoints.length
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedPointIds(filteredPoints.map((p: any) => p.id));
                              } else {
                                setSelectedPointIds([]);
                              }
                            }}
                            className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                          />
                        </th>
                        <th className="py-2.5 px-3 w-24">ID</th>
                        <th className="py-2.5 px-3">Название</th>
                        <th className="py-2.5 px-3 w-44">Конфигурация</th>
                        <th className="py-2.5 px-3 w-28">Приоритет</th>
                        <th className="py-2.5 px-3 w-44">Исполнитель</th>
                        <th className="py-2.5 px-3 w-36">Статус</th>
                        <th className="py-2.5 px-3 w-16 text-right">Запуск</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 text-xs">
                      {filteredPoints.map((pt: any) => {
                        const tc = pt.testCase;
                        const checked = selectedPointIds.includes(pt.id);
                        const stMeta = POINT_STATUS_META[pt.status] || POINT_STATUS_META.NOT_STARTED;
                        return (
                          <tr
                            key={pt.id}
                            className={cn(
                              'hover:bg-slate-800/30 transition-colors',
                              checked && 'bg-indigo-500/5',
                            )}
                          >
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedPointIds([...selectedPointIds, pt.id]);
                                  } else {
                                    setSelectedPointIds(
                                      selectedPointIds.filter((id) => id !== pt.id),
                                    );
                                  }
                                }}
                                className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-400">
                              {tc?.numericId || '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                {tc?.workItemType === 'CHECKLIST' ? (
                                  <ListChecks className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                )}
                                <span className="text-slate-200 font-medium truncate max-w-md">
                                  {tc?.title}
                                </span>
                                {tc?.isAutomated && (
                                  <Bot className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                )}
                                {tc?.version && pt.testCaseVersion && tc.version > pt.testCaseVersion && (
                                  <button
                                    type="button"
                                    disabled={selectedPlan?.isLocked || syncPointVersionMutation.isPending}
                                    onClick={() => syncPointVersionMutation.mutate(pt.id)}
                                    title={`Кейс обновлён (v${pt.testCaseVersion} → v${tc.version}). Нажмите, чтобы синхронизировать версию.`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 disabled:opacity-50 shrink-0"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" />
                                    v{pt.testCaseVersion}→v{tc.version}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {pt.configuration ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-slate-800 text-slate-300 border border-slate-700">
                                  <SlidersHorizontal className="w-2.5 h-2.5 text-indigo-400" />
                                  {pt.configuration.name}
                                </span>
                              ) : (
                                <span className="text-slate-500 text-[11px]">По умолчанию</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={cn(
                                  'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-medium border leading-tight',
                                  getPriorityColor(tc?.priority),
                                )}
                              >
                                {getPriorityLabel(tc?.priority)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={pt.assigneeId || ''}
                                onChange={(e) =>
                                  bulkUpdatePointsMutation.mutate({
                                    pointIds: [pt.id],
                                    assigneeId: e.target.value || null,
                                  })
                                }
                                className="w-full px-2 py-1 rounded bg-[#111318] border border-slate-800 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500"
                              >
                                <option value="">Не назначен</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={pt.status}
                                onChange={(e) =>
                                  bulkUpdatePointsMutation.mutate({
                                    pointIds: [pt.id],
                                    status: e.target.value,
                                  })
                                }
                                className={cn(
                                  'px-2 py-1 rounded-md text-[11px] font-medium border bg-[#111318] focus:outline-none cursor-pointer',
                                  stMeta.cls,
                                )}
                              >
                                {Object.entries(POINT_STATUS_META).map(([k, v]) => (
                                  <option key={k} value={k} className="bg-[#111318] text-slate-200">
                                    {v.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                onClick={() => launchRunMutation.mutate({ pointIds: [pt.id] })}
                                className="p-1.5 rounded hover:bg-indigo-600/20 text-indigo-400"
                                title="Запустить точку"
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        ) : workspaceTab === 'runs' ? (
          <div className="flex-1 overflow-y-auto p-6">
            {(selectedPlan?.testRuns || []).length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-xl p-12 text-center">
                <PlaySquare className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-300">Запусков пока нет</div>
                <p className="text-xs text-slate-500 mt-1">
                  Нажмите «Запустить тест-план», чтобы создать первый прогон.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedPlan.testRuns.map((run: any) => {
                  const total = run.testResults?.length || 0;
                  const passed =
                    run.testResults?.filter((r: any) => r.status === 'PASSED').length || 0;
                  return (
                    <div
                      key={run.id}
                      className="p-4 rounded-xl border border-slate-800 bg-[#111318] flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white">{run.title}</span>
                          {run.configuration && (
                            <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">
                              {run.configuration.name}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-3">
                          <span>Окружение: {run.environment || 'Default'}</span>
                          <span>
                            Пройдено: {passed} / {total}
                          </span>
                          <span>{new Date(run.createdAt).toLocaleString('ru-RU')}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setActiveTestRunId(run.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                      >
                        Открыть прогон
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Analytics Tab */
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { label: 'Всего точек', val: planStats.total, cls: 'text-white' },
                { label: 'Пройдено', val: planStats.passed, cls: 'text-emerald-400' },
                { label: 'Провалено', val: planStats.failed, cls: 'text-rose-400' },
                { label: 'Заблокировано', val: planStats.blocked, cls: 'text-amber-400' },
                { label: 'Не запущено', val: planStats.notStarted, cls: 'text-slate-400' },
              ].map((card) => (
                <div
                  key={card.label}
                  className="p-4 rounded-xl border border-slate-800 bg-[#111318]"
                >
                  <div className="text-xs text-slate-400">{card.label}</div>
                  <div className={cn('text-2xl font-bold mt-1', card.cls)}>{card.val}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* By Configuration */}
              <div className="p-4 rounded-xl border border-slate-800 bg-[#111318]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  По конфигурациям
                </h4>
                <div className="space-y-2.5">
                  {Array.from(
                    new Set(
                      allPoints.map((p: any) => p.configuration?.name || 'По умолчанию'),
                    ),
                  ).map((cfgName: any) => {
                    const pts = allPoints.filter(
                      (p: any) => (p.configuration?.name || 'По умолчанию') === cfgName,
                    );
                    const passed = pts.filter((p: any) => p.status === 'PASSED').length;
                    return (
                      <div key={cfgName} className="text-xs">
                        <div className="flex justify-between text-slate-300 mb-1">
                          <span>{cfgName}</span>
                          <span>
                            {passed} / {pts.length}
                          </span>
                        </div>
                        {renderProgressBar({
                          total: pts.length,
                          passed,
                          failed: pts.filter((p: any) => p.status === 'FAILED').length,
                          blocked: pts.filter((p: any) => p.status === 'BLOCKED').length,
                          skipped: pts.filter((p: any) => p.status === 'SKIPPED').length,
                          notStarted: pts.filter((p: any) => p.status === 'NOT_STARTED').length,
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* By Assignee */}
              <div className="p-4 rounded-xl border border-slate-800 bg-[#111318]">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  По исполнителям
                </h4>
                <div className="space-y-2.5">
                  {Array.from(
                    new Set(allPoints.map((p: any) => p.assignee?.name || 'Не назначен')),
                  ).map((userName: any) => {
                    const pts = allPoints.filter(
                      (p: any) => (p.assignee?.name || 'Не назначен') === userName,
                    );
                    const passed = pts.filter((p: any) => p.status === 'PASSED').length;
                    return (
                      <div key={userName} className="text-xs">
                        <div className="flex justify-between text-slate-300 mb-1">
                          <span className="flex items-center gap-1.5">
                            <User className="w-3 h-3 text-slate-400" />
                            {userName}
                          </span>
                          <span>
                            {passed} / {pts.length}
                          </span>
                        </div>
                        {renderProgressBar({
                          total: pts.length,
                          passed,
                          failed: pts.filter((p: any) => p.status === 'FAILED').length,
                          blocked: pts.filter((p: any) => p.status === 'BLOCKED').length,
                          skipped: pts.filter((p: any) => p.status === 'SKIPPED').length,
                          notStarted: pts.filter((p: any) => p.status === 'NOT_STARTED').length,
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Add Tests to Suite Modal */}
        {isAddTestsOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#111318] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Добавить тесты в набор
                </h3>
                <button
                  onClick={() => setIsAddTestsOpen(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 flex-1">
                {/* Configurations selection */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Конфигурации (для каждого выбранного теста создадутся точки по конфигурациям)
                  </label>
                  {configurations.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Конфигурации не созданы — будет использована конфигурация по умолчанию.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {configurations.map((cfg: any) => {
                        const active = addTestsConfigIds.includes(cfg.id);
                        return (
                          <button
                            key={cfg.id}
                            type="button"
                            onClick={() =>
                              setAddTestsConfigIds(
                                active
                                  ? addTestsConfigIds.filter((id) => id !== cfg.id)
                                  : [...addTestsConfigIds, cfg.id],
                              )
                            }
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-xs border transition-colors',
                              active
                                ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                                : 'bg-[#0b0e14] border-slate-800 text-slate-400 hover:text-slate-200',
                            )}
                          >
                            {cfg.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Optional Assignee */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Исполнитель (необязательно)
                  </label>
                  <select
                    value={addTestsAssigneeId}
                    onChange={(e) => setAddTestsAssigneeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-slate-200"
                  >
                    <option value="">Не назначен</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Test Cases Picker */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-medium text-slate-400">
                      Тест-кейсы ({addTestsCaseIds.length} выбрано)
                    </label>
                    <input
                      value={addTestsSearch}
                      onChange={(e) => setAddTestsSearch(e.target.value)}
                      placeholder="Поиск тест-кейсов..."
                      className="px-2.5 py-1 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-slate-200 w-56"
                    />
                  </div>
                  <div className="border border-slate-800 rounded-lg max-h-64 overflow-y-auto divide-y divide-slate-800/60 bg-[#0b0e14]">
                    {testCases
                      .filter(
                        (tc: any) =>
                          !addTestsSearch.trim() ||
                          tc.title.toLowerCase().includes(addTestsSearch.toLowerCase()) ||
                          String(tc.numericId || '').includes(addTestsSearch),
                      )
                      .map((tc: any) => {
                        const checked = addTestsCaseIds.includes(tc.id);
                        return (
                          <label
                            key={tc.id}
                            className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-800/40 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAddTestsCaseIds([...addTestsCaseIds, tc.id]);
                                } else {
                                  setAddTestsCaseIds(
                                    addTestsCaseIds.filter((id) => id !== tc.id),
                                  );
                                }
                              }}
                              className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                            />
                            <span className="font-mono text-slate-500 w-16 shrink-0">
                              {tc.numericId}
                            </span>
                            <span className="text-slate-200 truncate flex-1">{tc.title}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  onClick={() => setIsAddTestsOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300"
                >
                  Отмена
                </button>
                <button
                  onClick={() => addPointsMutation.mutate()}
                  disabled={addTestsCaseIds.length === 0 || addPointsMutation.isPending}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Добавить ({addTestsCaseIds.length * Math.max(1, addTestsConfigIds.length)} точек)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // LIST VIEW (All Test Plans)
  // ============================================================================
  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-[#0b0e14] overflow-hidden">
      {/* Toolbar */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111318] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск тест-планов..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white w-64 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="">Все статусы</option>
            {Object.entries(PLAN_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsImportingPlan(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Импорт (.xlsx)
          </button>
          <button
            onClick={() => setIsCreating(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Создать тест-план
          </button>
        </div>
      </div>

      {/* Plans List */}
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading ? (
          <TableSkeleton />
        ) : filteredPlans.length === 0 ? (
          <div className="border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-12 text-center bg-white/50 dark:bg-[#111318]/50">
            <Layers className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Тест-планов пока нет
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Создайте тест-план, добавьте наборы и конфигурации для планирования релиза.
            </p>
            <button
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Создать первый тест-план
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredPlans.map((plan: any) => {
              const st = PLAN_STATUS_META[plan.status] || PLAN_STATUS_META.PLANNED;
              const stats = plan.stats || {
                total: 0,
                passed: 0,
                failed: 0,
                blocked: 0,
                skipped: 0,
                notStarted: 0,
              };
              return (
                <div
                  key={plan.id}
                  onClick={() => {
                    setSelectedPlanId(plan.id);
                    setSelectedSuiteId(null);
                    setWorkspaceTab('suites');
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] p-4 cursor-pointer hover:border-indigo-500/50 transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {plan.title}
                      </h3>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded text-[10px] font-medium border shrink-0',
                          st.cls,
                        )}
                      >
                        {st.label}
                      </span>
                    </div>
                    {plan.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {plan.description}
                      </p>
                    )}
                    {(plan.build || plan.productName) && (
                      <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400">
                        {plan.build && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                            {plan.build}
                          </span>
                        )}
                        {plan.productName && <span>{plan.productName}</span>}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-800/60">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Наборов: {plan._count?.suites ?? 0} · Точек: {stats.total}
                      </span>
                      <span>Запусков: {plan._count?.testRuns ?? 0}</span>
                    </div>
                    {renderProgressBar(stats)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Test Plan Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#111318] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Новый тест-план</h3>
              <button
                onClick={() => setIsCreating(false)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Название *
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например: Регресс релиза 2.4"
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Сборка (Build)
                  </label>
                  <input
                    value={build}
                    onChange={(e) => setBuild(e.target.value)}
                    placeholder="v2.4.0-rc1"
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Продукт
                  </label>
                  <input
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Web Portal"
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Дата начала
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Дата окончания
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Описание
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Цели и область тестирования..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white"
                />
              </div>

              {configurations.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Конфигурации (необязательно)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {configurations.map((cfg: any) => {
                      const active = selectedConfigIds.includes(cfg.id);
                      return (
                        <button
                          key={cfg.id}
                          type="button"
                          onClick={() =>
                            setSelectedConfigIds(
                              active
                                ? selectedConfigIds.filter((id) => id !== cfg.id)
                                : [...selectedConfigIds, cfg.id],
                            )
                          }
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs border transition-colors',
                            active
                              ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                              : 'bg-[#0b0e14] border-slate-800 text-slate-400',
                          )}
                        >
                          {cfg.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-400">
                    Начальные тест-кейсы ({selectedCaseIds.length} выбрано)
                  </label>
                  <input
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="Поиск..."
                    className="px-2.5 py-1 rounded-lg bg-[#0b0e14] border border-slate-800 text-xs text-white w-48"
                  />
                </div>
                <div className="border border-slate-800 rounded-lg max-h-44 overflow-y-auto divide-y divide-slate-800/60 bg-[#0b0e14]">
                  {testCases
                    .filter(
                      (tc: any) =>
                        !modalSearch.trim() ||
                        tc.title.toLowerCase().includes(modalSearch.toLowerCase()),
                    )
                    .map((tc: any) => {
                      const checked = selectedCaseIds.includes(tc.id);
                      return (
                        <label
                          key={tc.id}
                          className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-800/40 cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCaseIds([...selectedCaseIds, tc.id]);
                              } else {
                                setSelectedCaseIds(
                                  selectedCaseIds.filter((id) => id !== tc.id),
                                );
                              }
                            }}
                            className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                          />
                          <span className="font-mono text-slate-500 w-16 shrink-0">
                            {tc.numericId}
                          </span>
                          <span className="text-slate-200 truncate">{tc.title}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setIsCreating(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300"
              >
                Отмена
              </button>
              <button
                onClick={() => createPlanMutation.mutate()}
                disabled={createPlanMutation.isPending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Создать тест-план
              </button>
            </div>
          </div>
        </div>
      )}
      {currentProject?.id && (
        <ImportTestPlanModal
          isOpen={isImportingPlan}
          onClose={() => setIsImportingPlan(false)}
          projectId={currentProject.id}
          onImported={(planId) => setSelectedPlanId(planId)}
        />
      )}
    </div>
  );
};
