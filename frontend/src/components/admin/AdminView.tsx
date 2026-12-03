import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  ShieldAlert,
  History,
  Plus,
  Lock,
  Unlock,
  KeyRound,
  Trash2,
  UserPlus,
  Search,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { useToast } from '../ui/Toast';

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isBlocked: boolean;
  createdAt: string;
  _count?: { projectMembers: number; groupMemberships: number };
}

interface UserGroup {
  id: string;
  name: string;
  description?: string | null;
  members: Array<{
    id: string;
    userId: string;
    user: { id: string; name: string; email: string; role: string; isBlocked: boolean };
  }>;
}

interface AuditLogEntry {
  id: string;
  userName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, any> | null;
  createdAt: string;
}

const ROLES = ['ADMIN', 'LEAD_QA', 'QA_ENGINEER', 'DEVELOPER', 'VIEWER'];

export const AdminView: React.FC = () => {
  const { user: currentUser } = useAppStore();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'users' | 'groups' | 'audit'>('users');
  const [search, setSearch] = useState('');

  // Create user form
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('QA_ENGINEER');

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  // Create group form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [selectedUserForGroup, setSelectedUserForGroup] = useState<Record<string, string>>({});

  const { data: users = [], isLoading: isLoadingUsers } = useQuery<AdminUser[]>({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data,
    enabled: currentUser?.role === 'ADMIN',
  });

  const { data: groups = [], isLoading: isLoadingGroups } = useQuery<UserGroup[]>({
    queryKey: ['admin-groups'],
    queryFn: async () => (await api.get('/admin/groups')).data,
    enabled: currentUser?.role === 'ADMIN' && tab === 'groups',
  });

  const { data: auditLogs = [], isLoading: isLoadingAudit } = useQuery<AuditLogEntry[]>({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await api.get('/admin/audit-logs?limit=150')).data,
    enabled: currentUser?.role === 'ADMIN' && tab === 'audit',
  });

  const createUserMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/admin/users', {
          name: newUserName,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole,
        })
      ).data,
    onSuccess: () => {
      setShowCreateUser(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('Пользователь создан');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка создания пользователя'),
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { role?: string; isBlocked?: boolean } }) =>
      (await api.patch(`/admin/users/${id}`, data)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('Пользователь обновлён');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка обновления'),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async () => {
      if (!resetTarget) return;
      await api.post(`/admin/users/${resetTarget.id}/reset-password`, { newPassword: resetPasswordValue });
    },
    onSuccess: () => {
      setResetTarget(null);
      setResetPasswordValue('');
      toast.success('Пароль сброшен');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка сброса пароля'),
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => api.delete(`/admin/users/${userId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('Пользователь удалён');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка удаления пользователя'),
  });

  const createGroupMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/admin/groups', { name: newGroupName, description: newGroupDesc })).data,
    onSuccess: () => {
      setNewGroupName('');
      setNewGroupDesc('');
      queryClient.invalidateQueries({ queryKey: ['admin-groups'] });
      toast.success('Группа создана');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Ошибка создания группы'),
  });

  const deleteGroupMutation = useMutation({
    mutationFn: async (groupId: string) => api.delete(`/admin/groups/${groupId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-groups'] });
      toast.success('Группа удалена');
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) =>
      api.post(`/admin/groups/${groupId}/members`, { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-groups'] });
      toast.success('Участник добавлен в группу');
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) =>
      api.delete(`/admin/groups/${groupId}/members/${userId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-groups'] });
      toast.success('Участник удалён из группы');
    },
  });

  if (currentUser?.role !== 'ADMIN') {
    return (
      <div className="p-8 text-center text-sm text-rose-500">
        Доступ к панели администрирования разрешён только глобальному администратору.
      </div>
    );
  }

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-indigo-500" />
            Системное администрирование
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Управление пользователями, группами доступа и журналом аудита
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('users')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 flex items-center gap-2 transition-colors ${
            tab === 'users'
              ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          Пользователи ({users.length})
        </button>
        <button
          onClick={() => setTab('groups')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 flex items-center gap-2 transition-colors ${
            tab === 'groups'
              ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          Группы пользователей
        </button>
        <button
          onClick={() => setTab('audit')}
          className={`px-4 py-2.5 text-xs font-medium border-b-2 flex items-center gap-2 transition-colors ${
            tab === 'audit'
              ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <History className="w-4 h-4" />
          Журнал аудита
        </button>
      </div>

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по имени или email..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              onClick={() => setShowCreateUser(!showCreateUser)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Создать пользователя
            </button>
          </div>

          {showCreateUser && (
            <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/20 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">Имя</label>
                <input
                  type="text"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">Пароль</label>
                <input
                  type="password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">Роль</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => createUserMutation.mutate()}
                disabled={createUserMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                Добавить
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Пользователь</th>
                  <th className="px-4 py-3 font-medium">Глобальная роль</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3 font-medium">Проекты</th>
                  <th className="px-4 py-3 font-medium text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {isLoadingUsers ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Загрузка...
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{u.name}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          onChange={(e) => updateUserMutation.mutate({ id: u.id, data: { role: e.target.value } })}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        {u.isBlocked ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                            Заблокирован
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                            Активен
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{u._count?.projectMembers ?? 0}</td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          onClick={() => setResetTarget(u)}
                          title="Сбросить пароль"
                          className="p-1.5 rounded text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== currentUser.id && (
                          <>
                            <button
                              onClick={() =>
                                updateUserMutation.mutate({ id: u.id, data: { isBlocked: !u.isBlocked } })
                              }
                              title={u.isBlocked ? 'Разблокировать' : 'Заблокировать'}
                              className={`p-1.5 rounded ${
                                u.isBlocked
                                  ? 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                  : 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              }`}
                            >
                              {u.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Удалить пользователя ${u.name} (${u.email})?`)) {
                                  deleteUserMutation.mutate(u.id);
                                }
                              }}
                              title="Удалить пользователя"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Groups Tab */}
      {tab === 'groups' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Название группы</label>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Например, QA Core Team"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Описание</label>
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Опционально"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <button
              onClick={() => createGroupMutation.mutate()}
              disabled={!newGroupName.trim() || createGroupMutation.isPending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Создать группу
            </button>
          </div>

          {isLoadingGroups ? (
            <div className="text-xs text-slate-500">Загрузка групп...</div>
          ) : groups.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
              Групп пользователей пока нет
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</h3>
                      {g.description && <p className="text-[11px] text-slate-500">{g.description}</p>}
                    </div>
                    <button
                      onClick={() => deleteGroupMutation.mutate(g.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 rounded"
                      title="Удалить группу"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <select
                      value={selectedUserForGroup[g.id] || ''}
                      onChange={(e) =>
                        setSelectedUserForGroup((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Выберите пользователя...</option>
                      {users
                        .filter((u) => !g.members.some((m) => m.userId === u.id))
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                    </select>
                    <button
                      onClick={() => {
                        const uid = selectedUserForGroup[g.id];
                        if (uid) addMemberMutation.mutate({ groupId: g.id, userId: uid });
                      }}
                      disabled={!selectedUserForGroup[g.id]}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-medium disabled:opacity-40"
                    >
                      Добавить
                    </button>
                  </div>

                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {g.members.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900/60 text-xs"
                      >
                        <span>
                          {m.user.name} <span className="text-slate-400">({m.user.email})</span>
                        </span>
                        <button
                          onClick={() => removeMemberMutation.mutate({ groupId: g.id, userId: m.userId })}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Audit Tab */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Время</th>
                <th className="px-4 py-3 font-medium">Пользователь</th>
                <th className="px-4 py-3 font-medium">Действие</th>
                <th className="px-4 py-3 font-medium">Сущность</th>
                <th className="px-4 py-3 font-medium">Детали</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {isLoadingAudit ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Загрузка журнала...
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Записей аудита пока нет
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/30">
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                      {log.userName || 'Система'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{log.entityType}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Сброс пароля: {resetTarget.name}
            </h3>
            <input
              type="password"
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder="Новый пароль (минимум 6 символов)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setResetTarget(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Отмена
              </button>
              <button
                onClick={() => resetPasswordMutation.mutate()}
                disabled={resetPasswordValue.length < 6 || resetPasswordMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium"
              >
                Сбросить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
