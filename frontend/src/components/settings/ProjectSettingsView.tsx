import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Settings,
  Users,
  Key,
  Webhook,
  Plus,
  Trash2,
  Copy,
  Check,
  UserPlus,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';

const ROLES = [
  { value: 'ADMIN', label: 'Администратор' },
  { value: 'LEAD_QA', label: 'Lead QA' },
  { value: 'QA_ENGINEER', label: 'QA Инженер' },
  { value: 'DEVELOPER', label: 'Разработчик' },
  { value: 'VIEWER', label: 'Наблюдатель' },
];

const WEBHOOK_EVENTS = [
  { value: 'TEST_RUN_COMPLETED', label: 'Завершение тест-рана' },
  { value: 'TEST_RUN_FAILED', label: 'Падение тестов в ране' },
  { value: 'TEST_CASE_CREATED', label: 'Создание тест-кейса' },
];

export const ProjectSettingsView: React.FC = () => {
  const { currentProject, setCurrentProject, user, setActiveTab } = useAppStore();
  const queryClient = useQueryClient();
  const toast = useToast();

  const isAdmin =
    user?.role === 'ADMIN' ||
    ((currentProject as any)?.members || []).some(
      (m: any) => m.userId === user?.id && m.role === 'ADMIN',
    );

  const [tab, setTab] = useState<'general' | 'members' | 'tokens' | 'webhooks'>('general');

  // General
  const [name, setName] = useState(currentProject?.name || '');
  const [description, setDescription] = useState(currentProject?.description || '');

  useEffect(() => {
    setName(currentProject?.name || '');
    setDescription(currentProject?.description || '');
  }, [currentProject?.id]);

  // Members
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('QA_ENGINEER');

  // Tokens
  const [tokenName, setTokenName] = useState('');
  const [newRawToken, setNewRawToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Webhooks
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>(['TEST_RUN_COMPLETED']);

  const { data: members = [] } = useQuery({
    queryKey: ['project-members', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/members`);
      return res.data;
    },
    enabled: !!currentProject?.id && tab === 'members',
  });

  const { data: tokens = [] } = useQuery({
    queryKey: ['project-tokens', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/tokens`);
      return res.data;
    },
    enabled: !!currentProject?.id && tab === 'tokens',
  });

  const { data: webhooks = [] } = useQuery({
    queryKey: ['project-webhooks', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/webhooks`);
      return res.data;
    },
    enabled: !!currentProject?.id && tab === 'webhooks',
  });

  const updateProjectMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      const res = await api.patch(`/projects/${currentProject.id}`, {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      if (updated) setCurrentProject({ ...currentProject!, ...updated });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Сохранено', 'Настройки проекта обновлены');
    },
    onError: (err: any) => {
      toast.error('Ошибка', err.response?.data?.message || err.message);
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      return api.post(`/projects/${currentProject.id}/members`, {
        email: memberEmail.trim(),
        role: memberRole,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', currentProject?.id] });
      setMemberEmail('');
      toast.success('Участник добавлен');
    },
    onError: (err: any) => {
      toast.error('Ошибка', err.response?.data?.message || err.message);
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/members/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', currentProject?.id] });
      toast.success('Участник удалён');
    },
  });

  const createTokenMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      const res = await api.post(`/projects/${currentProject.id}/tokens`, {
        name: tokenName.trim() || 'CI/CD Token',
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['project-tokens', currentProject?.id] });
      setTokenName('');
      setNewRawToken(data.rawToken);
      toast.success('Токен создан', 'Скопируйте его сейчас — повторно он не отобразится');
    },
  });

  const deleteTokenMutation = useMutation({
    mutationFn: async (tokenId: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/tokens/${tokenId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-tokens', currentProject?.id] });
      toast.success('Токен отозван');
    },
  });

  const createWebhookMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      return api.post(`/projects/${currentProject.id}/webhooks`, {
        name: whName.trim(),
        url: whUrl.trim(),
        events: whEvents,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-webhooks', currentProject?.id] });
      setWhName('');
      setWhUrl('');
      toast.success('Вебхук добавлен');
    },
  });

  const toggleWebhookMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      if (!currentProject?.id) return;
      return api.patch(`/projects/${currentProject.id}/webhooks/${id}`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-webhooks', currentProject?.id] });
    },
  });

  const deleteWebhookMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/webhooks/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-webhooks', currentProject?.id] });
      toast.success('Вебхук удалён');
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}`);
    },
    onSuccess: () => {
      setCurrentProject(null);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setActiveTab('test-cases');
      toast.success('Проект удалён');
    },
    onError: (err: any) => {
      toast.error('Ошибка удаления', err.response?.data?.message || err.message);
    },
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-[#0b0e14] overflow-hidden">
      {/* Header & Tabs */}
      <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111318]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Settings className="w-4 h-4 text-indigo-500" />
          Настройки проекта
        </h2>
        <div className="flex items-center gap-1 mt-3">
          {[
            { id: 'general' as const, label: 'Основные', icon: Settings },
            { id: 'members' as const, label: 'Команда и роли', icon: Users },
            { id: 'tokens' as const, label: 'API-токены', icon: Key },
            { id: 'webhooks' as const, label: 'Вебхуки', icon: Webhook },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors',
                  tab === t.id
                    ? 'border-indigo-500 text-indigo-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200',
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {tab === 'general' && (
          <div className="max-w-xl space-y-4 bg-white dark:bg-[#111318] p-5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Название проекта
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Ключ проекта
              </label>
              <input
                value={currentProject?.key || ''}
                disabled
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0b0e14]/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Описание
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <button
              onClick={() => updateProjectMutation.mutate()}
              disabled={updateProjectMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              Сохранить изменения
            </button>

            {isAdmin && (
              <div className="pt-5 mt-5 border-t border-rose-500/20">
                <div className="text-xs font-semibold text-rose-400 mb-1">
                  Опасная зона (только для администратора)
                </div>
                <p className="text-[11px] text-slate-400 mb-3">
                  Удаление проекта безвозвратно удалит все тест-кейсы, тест-планы, тест-раны и конфигурации.
                </p>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        `Вы уверены, что хотите безвозвратно удалить проект «${currentProject?.name}»?`,
                      )
                    ) {
                      deleteProjectMutation.mutate();
                    }
                  }}
                  disabled={deleteProjectMutation.isPending}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600/15 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-medium transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить проект
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'members' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] flex flex-wrap items-center gap-2">
              <input
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Email пользователя..."
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value)}
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-200"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => addMemberMutation.mutate()}
                disabled={!memberEmail.trim() || addMemberMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Добавить
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] divide-y divide-slate-800/60">
              {members.map((m: any) => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-slate-200">{m.user?.name}</div>
                    <div className="text-slate-500">{m.user?.email}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                      {ROLES.find((r) => r.value === m.role)?.label || m.role}
                    </span>
                    <button
                      onClick={() => removeMemberMutation.mutate(m.userId)}
                      className="p-1.5 text-slate-400 hover:text-rose-400"
                      title="Удалить из проекта"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'tokens' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] flex items-center gap-2">
              <input
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                placeholder="Название токена (например: GitLab CI)..."
                className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-white"
              />
              <button
                onClick={() => createTokenMutation.mutate()}
                disabled={createTokenMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Создать токен
              </button>
            </div>

            {newRawToken && (
              <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-300">
                    Новый API-токен (скопируйте сейчас, он больше не будет показан):
                  </div>
                  <div className="font-mono text-xs text-white mt-1 truncate">{newRawToken}</div>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(newRawToken);
                    setCopiedToken(true);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs shrink-0"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedToken ? 'Скопировано' : 'Копировать'}
                </button>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] divide-y divide-slate-800/60">
              {tokens.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Токенов пока нет</div>
              ) : (
                tokens.map((t: any) => (
                  <div key={t.id} className="px-4 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-200">{t.name}</div>
                      <div className="font-mono text-slate-500 text-[11px]">{t.prefix}</div>
                    </div>
                    <button
                      onClick={() => deleteTokenMutation.mutate(t.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-400"
                      title="Отозвать токен"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'webhooks' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Название (напр. Telegram QA Bot)"
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-white"
                />
                <input
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://hooks.example.com/..."
                  className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {WEBHOOK_EVENTS.map((ev) => {
                    const active = whEvents.includes(ev.value);
                    return (
                      <label key={ev.value} className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={(e) =>
                            setWhEvents(
                              e.target.checked
                                ? [...whEvents, ev.value]
                                : whEvents.filter((x) => x !== ev.value),
                            )
                          }
                          className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                        />
                        {ev.label}
                      </label>
                    );
                  })}
                </div>
                <button
                  onClick={() => createWebhookMutation.mutate()}
                  disabled={!whName.trim() || !whUrl.trim() || createWebhookMutation.isPending}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить вебхук
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] divide-y divide-slate-800/60">
              {webhooks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Вебхуков пока нет</div>
              ) : (
                webhooks.map((w: any) => (
                  <div key={w.id} className="px-4 py-3 flex items-center justify-between text-xs gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200">{w.name}</div>
                      <div className="font-mono text-slate-500 text-[11px] truncate">{w.url}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          toggleWebhookMutation.mutate({ id: w.id, isActive: !w.isActive })
                        }
                        className={cn(
                          'px-2 py-0.5 rounded text-[11px] border',
                          w.isActive
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700',
                        )}
                      >
                        {w.isActive ? 'Активен' : 'Отключён'}
                      </button>
                      <button
                        onClick={() => deleteWebhookMutation.mutate(w.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
