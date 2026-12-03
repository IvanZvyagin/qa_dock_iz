import React, { useState, useEffect } from 'react';
import { X, Plus, Search, ChevronDown, ChevronRight, Filter, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface TestCaseFilters {
  search: string;
  priority: string;
  status: string;
  workItemType: string;
  isAutomated: string;
  isShared: string;
  tagId: string;
  suiteId: string | null;
  withoutLinks: boolean;
}

interface SavedFilter {
  id: string;
  name: string;
  filters: TestCaseFilters;
}

interface FilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  filters: TestCaseFilters;
  onApply: (filters: TestCaseFilters) => void;
  onReset: () => void;
  tags: { id: string; name: string; color?: string }[];
  suites: { id: string; name: string }[];
}

const STORAGE_KEY = 'qa_dock_saved_filters';

export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  isOpen,
  onClose,
  filters,
  onApply,
  onReset,
  tags,
  suites,
}) => {
  const [draft, setDraft] = useState<TestCaseFilters>(filters);
  const [isMainOpen, setIsMainOpen] = useState(true);
  const [savedSearch, setSavedSearch] = useState('');
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (isOpen) {
      setDraft(filters);
    }
  }, [isOpen, filters]);

  const persistSaved = (next: SavedFilter[]) => {
    setSavedFilters(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveQuickFilter = () => {
    const name = prompt('Название быстрого фильтра:');
    if (!name || !name.trim()) return;
    const next: SavedFilter[] = [
      ...savedFilters,
      { id: Date.now().toString(), name: name.trim(), filters: draft },
    ];
    persistSaved(next);
  };

  const handleDeleteSaved = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    persistSaved(savedFilters.filter((f) => f.id !== id));
  };

  if (!isOpen) return null;

  const filteredSaved = savedFilters.filter((f) =>
    f.name.toLowerCase().includes(savedSearch.toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="h-full flex bg-white dark:bg-[#181b20] border-l border-slate-200 dark:border-slate-800 shadow-2xl max-w-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Column: Saved / Quick Filters */}
        <div className="hidden sm:flex w-56 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#14161a] p-3">
          <div className="relative mb-2.5">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Поиск фильтров"
              value={savedSearch}
              onChange={(e) => setSavedSearch(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded bg-white dark:bg-[#1e2229] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveQuickFilter}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-400 text-xs font-medium transition-colors mb-4 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Новый фильтр</span>
          </button>

          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
            Фильтры
          </div>

          {filteredSaved.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-3 text-slate-400">
              <Filter className="w-7 h-7 mb-2 opacity-40" />
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                У вас пока нет быстрых фильтров
              </div>
              <div className="text-[11px] leading-relaxed text-slate-400">
                Здесь будут отображаться быстрые фильтры, созданные вами.
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-1">
              {filteredSaved.map((sf) => (
                <div
                  key={sf.id}
                  onClick={() => {
                    setDraft(sf.filters);
                    onApply(sf.filters);
                  }}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer group"
                >
                  <span className="truncate">{sf.name}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSaved(sf.id, e)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500 p-0.5"
                    title="Удалить фильтр"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Filter Form */}
        <div className="w-[360px] sm:w-[420px] flex flex-col h-full">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Фильтр</h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Fields */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div>
              <button
                type="button"
                onClick={() => setIsMainOpen(!isMainOpen)}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3 cursor-pointer"
              >
                {isMainOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>Основное</span>
              </button>

              {isMainOpen && (
                <div className="space-y-3">
                  {/* Название */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Название</label>
                    <input
                      type="text"
                      placeholder="Введите название"
                      value={draft.search}
                      onChange={(e) => setDraft({ ...draft, search: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Тип */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Тип</label>
                    <select
                      value={draft.workItemType}
                      onChange={(e) => setDraft({ ...draft, workItemType: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Выбрать</option>
                      <option value="TEST_CASE">Тест-кейс</option>
                      <option value="CHECKLIST">Чек-лист</option>
                      <option value="SHARED_STEP">Общий шаг</option>
                    </select>
                  </div>

                  {/* Статус автоматизации */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Автоматизация</label>
                    <select
                      value={draft.isAutomated}
                      onChange={(e) => setDraft({ ...draft, isAutomated: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Выбрать</option>
                      <option value="true">Автотесты</option>
                      <option value="false">Только ручные</option>
                    </select>
                  </div>

                  {/* Секция */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Секция</label>
                    <select
                      value={draft.suiteId ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, suiteId: e.target.value ? e.target.value : null })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Все секции</option>
                      <option value="root">Без папки</option>
                      {suites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Приоритет */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Приоритет</label>
                    <select
                      value={draft.priority}
                      onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Выбрать</option>
                      <option value="CRITICAL">Критический</option>
                      <option value="HIGH">Высокий</option>
                      <option value="MEDIUM">Средний</option>
                      <option value="LOW">Низкий</option>
                    </select>
                  </div>

                  {/* Статус */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Статус</label>
                    <select
                      value={draft.status}
                      onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Выбрать</option>
                      <option value="ACTIVE">Активный</option>
                      <option value="READY">Готов</option>
                      <option value="NOT_READY">Не готов</option>
                      <option value="NEEDS_WORK">Требуется доработка</option>
                      <option value="DRAFT">Черновик</option>
                      <option value="DEPRECATED">Устаревший</option>
                    </select>
                  </div>

                  {/* Теги */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Теги</label>
                    <select
                      value={draft.tagId}
                      onChange={(e) => setDraft({ ...draft, tagId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Выбрать</option>
                      {tags.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Общие шаги */}
                  <div className="grid grid-cols-[130px_1fr] items-center gap-3">
                    <label className="text-slate-500 dark:text-slate-400">Общие шаги</label>
                    <select
                      value={draft.isShared}
                      onChange={(e) => setDraft({ ...draft, isShared: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111318] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Все кейсы</option>
                      <option value="true">Только общие шаги</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Ссылки */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Ссылки
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.withoutLinks}
                  onChange={(e) => setDraft({ ...draft, withoutLinks: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-600"
                />
                <span>Показать только тесты без ссылок</span>
              </label>
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-[#14161a]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onApply(draft);
                  onClose();
                }}
                className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Применить
              </button>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  onClose();
                }}
                className="px-3 py-1.5 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Сбросить
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveQuickFilter}
              className={cn(
                'px-3 py-1.5 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer',
              )}
            >
              Сохранить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
