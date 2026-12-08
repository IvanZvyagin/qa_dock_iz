import React, { useState } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export const NotificationBell: React.FC = () => {
  const { user, setActiveTab, openEditor, setActiveTestRunId, setActiveTestPlanId } = useAppStore();
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data } = useQuery<{ items: NotificationItem[]; unreadCount: number }>({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data,
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  if (!user) return null;

  const items = data?.items || [];
  const unreadCount = data?.unreadCount || 0;

  const handleMarkRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      await api.patch(`/notifications/${item.id}/read`);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
    if (item.link) {
      const [kind, id] = item.link.split(':');
      if (kind === 'test-case' && id) {
        setActiveTab('test-cases');
        openEditor(id);
      } else if (kind === 'test-run' && id) {
        setActiveTab('test-runs');
        setActiveTestRunId(id);
      } else if (kind === 'test-plan') {
        if (id) {
          setActiveTestPlanId(id);
        } else {
          setActiveTab('test-plans');
        }
      }
    }
    setOpen(false);
  };

  const handleMarkAllRead = async () => {
    await api.post('/notifications/read-all');
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
        title="Уведомления"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-80 max-h-96 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 flex flex-col overflow-hidden">
            <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Уведомления {unreadCount > 0 ? `(${unreadCount})` : ''}
              </span>
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Прочитать все
                </button>
              )}
            </div>
            <div className="overflow-y-auto divide-y divide-slate-800/70">
              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Нет уведомлений
                </div>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleMarkRead(item)}
                    className={`w-full text-left px-3 py-2.5 hover:bg-slate-800/60 transition-colors ${
                      item.isRead ? 'opacity-65' : 'bg-indigo-500/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200">{item.title}</span>
                      {item.link && <ExternalLink className="w-3 h-3 text-slate-500 shrink-0 mt-0.5" />}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{item.message}</p>
                    <span className="text-[10px] text-slate-500 mt-1 block">
                      {new Date(item.createdAt).toLocaleString('ru-RU')}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
