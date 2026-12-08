import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  SkipForward,
  ListChecks,
  ChevronRight,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  Square,
  ArrowLeft,
  Trash2,
  Bug,
  RotateCcw,
  Paperclip,
  Monitor,
  Keyboard,
  GitBranch,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import {
  cn,
  getPriorityColor,
  getStatusColor,
  getPriorityLabel,
  getStatusLabel,
} from '../../lib/utils';
import { buildDefectPayload } from '../../lib/testRunHelpers';
import { exportTestRunToHtml, exportTestRunToXlsx } from '../../lib/reportExport';
import { CardsSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';
import { ResultAttachmentsPanel } from './ResultAttachmentsPanel';

type StatusFilter = 'ALL' | 'NOT_STARTED' | 'FAILED' | 'BLOCKED' | 'PASSED' | 'SKIPPED';

export const TestRunView: React.FC = () => {
  const { currentProject, setActiveTab, activeTestRunId, setActiveTestRunId, user } = useAppStore();
  const queryClient = useQueryClient();
  const toast = useToast();

  const isAdmin =
    user?.role === 'ADMIN' ||
    ((currentProject as any)?.members || []).some(
      (m: any) => m.userId === user?.id && m.role === 'ADMIN',
    );

  const [activeRunId, setActiveRunIdState] = useState<string | null>(activeTestRunId);
  const setActiveRunId = (id: string | null) => {
    setActiveRunIdState(id);
    setActiveTestRunId(id);
  };
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [actualResultNote, setActualResultNote] = useState('');
  const [errorLogs, setErrorLogs] = useState('');
  const [stepResults, setStepResults] = useState<Record<string, string>>({});
  const [failureReason, setFailureReason] = useState('');
  const [defectUrl, setDefectUrl] = useState('');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [configFilter, setConfigFilter] = useState<string>('ALL');

  useEffect(() => {
    setActiveRunIdState(activeTestRunId);
  }, [activeTestRunId]);

  const [isCreatingRun, setIsCreatingRun] = useState(false);
  const [newRunTitle, setNewRunTitle] = useState('');
  const [newRunEnv, setNewRunEnv] = useState('staging');
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [runError, setRunError] = useState<string | null>(null);

  const { data: integrations = [] } = useQuery<any[]>({
    queryKey: ['integrations', currentProject?.id],
    queryFn: async () =>
      (await api.get(`/projects/${currentProject!.id}/integrations`)).data,
    enabled: Boolean(currentProject?.id),
  });
  const issueTrackers = integrations.filter(
    (i: any) => i.isActive && (i.type === 'JIRA' || i.type === 'YOUTRACK'),
  );

  // Fetch all runs
  const { data: runs = [], isLoading: isLoadingRuns } = useQuery({
    queryKey: ['test-runs', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/test-runs`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  // Fetch active run details
  const { data: runDetails } = useQuery({
    queryKey: ['test-run', currentProject?.id, activeRunId],
    queryFn: async () => {
      if (!currentProject?.id || !activeRunId) return null;
      const res = await api.get(
        `/projects/${currentProject.id}/test-runs/${activeRunId}`,
      );
      return res.data;
    },
    enabled: !!currentProject?.id && !!activeRunId,
  });

  // Fetch available test cases for creating a run
  const { data: allTestCases = [] } = useQuery({
    queryKey: ['test-cases-for-run', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(
        `/projects/${currentProject.id}/test-cases?limit=100`,
      );
      return res.data.items || [];
    },
    enabled: isCreatingRun && !!currentProject?.id,
  });

  // Fetch test plans for run creation
  const { data: allPlans = [] } = useQuery({
    queryKey: ['test-plans-for-run', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/test-plans`);
      return res.data || [];
    },
    enabled: isCreatingRun && !!currentProject?.id,
  });

  // Auto select all cases when loaded
  useEffect(() => {
    if (allTestCases.length > 0 && selectedCaseIds.length === 0) {
      setSelectedCaseIds(allTestCases.map((c: any) => c.id));
    }
  }, [allTestCases]);

  // Reset filters when switching runs
  useEffect(() => {
    setStatusFilter('ALL');
    setConfigFilter('ALL');
    setSelectedResultId(null);
  }, [activeRunId]);

  const getResultConfigName = (res: any): string | null =>
    res?.configuration?.name || res?.testPoint?.configuration?.name || null;

  // Distinct configurations in current run
  const runConfigurations = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of runDetails?.testResults || []) {
      const cfg = r.configuration || r.testPoint?.configuration;
      if (cfg?.id && cfg?.name) {
        map.set(cfg.id, cfg.name);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [runDetails?.testResults]);

  // Filtered results list
  const filteredResults = useMemo(() => {
    const all = runDetails?.testResults || [];
    return all.filter((r: any) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (configFilter !== 'ALL') {
        const cfgId = r.configurationId || r.configuration?.id || r.testPoint?.configuration?.id;
        if (cfgId !== configFilter) return false;
      }
      return true;
    });
  }, [runDetails?.testResults, statusFilter, configFilter]);

  const selectedResult =
    filteredResults.find((r: any) => r.id === selectedResultId) ||
    runDetails?.testResults?.find((r: any) => r.id === selectedResultId) ||
    filteredResults[0] ||
    runDetails?.testResults?.[0];

  useEffect(() => {
    if (selectedResult) {
      setActualResultNote(selectedResult.actualResult || '');
      setErrorLogs(selectedResult.errorLogs || '');
      setStepResults(
        selectedResult.stepResults && typeof selectedResult.stepResults === 'object'
          ? selectedResult.stepResults
          : {},
      );
      setFailureReason(selectedResult.failureReason || '');
      setDefectUrl(selectedResult.defectUrl || '');
    }
  }, [selectedResult?.id]);

  // Create Run Mutation
  const createRunMutation = useMutation({
    mutationFn: async (dto: any) => {
      if (!currentProject?.id) throw new Error('Проект не выбран.');
      const res = await api.post(`/projects/${currentProject.id}/test-runs`, dto);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['test-runs', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Тестовый запуск начат', `«${data.title}» готов к выполнению`);
      setIsCreatingRun(false);
      setRunError(null);
      setNewRunTitle('');
      setActiveRunId(data.id);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message;
      const errorMsg = Array.isArray(msg)
        ? msg.join(', ')
        : msg || 'Не удалось создать запуск.';
      setRunError(errorMsg);
      toast.error('Ошибка создания запуска', errorMsg);
    },
  });

  // Rerun Failed / Blocked Mutation
  const rerunMutation = useMutation({
    mutationFn: async (statuses: string[]) => {
      if (!currentProject?.id || !activeRunId) return null;
      const res = await api.post(
        `/projects/${currentProject.id}/test-runs/${activeRunId}/rerun`,
        { statuses },
      );
      return res.data;
    },
    onSuccess: (data) => {
      if (!data) return;
      queryClient.invalidateQueries({ queryKey: ['test-runs', currentProject?.id] });
      toast.success(
        'Перезапуск создан',
        `«${data.title}» (${data.stats?.total ?? data.testResults?.length ?? 0} кейсов)`,
      );
      setActiveRunId(data.id);
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || 'Не удалось создать перезапуск';
      toast.error('Ошибка перезапуска', Array.isArray(msg) ? msg.join(', ') : msg);
    },
  });

  // Update Result Status Mutation
  const updateResultMutation = useMutation({
    mutationFn: async ({
      resultId,
      status,
      actualResult,
      errorLogs: logs,
      stepResults: sr,
      failureReason: fr,
      defectUrl: du,
    }: {
      resultId: string;
      status: string;
      actualResult?: string;
      errorLogs?: string;
      stepResults?: Record<string, string>;
      failureReason?: string;
      defectUrl?: string;
    }) => {
      if (!currentProject?.id || !activeRunId) return;
      await api.patch(
        `/projects/${currentProject.id}/test-runs/${activeRunId}/results/${resultId}`,
        {
          status,
          actualResult,
          errorLogs: logs,
          stepResults: sr,
          failureReason: fr || undefined,
          defectUrl: du || undefined,
        },
      );
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ['test-run', currentProject?.id, activeRunId],
      });
      queryClient.invalidateQueries({ queryKey: ['test-runs', currentProject?.id] });
      const statusNames: Record<string, string> = {
        PASSED: 'Пройден успешно',
        FAILED: 'Провален (Дефект)',
        SKIPPED: 'Пропущен',
        BLOCKED: 'Заблокирован',
      };
      toast.info('Статус сохранён', statusNames[vars.status] || vars.status);

      if (autoAdvance && runDetails?.testResults) {
        const list = filteredResults.length > 0 ? filteredResults : runDetails.testResults;
        const currentIdx = list.findIndex((r: any) => r.id === vars.resultId);
        const nextAfter = list
          .slice(currentIdx + 1)
          .find((r: any) => r.status === 'NOT_STARTED');
        const nextAny =
          nextAfter ||
          list.find((r: any) => r.id !== vars.resultId && r.status === 'NOT_STARTED');
        if (nextAny) {
          setSelectedResultId(nextAny.id);
        }
      }
    },
    onError: () => {
      toast.error('Ошибка сохранения статуса');
    },
  });

  const deleteRunMutation = useMutation({
    mutationFn: async (runId: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/test-runs/${runId}`);
    },
    onSuccess: (_, runId) => {
      queryClient.invalidateQueries({ queryKey: ['test-runs', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (activeRunId === runId) setActiveRunId(null);
      toast.success('Тест-ран удалён');
    },
    onError: (err: any) => {
      toast.error('Ошибка удаления', err.response?.data?.message || err.message);
    },
  });

  const handleCreateBug = async (trackerId: string) => {
    if (!currentProject?.id || !selectedResult) return;
    const payload = buildDefectPayload({
      runTitle: runDetails?.title,
      runId: activeRunId,
      environment: runDetails?.environment,
      configurationName: getResultConfigName(selectedResult),
      testCase: selectedResult.testCase,
      stepResults,
      actualResult: actualResultNote,
      errorLogs,
      failureReason,
      attachments: selectedResult.attachments || [],
    });

    try {
      const res = await api.post(
        `/projects/${currentProject.id}/integrations/${trackerId}/create-issue`,
        {
          summary: payload.summary,
          description: payload.description,
          testResultId: selectedResult.id,
        },
      );
      if (res.data?.issueUrl) {
        setDefectUrl(res.data.issueUrl);
        queryClient.invalidateQueries({
          queryKey: ['test-run', currentProject.id, activeRunId],
        });
        toast.success(
          res.data.mode === 'api'
            ? `Баг создан: ${res.data.issueKey}`
            : 'Открыта форма создания бага',
        );
        window.open(res.data.issueUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Не удалось создать баг');
    }
  };

  const handleOpenCreateModal = () => {
    setIsCreatingRun(true);
    setRunError(null);
    setNewRunTitle(`Запуск тестирования #${runs.length + 1}`);
    setSelectedCaseIds(allTestCases.map((c: any) => c.id));
    setSelectedPlanId('');
  };

  const handleStartRun = () => {
    setRunError(null);

    if (!newRunTitle.trim()) {
      setRunError('Пожалуйста, введите название тестового запуска.');
      return;
    }

    if (allTestCases.length === 0 && !selectedPlanId) {
      setRunError(
        'В проекте отсутствуют тест-кейсы. Сначала создайте хотя бы один тест-кейс.',
      );
      return;
    }

    if (selectedCaseIds.length === 0 && !selectedPlanId) {
      setRunError('Выберите хотя бы один тест-кейс для включения в этот запуск.');
      return;
    }

    createRunMutation.mutate({
      title: newRunTitle.trim(),
      environment: newRunEnv,
      testPlanId: selectedPlanId || undefined,
      testCaseIds:
        !selectedPlanId && selectedCaseIds.length > 0 ? selectedCaseIds : undefined,
    });
  };

  const toggleSelectCase = (id: string) => {
    setSelectedCaseIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleSetStatus = (status: 'PASSED' | 'FAILED' | 'BLOCKED' | 'SKIPPED') => {
    if (!selectedResult) return;
    updateResultMutation.mutate({
      resultId: selectedResult.id,
      status,
      actualResult: actualResultNote,
      errorLogs,
      stepResults,
      failureReason,
      defectUrl,
    });
  };

  const navigateResult = (delta: number) => {
    if (filteredResults.length === 0) return;
    const currentIdx = filteredResults.findIndex(
      (r: any) => r.id === selectedResult?.id,
    );
    const nextIdx =
      currentIdx === -1
        ? 0
        : Math.max(0, Math.min(filteredResults.length - 1, currentIdx + delta));
    const target = filteredResults[nextIdx];
    if (target) setSelectedResultId(target.id);
  };

  // Hotkeys: P / F / B / S for status, ArrowUp / ArrowDown / J / K for navigation
  useEffect(() => {
    if (!activeRunId || !selectedResult) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        navigateResult(1);
        return;
      }
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigateResult(-1);
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'p') {
        e.preventDefault();
        handleSetStatus('PASSED');
      } else if (key === 'f') {
        e.preventDefault();
        handleSetStatus('FAILED');
      } else if (key === 'b') {
        e.preventDefault();
        handleSetStatus('BLOCKED');
      } else if (key === 's') {
        e.preventDefault();
        handleSetStatus('SKIPPED');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // If viewing active run execution screen
  if (activeRunId && runDetails) {
    const stats = runDetails.stats || {
      total: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
      skipped: 0,
      notStarted: 0,
    };
    const passedPct = stats.total > 0 ? (stats.passed / stats.total) * 100 : 0;
    const failedPct = stats.total > 0 ? (stats.failed / stats.total) * 100 : 0;
    const blockedPct = stats.total > 0 ? (stats.blocked / stats.total) * 100 : 0;
    const skippedPct = stats.total > 0 ? (stats.skipped / stats.total) * 100 : 0;
    const failedOrBlockedCount = (stats.failed || 0) + (stats.blocked || 0);
    const selectedConfigName = getResultConfigName(selectedResult);

    return (
      <div className="space-y-3.5">
        {/* Header & Linear Progress Bar */}
        <div className="bg-white dark:bg-[#0c101c] p-4 rounded-xl border border-slate-200/90 dark:border-slate-800/80 shadow-xs space-y-3 transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-3 mb-0.5">
                <button
                  onClick={() => setActiveRunId(null)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Все запуски
                </button>
                {runDetails.parentRun && (
                  <button
                    type="button"
                    onClick={() => setActiveRunId(runDetails.parentRun.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    title="Перейти к исходному прогону"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>Перезапуск от «{runDetails.parentRun.title}»</span>
                  </button>
                )}
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                <span>{runDetails.title}</span>
                <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 leading-tight">
                  {runDetails.environment || 'Production'}
                </span>
                {runConfigurations.length > 1 && (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800 leading-tight">
                    <Monitor className="w-2.5 h-2.5" />
                    {runConfigurations.length} конфиг.
                  </span>
                )}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{stats.passed} Усп.</span>
              </div>
              <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                <XCircle className="w-3.5 h-3.5" />
                <span>{stats.failed} Пров.</span>
              </div>
              <div className="flex items-center gap-1 text-orange-600 dark:text-orange-400 font-semibold">
                <span>{stats.blocked} Забл.</span>
              </div>
              <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>{stats.notStarted ?? 0} В ож.</span>
              </div>
              <div className="text-slate-800 dark:text-slate-200 font-mono font-bold px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                Успешность: {stats.passRate}
              </div>

              {failedOrBlockedCount > 0 && (
                <button
                  type="button"
                  disabled={rerunMutation.isPending}
                  onClick={() => rerunMutation.mutate(['FAILED', 'BLOCKED'])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30 transition-colors disabled:opacity-50"
                  title="Создать новый прогон только для проваленных и заблокированных кейсов"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {rerunMutation.isPending
                      ? 'Создание...'
                      : `Перезапустить упавшие (${failedOrBlockedCount})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    await exportTestRunToXlsx(runDetails, currentProject?.name);
                    toast.success('Отчёт выгружен', 'Формат Excel (.xlsx)');
                  } catch {
                    toast.error('Не удалось выгрузить XLSX-отчёт');
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                title="Скачать отчёт по прогону в Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                <span>XLSX</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  exportTestRunToHtml(runDetails, currentProject?.name);
                  toast.success('Отчёт выгружен', 'Формат HTML');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                title="Скачать отчёт по прогону в HTML"
              >
                <Download className="w-3.5 h-3.5 text-indigo-500" />
                <span>HTML</span>
              </button>

              {isAdmin && (
                <button
                  onClick={() => {
                    if (confirm(`Удалить тест-ран «${runDetails.title}»?`)) {
                      deleteRunMutation.mutate(runDetails.id);
                    }
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30"
                  title="Удалить тест-ран (только администратор)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Dynamic Visual Progress Bar */}
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
            <div
              className="bg-emerald-500 transition-all duration-300"
              style={{ width: `${passedPct}%` }}
              title={`Пройдено: ${stats.passed}`}
            />
            <div
              className="bg-rose-500 transition-all duration-300"
              style={{ width: `${failedPct}%` }}
              title={`Провалено: ${stats.failed}`}
            />
            <div
              className="bg-orange-500 transition-all duration-300"
              style={{ width: `${blockedPct}%` }}
              title={`Заблокировано: ${stats.blocked}`}
            />
            <div
              className="bg-amber-500 transition-all duration-300"
              style={{ width: `${skippedPct}%` }}
              title={`Пропущено: ${stats.skipped}`}
            />
          </div>
        </div>

        {/* Two-Column Execution Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Left Column: Test Cases List + Filters */}
          <div className="lg:col-span-5 bg-white dark:bg-[#0c101c] rounded-xl border border-slate-200/90 dark:border-slate-800/80 p-2.5 space-y-2 max-h-[78vh] flex flex-col shadow-xs">
            <div className="space-y-1.5 px-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Тест-кейсы ({filteredResults.length} / {runDetails.testResults?.length || 0})
                </div>

                {runConfigurations.length > 1 && (
                  <select
                    value={configFilter}
                    onChange={(e) => setConfigFilter(e.target.value)}
                    className="px-2 py-0.5 text-[11px] rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500 max-w-[160px]"
                  >
                    <option value="ALL">Все конфигурации</option>
                    {runConfigurations.map((cfg) => (
                      <option key={cfg.id} value={cfg.id}>
                        {cfg.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Status quick filters */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: 'ALL', label: 'Все', count: stats.total },
                    { key: 'NOT_STARTED', label: 'В ож.', count: stats.notStarted ?? 0 },
                    { key: 'FAILED', label: 'Пров.', count: stats.failed },
                    { key: 'BLOCKED', label: 'Забл.', count: stats.blocked },
                    { key: 'PASSED', label: 'Усп.', count: stats.passed },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setStatusFilter(chip.key)}
                    className={cn(
                      'inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors leading-tight',
                      statusFilter === chip.key
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800',
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="opacity-75 font-mono">{chip.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 overflow-y-auto pr-0.5 flex-1">
              {filteredResults.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Нет кейсов по выбранному фильтру
                </div>
              ) : (
                filteredResults.map((res: any, idx: number) => {
                  const isSelected = selectedResult?.id === res.id;
                  const cfgName = getResultConfigName(res);
                  const attCount = res.attachments?.length || 0;

                  return (
                    <button
                      key={res.id}
                      onClick={() => setSelectedResultId(res.id)}
                      className={cn(
                        'w-full text-left p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 group',
                        isSelected
                          ? 'bg-indigo-50/80 border-indigo-300 dark:bg-indigo-950/30 dark:border-indigo-700/60 shadow-2xs'
                          : 'bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40',
                      )}
                    >
                      <div className="flex items-start gap-2 overflow-hidden min-w-0">
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 mt-0.5">
                          {res.testCase?.numericId
                            ? `#${res.testCase.numericId}`
                            : `#${idx + 1}`}
                        </span>
                        <div className="overflow-hidden min-w-0">
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                            {res.testCase?.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                            <span>Шагов: {res.testCase?.steps?.length || 0}</span>
                            {cfgName && (
                              <span className="inline-flex items-center gap-0.5 whitespace-nowrap px-1.5 py-0 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 leading-tight">
                                <Monitor className="w-2.5 h-2.5" />
                                {cfgName}
                              </span>
                            )}
                            {attCount > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400"
                                title={`Вложений: ${attCount}`}
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                {attCount}
                              </span>
                            )}
                            {res.defectUrl && (
                              <span
                                className="inline-flex items-center text-rose-500"
                                title="Привязан дефект"
                              >
                                <Bug className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold border uppercase tracking-wider shrink-0 leading-tight',
                          getStatusColor(res.status),
                        )}
                      >
                        {getStatusLabel(res.status)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Execution View & Step Checklist */}
          {selectedResult ? (
            <div className="lg:col-span-7 bg-white dark:bg-[#0c101c] rounded-xl border border-slate-200/90 dark:border-slate-800/80 p-5 space-y-4 shadow-xs">
              {/* Active Test Case Header */}
              <div className="space-y-1.5 border-b border-slate-200/80 dark:border-slate-800/80 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedResult.testCase?.numericId && (
                    <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 leading-tight">
                      #{selectedResult.testCase.numericId}
                    </span>
                  )}
                  <span
                    className={cn(
                      'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold border uppercase tracking-wider leading-tight',
                      getPriorityColor(selectedResult.testCase?.priority),
                    )}
                  >
                    {getPriorityLabel(selectedResult.testCase?.priority)}
                  </span>
                  {selectedConfigName && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/30 leading-tight">
                      <Monitor className="w-2.5 h-2.5" />
                      {selectedConfigName}
                    </span>
                  )}
                  {selectedResult.testPoint?.testPlanSuite?.name && (
                    <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-50 text-slate-600 border border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700 leading-tight">
                      {selectedResult.testPoint.testPlanSuite.name}
                    </span>
                  )}
                  {selectedResult.testCase?.isAutomated && (
                    <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-400 dark:border-cyan-500/30 leading-tight">
                      Автотест
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedResult.testCase?.title}
                </h3>
                {selectedResult.testCase?.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedResult.testCase?.description}
                  </p>
                )}
              </div>

              {/* Preconditions */}
              {selectedResult.testCase?.preConditions && (
                <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                    Предусловия:
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                    {selectedResult.testCase?.preConditions}
                  </span>
                </div>
              )}

              {/* Ordered Step Checklist */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <ListChecks className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Шаги выполнения</span>
                </div>

                <div className="space-y-1.5">
                  {selectedResult.testCase?.steps?.map((step: any, idx: number) => {
                    const isSharedStep =
                      !!step.sharedTestCaseId || !!step.sharedTestCase;
                    const subSteps = step.sharedTestCase?.steps || [];
                    const stepStatus = stepResults[step.id || String(idx)];

                    return (
                      <div
                        key={step.id || idx}
                        className={cn(
                          'p-2.5 rounded-xl border space-y-1.5 transition-all',
                          stepStatus === 'FAILED'
                            ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                            : stepStatus === 'PASSED'
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200/80 dark:border-emerald-800/40'
                              : isSharedStep
                                ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/50'
                                : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800',
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={cn(
                              'w-4 h-4 rounded-full font-bold flex items-center justify-center text-[9px] shrink-0 mt-0.5',
                              isSharedStep
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400',
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="flex-1">
                            {isSharedStep && (
                              <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>Модуль общих шагов</span>
                                {step.sharedTestCase?.title && (
                                  <span className="text-slate-500 font-normal">
                                    ({step.sharedTestCase.title})
                                  </span>
                                )}
                              </div>
                            )}
                            <div className="text-xs text-slate-800 dark:text-slate-200 font-medium whitespace-pre-wrap">
                              <span className="text-slate-400 mr-1.5">Действие:</span>
                              {step.action}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-pre-wrap">
                              <span className="text-emerald-600 dark:text-emerald-400 mr-1 font-medium">
                                Ожидаемый результат:
                              </span>
                              {step.expectedResult}
                            </div>
                          </div>
                          {/* Per-step status buttons (light + dark theme friendly) */}
                          <div className="flex items-center gap-1 shrink-0">
                            {[
                              { st: 'PASSED', label: '✓', title: 'Шаг пройден', cls: 'bg-emerald-600 text-white' },
                              { st: 'FAILED', label: '✕', title: 'Шаг провален', cls: 'bg-rose-600 text-white' },
                              { st: 'BLOCKED', label: '⊘', title: 'Шаг заблокирован', cls: 'bg-amber-600 text-white' },
                              { st: 'SKIPPED', label: '⏭', title: 'Шаг пропущен', cls: 'bg-slate-600 text-white' },
                            ].map((btn) => {
                              const active = stepStatus === btn.st;
                              return (
                                <button
                                  key={btn.st}
                                  type="button"
                                  onClick={() =>
                                    setStepResults((prev) => ({
                                      ...prev,
                                      [step.id || String(idx)]:
                                        prev[step.id || String(idx)] === btn.st ? '' : btn.st,
                                    }))
                                  }
                                  className={cn(
                                    'w-6 h-6 rounded text-[11px] font-bold border transition-colors',
                                    active
                                      ? `${btn.cls} border-transparent`
                                      : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-500',
                                  )}
                                  title={btn.title}
                                >
                                  {btn.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Nested sub-steps */}
                        {isSharedStep && subSteps.length > 0 && (
                          <div className="ml-6 p-2 rounded-lg bg-white dark:bg-slate-950/70 border border-indigo-100 dark:border-indigo-900/40 space-y-1 mt-1">
                            <div className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                              Вложенные шаги ({subSteps.length}):
                            </div>
                            {subSteps.map((sub: any, sIdx: number) => (
                              <div
                                key={sub.id || sIdx}
                                className="text-[11px] text-slate-700 dark:text-slate-300 flex items-start gap-1.5 py-0.5"
                              >
                                <span className="text-slate-400 font-mono text-[10px]">
                                  {sIdx + 1}.
                                </span>
                                <div>
                                  <span className="font-medium">{sub.action}</span>
                                  <span className="text-slate-400 mx-1">&rarr;</span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {sub.expectedResult}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Evidence Attachments Panel (Ctrl+V screenshots, logs, HAR) */}
              {currentProject?.id && (
                <ResultAttachmentsPanel
                  projectId={currentProject.id}
                  runId={runDetails.id}
                  resultId={selectedResult.id}
                  attachments={selectedResult.attachments || []}
                  onChanged={() =>
                    queryClient.invalidateQueries({
                      queryKey: ['test-run', currentProject.id, activeRunId],
                    })
                  }
                />
              )}

              {/* Actual Results & Failure Logs Form */}
              <div className="space-y-2 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Фактический результат / Заметки
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Введите наблюдения тестировщика или замечания..."
                    value={actualResultNote}
                    onChange={(e) => setActualResultNote(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500 resize-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Причина падения / блокировки
                    </label>
                    <select
                      value={failureReason}
                      onChange={(e) => setFailureReason(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">Не указана</option>
                      <option value="PRODUCT_BUG">Баг продукта</option>
                      <option value="ENVIRONMENT">Проблема окружения</option>
                      <option value="FLAKY">Нестабильный тест (Flaky)</option>
                      <option value="OUTDATED">Устаревший тест-кейс</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Ссылка на дефект (Jira / YouTrack)
                      </label>
                      {issueTrackers.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          {issueTrackers.map((tracker: any) => (
                            <button
                              key={tracker.id}
                              type="button"
                              onClick={() => handleCreateBug(tracker.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                              title="Создать дефект с предзаполненным упавшим шагом и логами"
                            >
                              <Bug className="w-3 h-3" />
                              <span>Создать баг ({tracker.name})</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="url"
                      placeholder="https://jira.company.ru/browse/BUG-123"
                      value={defectUrl}
                      onChange={(e) => setDefectUrl(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Логи ошибок / Описание дефекта (в случае провала)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Стек-трейс, ответ API, детали ошибки..."
                    value={errorLogs}
                    onChange={(e) => setErrorLogs(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500 font-mono resize-none transition-colors"
                  />
                </div>
              </div>

              {/* Status Action Buttons + Auto-advance & Hotkey Legend */}
              <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleSetStatus('PASSED')}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Успешно</span>
                      <kbd className="ml-0.5 px-1 py-0 text-[9px] rounded bg-emerald-700/70 font-mono">
                        P
                      </kbd>
                    </button>

                    <button
                      onClick={() => handleSetStatus('FAILED')}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold shadow-2xs transition-all"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Провален</span>
                      <kbd className="ml-0.5 px-1 py-0 text-[9px] rounded bg-rose-700/70 font-mono">
                        F
                      </kbd>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleSetStatus('BLOCKED')}
                      className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors"
                    >
                      <span>Заблокирован</span>
                      <kbd className="px-1 py-0 text-[9px] rounded bg-slate-200 dark:bg-slate-700 font-mono">
                        B
                      </kbd>
                    </button>

                    <button
                      onClick={() => handleSetStatus('SKIPPED')}
                      className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>Пропустить</span>
                      <kbd className="px-1 py-0 text-[9px] rounded bg-slate-200 dark:bg-slate-700 font-mono">
                        S
                      </kbd>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-500 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={autoAdvance}
                      onChange={(e) => setAutoAdvance(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Автопереход к следующему непройденному кейсу</span>
                  </label>
                  <div className="inline-flex items-center gap-1.5">
                    <Keyboard className="w-3 h-3" />
                    <span>↑/↓ — навигация • P/F/B/S — статус • Ctrl+V — скриншот</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-7 bg-white dark:bg-[#0c101c] rounded-xl border border-slate-200/90 dark:border-slate-800/80 p-10 text-center text-slate-400 text-xs">
              Выберите тест-кейс из списка слева для выполнения
            </div>
          )}
        </div>
      </div>
    );
  }

  // Runs List View (Default)
  return (
    <div className="space-y-3.5">
      {/* Action Header */}
      <div className="flex items-center justify-between bg-white dark:bg-[#0c101c] p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800/80 shadow-xs transition-colors">
        <div>
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Тестовые запуски (Тест-раны)
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Проведение ручного тестирования и мониторинг автоматических прогонов CI/CD.
          </p>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-xs transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          Начать новый запуск
        </button>
      </div>

      {/* Modal: Create Test Run */}
      {isCreatingRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0c101c] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3.5 shadow-2xl">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Начать новый запуск
            </h3>

            {runError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{runError}</span>
              </div>
            )}

            {allTestCases.length === 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>В проекте пока нет тест-кейсов</span>
                </div>
                <p>
                  Для проведения тестового цикла необходимо создать хотя бы один тест-кейс.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingRun(false);
                    setActiveTab('test-cases');
                  }}
                  className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 rounded text-xs font-medium transition-colors"
                >
                  Перейти к созданию тест-кейсов &rarr;
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Название запуска <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="например, Регрессия Спринта 24"
                  value={newRunTitle}
                  onChange={(e) => setNewRunTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Среда окружения
                  </label>
                  <select
                    value={newRunEnv}
                    onChange={(e) => setNewRunEnv(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="staging">Staging (Стейджинг)</option>
                    <option value="production">Production (Прод)</option>
                    <option value="qa-env-1">QA Env 1 (Тест)</option>
                    <option value="dev">Development (Dev)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Тест-план (опционально)
                  </label>
                  <select
                    value={selectedPlanId}
                    onChange={(e) => setSelectedPlanId(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">Все кейсы проекта</option>
                    {allPlans.map((p: any) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Case picker checklist */}
              {!selectedPlanId && allTestCases.length > 0 && (
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-medium">
                      Включённые кейсы ({selectedCaseIds.length} из {allTestCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCaseIds.length === allTestCases.length) {
                          setSelectedCaseIds([]);
                        } else {
                          setSelectedCaseIds(allTestCases.map((c: any) => c.id));
                        }
                      }}
                      className="text-indigo-600 dark:text-indigo-400 hover:underline text-xs"
                    >
                      {selectedCaseIds.length === allTestCases.length
                        ? 'Снять выбор'
                        : 'Выбрать все'}
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 p-2 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                    {allTestCases.map((tc: any) => {
                      const isChecked = selectedCaseIds.includes(tc.id);
                      return (
                        <div
                          key={tc.id}
                          onClick={() => toggleSelectCase(tc.id)}
                          className={`flex items-center gap-2 p-1 rounded-lg text-xs cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{tc.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsCreatingRun(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleStartRun}
                disabled={
                  createRunMutation.isPending ||
                  (allTestCases.length === 0 && !selectedPlanId)
                }
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-2xs"
              >
                {createRunMutation.isPending ? 'Запуск...' : 'Запустить'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Test Runs Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {isLoadingRuns ? (
          <div className="col-span-1 md:col-span-2 lg:col-span-3">
            <CardsSkeleton count={6} />
          </div>
        ) : runs.length === 0 ? (
          <div className="col-span-3 p-10 text-center text-slate-400 bg-white dark:bg-[#0c101c] rounded-xl border border-slate-200/90 dark:border-slate-800/80 text-xs">
            Запусков пока нет. Нажмите «Начать новый запуск» или загрузите результаты автотестов через вебхук.
          </div>
        ) : (
          runs.map((run: any) => {
            const stats = run.stats || {
              total: 0,
              passed: 0,
              failed: 0,
              blocked: 0,
              skipped: 0,
              notStarted: 0,
            };
            const passPct = stats.total > 0 ? (stats.passed / stats.total) * 100 : 0;

            return (
              <div
                key={run.id}
                onClick={() => setActiveRunId(run.id)}
                className="bg-white dark:bg-[#0c101c] rounded-xl border border-slate-200/90 dark:border-slate-800/80 p-4 hover:border-indigo-300 dark:hover:border-slate-700 transition-all cursor-pointer group shadow-xs flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 leading-tight">
                        {run.environment || 'Default'}
                      </span>
                      {run.parentRun && (
                        <span
                          className="inline-flex items-center gap-0.5 whitespace-nowrap px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30 leading-tight"
                          title={`Перезапуск от «${run.parentRun.title}»`}
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          Перезапуск
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(run.createdAt).toLocaleDateString()}
                      </span>
                      {isAdmin && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Удалить тест-ран «${run.title}»?`)) {
                              deleteRunMutation.mutate(run.id);
                            }
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Удалить тест-ран (только администратор)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                    {run.title}
                  </h3>
                </div>

                {/* Linear Progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Успешность</span>
                    <span className="text-slate-800 dark:text-slate-200 font-bold font-mono">
                      {stats.passRate}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                    <div className="bg-emerald-500" style={{ width: `${passPct}%` }} />
                    <div
                      className="bg-rose-500"
                      style={{
                        width: `${stats.total > 0 ? (stats.failed / stats.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Stats Breakdown */}
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center gap-2.5">
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {stats.passed} Усп.
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                      {stats.failed} Пров.
                    </span>
                    {stats.blocked > 0 && (
                      <span className="text-orange-600 dark:text-orange-400 font-medium">
                        {stats.blocked} Забл.
                      </span>
                    )}
                    <span>{stats.notStarted ?? 0} В ож.</span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
