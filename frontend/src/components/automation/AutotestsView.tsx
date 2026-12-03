import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Link2,
  Unlink,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  Webhook,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { useToast } from '../ui/Toast';
import { AutomationWebhookGuide } from './AutomationWebhookGuide';

interface AutoTestItem {
  id: string;
  externalId: string;
  name: string;
  lastStatus?: string | null;
  lastDuration?: number | null;
  lastRunAt?: string | null;
  totalRuns: number;
  failedRuns: number;
  flakyCount: number;
  isFlaky: boolean;
  flakyRate: number;
  failRate: number;
  testCase?: {
    id: string;
    numericId?: number | null;
    title: string;
    priority: string;
  } | null;
}

export const AutotestsView: React.FC = () => {
  const { currentProject, openEditor, setActiveTab } = useAppStore();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'registry' | 'guide'>('registry');
  const [search, setSearch] = useState('');
  const [onlyFlaky, setOnlyFlaky] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState('');

  const { data: autoTests = [], isLoading } = useQuery<AutoTestItem[]>({
    queryKey: ['autotests', currentProject?.id],
    queryFn: async () => (await api.get(`/projects/${currentProject!.id}/automation/tests`)).data,
    enabled: Boolean(currentProject?.id),
  });

  const { data: testCases = [] } = useQuery<any[]>({
    queryKey: ['test-cases-for-link', currentProject?.id],
    queryFn: async () => {
      const res = await api.get(`/projects/${currentProject!.id}/test-cases`);
      return Array.isArray(res.data) ? res.data : res.data?.items || [];
    },
    enabled: Boolean(currentProject?.id && linkingId),
  });

  if (!currentProject) return null;

  const filtered = autoTests.filter((at) => {
    if (onlyFlaky && !at.isFlaky) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        at.name.toLowerCase().includes(q) ||
        at.externalId.toLowerCase().includes(q) ||
        (at.testCase?.title || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleLink = async (autoTestId: string, testCaseId: string | null) => {
    try {
      await api.patch(`/projects/${currentProject.id}/automation/tests/${autoTestId}/link`, {
        testCaseId,
      });
      toast.success(testCaseId ? 'Автотест привязан к тест-кейсу' : 'Связь удалена');
      setLinkingId(null);
      setSelectedCaseId('');
      queryClient.invalidateQueries({ queryKey: ['autotests', currentProject.id] });
    } catch {
      toast.error('Не удалось обновить связь');
    }
  };

  const handleDelete = async (autoTestId: string) => {
    try {
      await api.delete(`/projects/${currentProject.id}/automation/tests/${autoTestId}`);
      toast.success('Автотест удалён из реестра');
      queryClient.invalidateQueries({ queryKey: ['autotests', currentProject.id] });
    } catch {
      toast.error('Ошибка удаления');
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100">
      <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Bot className="w-5 h-5 text-indigo-400" />
          <div>
            <h1 className="text-lg font-semibold">Автотесты и CI/CD</h1>
            <p className="text-xs text-slate-400">
              Реестр автотестов, flaky-аналитика, привязка к ручным кейсам и webhook-интеграция
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-slate-900 p-1 rounded-lg border border-slate-800">
          <button
            onClick={() => setSubTab('registry')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              subTab === 'registry'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Реестр автотестов ({autoTests.length})
          </button>
          <button
            onClick={() => setSubTab('guide')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              subTab === 'guide'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Webhook className="w-3.5 h-3.5" />
            CI/CD Webhook
          </button>
        </div>
      </div>

      {subTab === 'guide' ? (
        <div className="flex-1 overflow-y-auto">
          <AutomationWebhookGuide />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по названию, externalId или кейсу..."
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg">
              <input
                type="checkbox"
                checked={onlyFlaky}
                onChange={(e) => setOnlyFlaky(e.target.checked)}
                className="rounded border-slate-700 bg-slate-800 text-indigo-500"
              />
              Только Flaky
            </label>
          </div>

          {isLoading ? (
            <div className="text-sm text-slate-400 py-8 text-center">Загрузка реестра...</div>
          ) : filtered.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
              Автотесты пока не зарегистрированы. Отправьте результаты через CI/CD Webhook (JUnit XML или JSON).
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900/80 border-b border-slate-800 text-xs text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Автотест / External ID</th>
                    <th className="px-4 py-3">Статус</th>
                    <th className="px-4 py-3">Запуски / Flaky</th>
                    <th className="px-4 py-3">Связь с тест-кейсом</th>
                    <th className="px-4 py-3 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filtered.map((at) => (
                    <tr key={at.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-200">{at.name}</div>
                        <div className="text-xs text-slate-500 font-mono">{at.externalId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {at.lastStatus === 'PASSED' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          ) : at.lastStatus === 'FAILED' ? (
                            <XCircle className="w-4 h-4 text-rose-400" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                          )}
                          <span className="text-xs">{at.lastStatus || '—'}</span>
                        </div>
                        {at.lastDuration != null && (
                          <div className="text-[11px] text-slate-500">{at.lastDuration.toFixed(2)}s</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-slate-300">
                          Всего: {at.totalRuns} · Падений: {at.failedRuns} ({at.failRate}%)
                        </div>
                        {at.isFlaky && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            <AlertTriangle className="w-3 h-3" />
                            Flaky ({at.flakyRate}%)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {linkingId === at.id ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={selectedCaseId}
                              onChange={(e) => setSelectedCaseId(e.target.value)}
                              className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 max-w-[200px]"
                            >
                              <option value="">Выберите кейс...</option>
                              {testCases.map((tc: any) => (
                                <option key={tc.id} value={tc.id}>
                                  {tc.numericId ? `#${tc.numericId} ` : ''}{tc.title}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => selectedCaseId && handleLink(at.id, selectedCaseId)}
                              className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 rounded text-xs text-white"
                            >
                              OK
                            </button>
                            <button
                              onClick={() => setLinkingId(null)}
                              className="px-2 py-1 bg-slate-800 rounded text-xs text-slate-300"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : at.testCase ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setActiveTab('test-cases');
                                openEditor(at.testCase!.id);
                              }}
                              className="text-xs text-indigo-400 hover:underline text-left"
                            >
                              {at.testCase.numericId ? `#${at.testCase.numericId} ` : ''}
                              {at.testCase.title}
                            </button>
                            <button
                              onClick={() => handleLink(at.id, null)}
                              className="text-slate-500 hover:text-rose-400"
                              title="Отвязать"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setLinkingId(at.id)}
                            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-indigo-400"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            Привязать кейс
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDelete(at.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 rounded"
                          title="Удалить из реестра"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
