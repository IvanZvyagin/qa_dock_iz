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
  Tag as TagIcon,
  Sliders,
  Archive,
  Plug,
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

  const [tab, setTab] = useState<'general' | 'members' | 'tags' | 'custom-fields' | 'tokens' | 'webhooks' | 'integrations'>('general');
  const [intType, setIntType] = useState<'JIRA' | 'YOUTRACK' | 'CICD_WEBHOOK'>('JIRA');
  const [intName, setIntName] = useState('');
  const [intBaseUrl, setIntBaseUrl] = useState('');
  const [intProjectKey, setIntProjectKey] = useState('');
  const [intUsername, setIntUsername] = useState('');
  const [intApiToken, setIntApiToken] = useState('');

  // Tags state
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState('#3B82F6');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState('');
  const [editingTagColor, setEditingTagColor] = useState('#3B82F6');

  // Custom Fields state
  const [cfName, setCfName] = useState('');
  const [cfType, setCfType] = useState<'TEXT' | 'NUMBER' | 'SELECT' | 'CHECKBOX'>('TEXT');
  const [cfOptions, setCfOptions] = useState('');
  const [cfRequired, setCfRequired] = useState(false);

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

  const { data: projectTags = [] } = useQuery<any[]>({
    queryKey: ['tags', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      return (await api.get(`/projects/${currentProject.id}/tags`)).data;
    },
    enabled: !!currentProject?.id && tab === 'tags',
  });

  const { data: integrations = [] } = useQuery<any[]>({
    queryKey: ['integrations', currentProject?.id],
    queryFn: async () => (await api.get(`/projects/${currentProject!.id}/integrations`)).data,
    enabled: !!currentProject?.id && tab === 'integrations',
  });

  const createIntegrationMutation = useMutation({
    mutationFn: () =>
      api.post(`/projects/${currentProject?.id}/integrations`, {
        type: intType,
        name: intName,
        baseUrl: intBaseUrl,
        projectKey: intProjectKey || undefined,
        username: intUsername || undefined,
        apiToken: intApiToken || undefined,
      }),
    onSuccess: () => {
      toast.success('Интеграция добавлена');
      setIntName('');
      setIntBaseUrl('');
      setIntProjectKey('');
      setIntUsername('');
      setIntApiToken('');
      queryClient.invalidateQueries({ queryKey: ['integrations', currentProject?.id] });
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка добавления интеграции'),
  });

  const deleteIntegrationMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/projects/${currentProject?.id}/integrations/${id}`),
    onSuccess: () => {
      toast.success('Интеграция удалена');
      queryClient.invalidateQueries({ queryKey: ['integrations', currentProject?.id] });
    },
  });

  const { data: customFields = [] } = useQuery<any[]>({
    queryKey: ['custom-fields', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      return (await api.get(`/projects/${currentProject.id}/custom-fields`)).data;
    },
    enabled: !!currentProject?.id && tab === 'custom-fields',
  });

  const createTagMutation = useMutation({
    mutationFn: async () =>
      api.post(`/projects/${currentProject?.id}/tags`, { name: newTagName.trim(), color: newTagColor }),
    onSuccess: () => {
      setNewTagName('');
      queryClient.invalidateQueries({ queryKey: ['tags', currentProject?.id] });
      toast.success('Тег создан');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  const updateTagMutation = useMutation({
    mutationFn: async ({ id, name, color }: { id: string; name: string; color: string }) =>
      api.patch(`/projects/${currentProject?.id}/tags/${id}`, { name, color }),
    onSuccess: () => {
      setEditingTagId(null);
      queryClient.invalidateQueries({ queryKey: ['tags', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      toast.success('Тег обновлён');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  const deleteTagMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/projects/${currentProject?.id}/tags/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', currentProject?.id] });
      toast.success('Тег удалён');
    },
  });

  const createCustomFieldMutation = useMutation({
    mutationFn: async () =>
      api.post(`/projects/${currentProject?.id}/custom-fields`, {
        name: cfName.trim(),
        fieldType: cfType,
        options:
          cfType === 'SELECT'
            ? cfOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        isRequired: cfRequired,
      }),
    onSuccess: () => {
      setCfName('');
      setCfOptions('');
      setCfRequired(false);
      queryClient.invalidateQueries({ queryKey: ['custom-fields', currentProject?.id] });
      toast.success('Кастомное поле создано');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  const deleteCustomFieldMutation = useMutation({
    mutationFn: async (fieldId: string) =>
      api.delete(`/projects/${currentProject?.id}/custom-fields/${fieldId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-fields', currentProject?.id] });
      toast.success('Поле удалено');
    },
  });

  const toggleArchiveMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      const res = await api.patch(`/projects/${currentProject.id}`, {
        isArchived: !currentProject.isArchived,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      if (updated) setCurrentProject({ ...currentProject!, ...updated });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success(updated?.isArchived ? 'Проект архивирован' : 'Проект разархивирован');
    },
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
            { id: 'tags' as const, label: 'Теги', icon: TagIcon },
            { id: 'custom-fields' as const, label: 'Кастомные поля', icon: Sliders },
            { id: 'tokens' as const, label: 'API-токены', icon: Key },
            { id: 'webhooks' as const, label: 'Вебхуки', icon: Webhook },
            { id: 'integrations' as const, label: 'Интеграции', icon: Plug },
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
            <div className="flex items-center gap-3">
              <button
                onClick={() => updateProjectMutation.mutate()}
                disabled={updateProjectMutation.isPending}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
              >
                Сохранить изменения
              </button>
              <button
                onClick={() => toggleArchiveMutation.mutate()}
                disabled={toggleArchiveMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Archive className="w-3.5 h-3.5" />
                {currentProject?.isArchived ? 'Разархивировать проект' : 'Архивировать проект'}
              </button>
            </div>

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

        {tab === 'tags' && (
          <div className="max-w-2xl space-y-4">
            <div className="bg-white dark:bg-[#111318] p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] text-slate-400 mb-1">Название тега</label>
                <input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Например, regression"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Цвет</label>
                <input
                  type="color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="h-8 w-12 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </div>
              <button
                onClick={() => createTagMutation.mutate()}
                disabled={!newTagName.trim() || createTagMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить тег
              </button>
            </div>

            <div className="bg-white dark:bg-[#111318] rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
              {projectTags.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Тегов пока нет</div>
              ) : (
                projectTags.map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between px-4 py-2.5 text-xs gap-3">
                    {editingTagId === t.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="color"
                          value={editingTagColor}
                          onChange={(e) => setEditingTagColor(e.target.value)}
                          className="h-7 w-10 rounded border border-slate-700 bg-transparent"
                        />
                        <input
                          value={editingTagName}
                          onChange={(e) => setEditingTagName(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <button
                          onClick={() =>
                            updateTagMutation.mutate({ id: t.id, name: editingTagName, color: editingTagColor })
                          }
                          className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs"
                        >
                          Сохранить
                        </button>
                        <button
                          onClick={() => setEditingTagId(null)}
                          className="px-2 py-1 text-slate-400 hover:text-slate-200"
                        >
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: t.color || '#3B82F6' }}
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
                          <span className="text-[11px] text-slate-400">
                            ({t._count?.testCases ?? 0} кейсов)
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setEditingTagId(t.id);
                              setEditingTagName(t.name);
                              setEditingTagColor(t.color || '#3B82F6');
                            }}
                            className="text-xs text-indigo-500 hover:underline"
                          >
                            Изменить
                          </button>
                          <button
                            onClick={() => deleteTagMutation.mutate(t.id)}
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'custom-fields' && (
          <div className="max-w-2xl space-y-4">
            <div className="bg-white dark:bg-[#111318] p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Название поля</label>
                  <input
                    value={cfName}
                    onChange={(e) => setCfName(e.target.value)}
                    placeholder="Например, Компонент"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Тип</label>
                  <select
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="TEXT">Строка (TEXT)</option>
                    <option value="NUMBER">Число (NUMBER)</option>
                    <option value="SELECT">Список (SELECT)</option>
                    <option value="CHECKBOX">Чекбокс (CHECKBOX)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfRequired}
                      onChange={(e) => setCfRequired(e.target.checked)}
                    />
                    Обязательное
                  </label>
                </div>
              </div>
              {cfType === 'SELECT' && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Варианты списка (через запятую)
                  </label>
                  <input
                    value={cfOptions}
                    onChange={(e) => setCfOptions(e.target.value)}
                    placeholder="Auth, Billing, Profile"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
              )}
              <button
                onClick={() => createCustomFieldMutation.mutate()}
                disabled={!cfName.trim() || createCustomFieldMutation.isPending}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить поле
              </button>
            </div>

            <div className="bg-white dark:bg-[#111318] rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
              {customFields.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Кастомных полей пока нет</div>
              ) : (
                customFields.map((cf: any) => (
                  <div key={cf.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{cf.name}</span>
                      <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {cf.fieldType}
                      </span>
                      {cf.isRequired && (
                        <span className="ml-1.5 text-[10px] text-rose-500">*обязательное</span>
                      )}
                    </div>
                    <button
                      onClick={() => deleteCustomFieldMutation.mutate(cf.id)}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'integrations' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Добавить интеграцию (Jira / YouTrack / CI/CD Pipeline)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <select
                  value={intType}
                  onChange={(e) => setIntType(e.target.value as any)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="JIRA">Jira (баг-трекер)</option>
                  <option value="YOUTRACK">YouTrack (баг-трекер)</option>
                  <option value="CICD_WEBHOOK">CI/CD Pipeline Webhook</option>
                </select>
                <input
                  value={intName}
                  onChange={(e) => setIntName(e.target.value)}
                  placeholder="Название (например, Jira Prod)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  value={intBaseUrl}
                  onChange={(e) => setIntBaseUrl(e.target.value)}
                  placeholder={intType === 'CICD_WEBHOOK' ? 'https://ci.company.ru/trigger' : 'https://jira.company.ru'}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                {intType !== 'CICD_WEBHOOK' && (
                  <input
                    value={intProjectKey}
                    onChange={(e) => setIntProjectKey(e.target.value)}
                    placeholder="Ключ проекта (например, QAD)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                )}
                {intType === 'JIRA' && (
                  <input
                    value={intUsername}
                    onChange={(e) => setIntUsername(e.target.value)}
                    placeholder="Email / Username (опционально)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                )}
                <input
                  type="password"
                  value={intApiToken}
                  onChange={(e) => setIntApiToken(e.target.value)}
                  placeholder="API Token / Bearer (опционально)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs"
                />
              </div>
              <button
                onClick={() => createIntegrationMutation.mutate()}
                disabled={!intName.trim() || !intBaseUrl.trim() || createIntegrationMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить интеграцию
              </button>
            </div>

            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
              {integrations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Интеграции не настроены</div>
              ) : (
                integrations.map((item: any) => (
                  <div key={item.id} className="p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/15 text-indigo-400">
                          {item.type}
                        </span>
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</span>
                        {item.projectKey && (
                          <span className="text-xs font-mono text-slate-500">({item.projectKey})</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.baseUrl}</div>
                    </div>
                    <button
                      onClick={() => deleteIntegrationMutation.mutate(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
