import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, User as UserIcon, KeyRound, Key, Copy, Check, Trash2, Plus, Shield } from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { useToast } from '../ui/Toast';

interface PersonalToken {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt?: string | null;
  createdAt: string;
}

export const UserProfileModal: React.FC = () => {
  const { isProfileModalOpen, closeProfileModal, user, updateUser } = useAppStore();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'profile' | 'password' | 'tokens'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [tokenName, setTokenName] = useState('');
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    if (isProfileModalOpen && user) {
      setName(user.name);
      setRevealedToken(null);
    }
  }, [isProfileModalOpen, user]);

  const { data: tokens = [], isLoading: isLoadingTokens } = useQuery<PersonalToken[]>({
    queryKey: ['personal-tokens'],
    queryFn: async () => {
      const res = await api.get('/auth/tokens');
      return res.data;
    },
    enabled: isProfileModalOpen && tab === 'tokens',
  });

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      const res = await api.patch('/auth/profile', { name });
      return res.data;
    },
    onSuccess: (data) => {
      updateUser({ name: data.name });
      toast.success('Профиль обновлён');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Ошибка обновления профиля');
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword !== confirmPassword) {
        throw new Error('Пароли не совпадают');
      }
      const res = await api.post('/auth/change-password', {
        currentPassword: currentPassword || undefined,
        newPassword,
      });
      return res.data;
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Пароль успешно изменён');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.message || 'Ошибка смены пароля');
    },
  });

  const createTokenMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/auth/tokens', { name: tokenName || 'Personal Token' });
      return res.data as { token: PersonalToken; rawToken: string };
    },
    onSuccess: (data) => {
      setTokenName('');
      setRevealedToken(data.rawToken);
      queryClient.invalidateQueries({ queryKey: ['personal-tokens'] });
      toast.success('Персональный токен создан');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Ошибка создания токена');
    },
  });

  const deleteTokenMutation = useMutation({
    mutationFn: async (tokenId: string) => {
      await api.delete(`/auth/tokens/${tokenId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personal-tokens'] });
      toast.success('Токен удалён');
    },
  });

  if (!isProfileModalOpen || !user) return null;

  const handleCopy = () => {
    if (!revealedToken) return;
    navigator.clipboard.writeText(revealedToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-sm font-bold text-white">
              {user.name?.[0]?.toUpperCase() || 'U'}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Профиль пользователя</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>
          <button
            onClick={closeProfileModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-5 gap-4 bg-slate-50/60 dark:bg-slate-900/40">
          <button
            onClick={() => setTab('profile')}
            className={`py-2.5 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors ${
              tab === 'profile'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            Основные данные
          </button>
          <button
            onClick={() => setTab('password')}
            className={`py-2.5 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors ${
              tab === 'password'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Смена пароля
          </button>
          <button
            onClick={() => setTab('tokens')}
            className={`py-2.5 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors ${
              tab === 'tokens'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            Персональные токены
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {tab === 'profile' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Имя / ФИО
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Email</label>
                  <input
                    type="text"
                    value={user.email}
                    disabled
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/50 text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Глобальная роль
                  </label>
                  <div className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300">
                    <Shield className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{user.role}</span>
                  </div>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => updateProfileMutation.mutate()}
                  disabled={updateProfileMutation.isPending || !name.trim()}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                >
                  {updateProfileMutation.isPending ? 'Сохранение...' : 'Сохранить изменения'}
                </button>
              </div>
            </div>
          )}

          {tab === 'password' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Текущий пароль
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Оставьте пустым для SSO-аккаунта"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Новый пароль (минимум 6 символов)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Подтверждение нового пароля
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => changePasswordMutation.mutate()}
                  disabled={changePasswordMutation.isPending || newPassword.length < 6}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                >
                  {changePasswordMutation.isPending ? 'Обновление...' : 'Обновить пароль'}
                </button>
              </div>
            </div>
          )}

          {tab === 'tokens' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  placeholder="Название токена (например, CLI / Local)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <button
                  onClick={() => createTokenMutation.mutate()}
                  disabled={createTokenMutation.isPending}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Создать
                </button>
              </div>

              {revealedToken && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 space-y-1.5">
                  <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    Скопируйте токен сейчас — повторно он не отобразится:
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-[11px] font-mono bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded border border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-slate-200 break-all">
                      {revealedToken}
                    </code>
                    <button
                      onClick={handleCopy}
                      className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                      title="Копировать"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {isLoadingTokens ? (
                  <div className="p-4 text-center text-xs text-slate-500">Загрузка токенов...</div>
                ) : tokens.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">Персональных токенов пока нет</div>
                ) : (
                  tokens.map((t) => (
                    <div key={t.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">{t.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{t.prefix}</div>
                      </div>
                      <button
                        onClick={() => deleteTokenMutation.mutate(t.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Удалить токен"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
