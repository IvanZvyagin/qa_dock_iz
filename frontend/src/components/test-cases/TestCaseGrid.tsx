import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Trash2,
  Bot,
  UserCheck,
  CheckSquare,
  Square,
  FileEdit,
  Loader2,
  ArrowUp,
  Sparkles,
  Folder,
  FolderTree,
  Filter,
  Columns3,
  X,
  ListChecks,
  Upload,
  Star,
  RotateCcw,
  Bookmark,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { cn, getPriorityColor, getStatusColor, getPriorityLabel, getStatusLabel } from '../../lib/utils';
import { SuiteTree } from './SuiteTree';
import { FilterDrawer, TestCaseFilters } from './FilterDrawer';
import { ImportExportModal } from './ImportExportModal';
import { TableSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';

type ColumnKey = 'priority' | 'type' | 'suite' | 'id' | 'title' | 'status' | 'tags' | 'duration' | 'createdAt' | 'author';

const DEFAULT_COLUMNS: Record<ColumnKey, boolean> = {
  priority: true,
  type: true,
  suite: true,
  id: true,
  title: true,
  status: true,
  tags: true,
  duration: false,
  createdAt: true,
  author: true,
};

const COLUMN_LABELS: Record<ColumnKey, string> = {
  priority: 'Приоритет',
  type: 'Тип',
  suite: 'Секция',
  id: 'ID',
  title: 'Название',
  status: 'Статус',
  tags: 'Теги',
  duration: 'Продолжительность',
  createdAt: 'Дата создания',
  author: 'Автор',
};

export const TestCaseGrid: React.FC = () => {
  const { currentProject, openEditor, selectedSuiteId, setSelectedSuiteId, caseViewMode } = useAppStore();
  const queryClient = useQueryClient();
  const toast = useToast();

  // Suite Tree state
  const [selectedSuiteName, setSelectedSuiteName] = useState('Все тест-кейсы');
  const [isTreeCollapsed, setIsTreeCollapsed] = useState(false);

  // Filters state
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [workItemTypeFilter, setWorkItemTypeFilter] = useState('');
  const [automationFilter, setAutomationFilter] = useState('');
  const [sharedFilter, setSharedFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [withoutLinksFilter, setWithoutLinksFilter] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const handleSort = (field: string) => {
    if (groupBy && groupBy !== 'suite') return; // Test IT rule: sorting disabled when grouped by non-section attributes
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Test IT Toolbar state
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isSavedFiltersOpen, setIsSavedFiltersOpen] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isColumnsOpen, setIsColumnsOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnKey, boolean>>(DEFAULT_COLUMNS);
  const [groupBy, setGroupBy] = useState<'' | 'priority' | 'status' | 'suite'>('');

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkSuiteId, setBulkSuiteId] = useState('');

  // Fetch Tags for filter drawer
  const { data: tags = [] } = useQuery({
    queryKey: ['tags', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/tags`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  // Fetch Suites for Bulk Move & Filter Drawer
  const { data: suitesData } = useQuery({
    queryKey: ['test-suites', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return { suites: [] };
      const res = await api.get(`/projects/${currentProject.id}/suites`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });
  const availableSuites = suitesData?.suites || [];

  // Fetch Saved Filters
  const { data: savedFilters = [] } = useQuery<any[]>({
    queryKey: ['saved-filters', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/saved-filters`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  // Fetch Test Cases (Infinite Scroll)
  const PAGE_SIZE = 50;
  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [
      'test-cases',
      currentProject?.id,
      selectedSuiteId,
      caseViewMode,
      search,
      priorityFilter,
      statusFilter,
      workItemTypeFilter,
      automationFilter,
      sharedFilter,
      tagFilter,
      withoutLinksFilter,
      sortBy,
      sortOrder,
    ],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      if (!currentProject?.id) {
        return { items: [], pagination: { total: 0, page: 1, limit: PAGE_SIZE, totalPages: 1 } };
      }
      const params = new URLSearchParams();
      if (caseViewMode === 'favorites') params.append('isFavorite', 'true');
      if (caseViewMode === 'trash') params.append('trashed', 'true');
      if (caseViewMode === 'all' && selectedSuiteId) params.append('suiteId', selectedSuiteId);
      if (search) params.append('search', search);
      if (priorityFilter) params.append('priority', priorityFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (workItemTypeFilter) params.append('workItemType', workItemTypeFilter);
      if (automationFilter) params.append('isAutomated', automationFilter);
      if (sharedFilter) params.append('isShared', sharedFilter);
      if (tagFilter) params.append('tagId', tagFilter);
      if (withoutLinksFilter) params.append('withoutLinks', 'true');
      params.append('page', String(pageParam));
      params.append('limit', String(PAGE_SIZE));
      params.append('sortBy', sortBy);
      params.append('sortOrder', sortOrder);

      const res = await api.get(`/projects/${currentProject.id}/test-cases?${params.toString()}`);
      return res.data;
    },
    getNextPageParam: (lastPage: any) => {
      const pag = lastPage?.pagination;
      if (!pag) return undefined;
      return pag.page < pag.totalPages ? pag.page + 1 : undefined;
    },
    enabled: !!currentProject?.id,
  });

  // Reset scroll to top when filters / suite / sorting change
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [
    currentProject?.id,
    selectedSuiteId,
    caseViewMode,
    search,
    priorityFilter,
    statusFilter,
    workItemTypeFilter,
    automationFilter,
    sharedFilter,
    tagFilter,
    withoutLinksFilter,
    sortBy,
    sortOrder,
  ]);

  // IntersectionObserver for automatic infinite loading
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { root, rootMargin: '250px 0px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, data?.pages?.length]);

  // Bulk Action Mutation
  const bulkMutation = useMutation({
    mutationFn: async (payload: { action: string; priority?: string; status?: string; tagId?: string; suiteId?: string | null }) => {
      if (!currentProject?.id) return;
      await api.post(`/projects/${currentProject.id}/test-cases/bulk`, {
        caseIds: selectedIds,
        ...payload,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['test-suites', currentProject?.id] });
      toast.success('Групповое действие выполнено', `Успешно обновлено тест-кейсов: ${selectedIds.length}`);
      setSelectedIds([]);
    },
    onError: (err: any) => {
      toast.error('Ошибка группового действия', err.response?.data?.message || 'Не удалось применить действие');
    },
  });

  // Single Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!currentProject?.id) return;
      await api.delete(`/projects/${currentProject.id}/test-cases/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['test-suites', currentProject?.id] });
      toast.success('Тест-кейс удалён', 'Кейс был успешно удалён из проекта');
    },
    onError: (err: any) => {
      toast.error('Ошибка удаления', err.response?.data?.message || 'Не удалось удалить тест-кейс');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!currentProject?.id) return;
      await api.post(`/projects/${currentProject.id}/test-cases/${id}/restore`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      queryClient.invalidateQueries({ queryKey: ['test-suites', currentProject?.id] });
      toast.success('Тест-кейс восстановлен');
    },
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!currentProject?.id) return;
      await api.delete(`/projects/${currentProject.id}/test-cases/${id}/permanent`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      toast.success('Тест-кейс удалён навсегда');
    },
  });

  const emptyTrashMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      await api.post(`/projects/${currentProject.id}/test-cases/trash/empty`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
      toast.success('Корзина очищена');
    },
  });

  const toggleFavoriteMutation = useMutation({
    mutationFn: async ({ id, isFavorite }: { id: string; isFavorite: boolean }) => {
      if (!currentProject?.id) return;
      await api.patch(`/projects/${currentProject.id}/test-cases/${id}/favorite`, { isFavorite });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-cases', currentProject?.id] });
    },
  });

  const saveFilterMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id || !newFilterName.trim()) return;
      await api.post(`/projects/${currentProject.id}/saved-filters`, {
        name: newFilterName.trim(),
        isShared: true,
        criteria: {
          search,
          priorityFilter,
          statusFilter,
          workItemTypeFilter,
          automationFilter,
          sharedFilter,
          tagFilter,
          withoutLinksFilter,
        },
      });
    },
    onSuccess: () => {
      setNewFilterName('');
      queryClient.invalidateQueries({ queryKey: ['saved-filters', currentProject?.id] });
      toast.success('Фильтр сохранён для команды');
    },
  });

  const deleteSavedFilterMutation = useMutation({
    mutationFn: async (filterId: string) => {
      if (!currentProject?.id) return;
      await api.delete(`/projects/${currentProject.id}/saved-filters/${filterId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-filters', currentProject?.id] });
    },
  });

  const items = useMemo(() => {
    const pages = data?.pages || [];
    const seen = new Set<string>();
    const flattened: any[] = [];
    for (const p of pages) {
      for (const tc of p?.items || []) {
        if (!seen.has(tc.id)) {
          seen.add(tc.id);
          flattened.push(tc);
        }
      }
    }
    return flattened;
  }, [data]);

  const pagination = data?.pages?.[0]?.pagination || { total: 0, totalPages: 1, page: 1 };

  const activeFilterCount = [
    search,
    priorityFilter,
    statusFilter,
    workItemTypeFilter,
    automationFilter,
    sharedFilter,
    tagFilter,
    withoutLinksFilter ? '1' : '',
  ].filter(Boolean).length;

  const toggleSelectAll = () => {
    if (!items.length) return;
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i: any) => i.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleApplyFilters = (next: TestCaseFilters) => {
    setSearch(next.search);
    setPriorityFilter(next.priority);
    setStatusFilter(next.status);
    setWorkItemTypeFilter(next.workItemType);
    setAutomationFilter(next.isAutomated);
    setSharedFilter(next.isShared);
    setTagFilter(next.tagId);
    setWithoutLinksFilter(next.withoutLinks);
    if (next.suiteId !== selectedSuiteId) {
      setSelectedSuiteId(next.suiteId);
      if (!next.suiteId) {
        setSelectedSuiteName('Все тест-кейсы');
      } else if (next.suiteId === 'root') {
        setSelectedSuiteName('Без папки');
      } else {
        const found = availableSuites.find((s: any) => s.id === next.suiteId);
        setSelectedSuiteName(found?.name || 'Секция');
      }
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setPriorityFilter('');
    setStatusFilter('');
    setWorkItemTypeFilter('');
    setAutomationFilter('');
    setSharedFilter('');
    setTagFilter('');
    setWithoutLinksFilter(false);
    setSelectedSuiteId(null);
    setSelectedSuiteName('Все тест-кейсы');
  };

  const groupedItems = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: items }];
    const map = new Map<string, any[]>();
    items.forEach((tc: any) => {
      let key = 'Без группы';
      if (groupBy === 'priority') key = getPriorityLabel(tc.priority);
      else if (groupBy === 'status') key = getStatusLabel(tc.status);
      else if (groupBy === 'suite') key = tc.suite?.name || 'Без папки';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(tc);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [items, groupBy]);

  const visibleColCount =
    2 + Object.values(visibleColumns).filter(Boolean).length; // checkbox + actions + visible

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col lg:flex-row overflow-hidden bg-white dark:bg-[#141619]">
      {/* Full-Height Suite Hierarchy Tree Sidebar */}
      {currentProject?.id && (
        <div
          className={cn(
            'transition-all duration-200 shrink-0 h-64 lg:h-full',
            isTreeCollapsed ? 'lg:w-11' : 'lg:w-64 xl:w-72',
          )}
        >
          <SuiteTree
            projectId={currentProject.id}
            selectedSuiteId={selectedSuiteId}
            onSelectSuite={(id, name) => {
              setSelectedSuiteId(id);
              setSelectedSuiteName(name || 'Все тест-кейсы');
            }}
            isCollapsed={isTreeCollapsed}
            onToggleCollapse={() => setIsTreeCollapsed(!isTreeCollapsed)}
          />
        </div>
      )}

      {/* Main Library Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Test IT Style Top Toolbar */}
        <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#141619] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Left: Create + Quick Search + Active Section */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => openEditor(null)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Создать</span>
            </button>

            <button
              onClick={() => setIsImportExportOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#1b1e24] dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded text-xs font-medium transition-colors cursor-pointer"
              title="Импорт из Test IT (XLSX/CSV/JSON) и Экспорт"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Импорт / Экспорт</span>
            </button>

            <div className="relative w-52 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Поиск по названию..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700/80 rounded text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            {selectedSuiteId && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-[#1e2229] border border-slate-200 dark:border-slate-700/70 text-[11px] text-slate-700 dark:text-slate-300">
                <Folder className="w-3 h-3 text-blue-500" />
                <span className="max-w-[140px] truncate">{selectedSuiteName}</span>
                <button
                  onClick={() => {
                    setSelectedSuiteId(null);
                    setSelectedSuiteName('Все тест-кейсы');
                  }}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Сбросить секцию"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Right: Grouping, Filter, Columns, Total */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="hidden sm:inline">Группировка по:</span>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as any)}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700/80 rounded text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="">Без группировки</option>
                <option value="suite">Секция</option>
                <option value="priority">Приоритет</option>
                <option value="status">Статус</option>
              </select>
            </div>

            {caseViewMode === 'trash' && items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('Очистить корзину? Все тест-кейсы в корзине будут удалены навсегда.')) {
                    emptyTrashMutation.mutate();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Очистить корзину</span>
              </button>
            )}

            {/* Saved Filters Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSavedFiltersOpen((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border bg-slate-50 dark:bg-[#1b1e24] border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232730] transition-colors cursor-pointer"
                title="Сохранённые фильтры команды"
              >
                <Bookmark className="w-3.5 h-3.5 text-indigo-500" />
                <span className="hidden md:inline">Пресеты ({savedFilters.length})</span>
              </button>

              {isSavedFiltersOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl z-40 p-3 space-y-2.5">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    Сохранённые фильтры проекта
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newFilterName}
                      onChange={(e) => setNewFilterName(e.target.value)}
                      placeholder="Название текущего фильтра..."
                      className="flex-1 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => saveFilterMutation.mutate()}
                      disabled={!newFilterName.trim() || saveFilterMutation.isPending}
                      className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium"
                    >
                      Сохр.
                    </button>
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {savedFilters.length === 0 ? (
                      <div className="py-2 text-[11px] text-slate-400 text-center">Нет сохранённых фильтров</div>
                    ) : (
                      savedFilters.map((sf: any) => (
                        <div key={sf.id} className="flex items-center justify-between py-1.5 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const c = sf.criteria || {};
                              setSearch(c.search || '');
                              setPriorityFilter(c.priorityFilter || '');
                              setStatusFilter(c.statusFilter || '');
                              setWorkItemTypeFilter(c.workItemTypeFilter || '');
                              setAutomationFilter(c.automationFilter || '');
                              setSharedFilter(c.sharedFilter || '');
                              setTagFilter(c.tagFilter || '');
                              setWithoutLinksFilter(Boolean(c.withoutLinksFilter));
                              setIsSavedFiltersOpen(false);
                            }}
                            className="text-left text-xs text-slate-700 dark:text-slate-200 hover:text-indigo-500 truncate flex-1"
                          >
                            {sf.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavedFilterMutation.mutate(sf.id)}
                            className="text-slate-400 hover:text-rose-500 p-0.5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsFilterDrawerOpen(true)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer',
                activeFilterCount > 0
                  ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-600/15 dark:border-blue-500/40 dark:text-blue-300'
                  : 'bg-slate-50 dark:bg-[#1b1e24] border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232730]',
              )}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Фильтр</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Columns Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsColumnsOpen(!isColumnsOpen)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border bg-slate-50 dark:bg-[#1b1e24] border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232730] transition-colors cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>Колонки</span>
              </button>

              {isColumnsOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl z-40 p-2 space-y-1">
                  {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((col) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns[col]}
                        onChange={() =>
                          setVisibleColumns((prev) => ({ ...prev, [col]: !prev[col] }))
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-blue-600"
                      />
                      <span>{COLUMN_LABELS[col]}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 pl-1">
              Всего: <strong className="text-slate-800 dark:text-slate-200">{pagination.total}</strong>
            </span>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="bg-blue-50 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-800/60 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-blue-800 dark:text-blue-300 font-medium">
              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Выбрано: {selectedIds.length}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkSuiteId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    bulkMutation.mutate({
                      action: 'SET_SUITE',
                      suiteId: val === '__none__' ? null : val,
                    });
                    setBulkSuiteId('');
                  }
                }}
                className="px-2.5 py-1 bg-white dark:bg-[#1b1e24] border border-blue-300 dark:border-blue-700/60 rounded text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">Переместить в секцию...</option>
                <option value="__none__">Без папки</option>
                {availableSuites.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={bulkPriority}
                onChange={(e) => {
                  if (e.target.value) {
                    bulkMutation.mutate({ action: 'SET_PRIORITY', priority: e.target.value });
                    setBulkPriority('');
                  }
                }}
                className="px-2.5 py-1 bg-white dark:bg-[#1b1e24] border border-blue-300 dark:border-blue-700/60 rounded text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">Задать приоритет...</option>
                <option value="CRITICAL">Критический</option>
                <option value="HIGH">Высокий</option>
                <option value="MEDIUM">Средний</option>
                <option value="LOW">Низкий</option>
              </select>

              <select
                value={bulkStatus}
                onChange={(e) => {
                  if (e.target.value) {
                    bulkMutation.mutate({ action: 'SET_STATUS', status: e.target.value });
                    setBulkStatus('');
                  }
                }}
                className="px-2.5 py-1 bg-white dark:bg-[#1b1e24] border border-blue-300 dark:border-blue-700/60 rounded text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">Задать статус...</option>
                <option value="ACTIVE">Активный</option>
                <option value="READY">Готов</option>
                <option value="NOT_READY">Не готов</option>
                <option value="NEEDS_WORK">Требуется доработка</option>
                <option value="DRAFT">Черновик</option>
                <option value="DEPRECATED">Устаревший</option>
              </select>

              <button
                onClick={() => {
                  if (confirm(`Удалить ${selectedIds.length} выбранных тест-кейсов?`)) {
                    bulkMutation.mutate({ action: 'DELETE' });
                  }
                }}
                className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded text-xs font-medium transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Удалить
              </button>
            </div>
          </div>
        )}

        {/* Dense Test IT Data Table */}
        <div ref={scrollContainerRef} className="flex-1 overflow-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#181b20] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium text-[11px]">
              <tr>
                <th className="px-3 py-2.5 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {items.length > 0 && selectedIds.length === items.length ? (
                      <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                {visibleColumns.priority && (
                  <th
                    onClick={() => handleSort('priority')}
                    className="px-3 py-2.5 w-24 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                  >
                    Приоритет {sortBy === 'priority' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                  </th>
                )}
                {visibleColumns.type && <th className="px-3 py-2.5 w-20">Тип</th>}
                {visibleColumns.suite && <th className="px-3 py-2.5 w-36">Секция</th>}
                {visibleColumns.id && (
                  <th
                    onClick={() => handleSort('numericId')}
                    className="px-3 py-2.5 w-24 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                  >
                    ID {sortBy === 'numericId' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                  </th>
                )}
                {visibleColumns.title && (
                  <th
                    onClick={() => handleSort('title')}
                    className="px-3 py-2.5 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                  >
                    Название {sortBy === 'title' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                  </th>
                )}
                {visibleColumns.status && (
                  <th
                    onClick={() => handleSort('status')}
                    className="px-3 py-2.5 w-40 whitespace-nowrap cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                  >
                    Статус {sortBy === 'status' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                  </th>
                )}
                {visibleColumns.tags && <th className="px-3 py-2.5 w-36">Теги</th>}
                {visibleColumns.duration && <th className="px-3 py-2.5 w-24">Продолжит.</th>}
                {visibleColumns.createdAt && (
                  <th
                    onClick={() => handleSort('createdAt')}
                    className="px-3 py-2.5 w-28 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none"
                  >
                    Дата создания {sortBy === 'createdAt' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                  </th>
                )}
                {visibleColumns.author && <th className="px-3 py-2.5 w-36">Автор</th>}
                <th className="px-3 py-2.5 w-16 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {isLoading ? (
                <tr>
                  <td colSpan={visibleColCount} className="p-0">
                    <TableSkeleton rows={10} />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount} className="p-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FolderTree className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-medium text-slate-600 dark:text-slate-300">
                        В этом разделе нет тест-кейсов
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        {selectedSuiteId
                          ? `В секции «${selectedSuiteName}» пока нет кейсов. Нажмите «Создать», чтобы добавить первый.`
                          : 'В этом проекте ещё нет тест-кейсов. Нажмите «Создать», чтобы добавить первый кейс.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                groupedItems.map((group) => (
                  <React.Fragment key={group.label || 'all'}>
                    {group.label && (
                      <tr className="bg-slate-100/80 dark:bg-[#1b1e24]">
                        <td
                          colSpan={visibleColCount}
                          className="px-4 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {group.label} ({group.rows.length})
                        </td>
                      </tr>
                    )}
                    {group.rows.map((tc: any, idx: number) => {
                      const isSelected = selectedIds.includes(tc.id);
                      return (
                        <tr
                          key={tc.id}
                          draggable={caseViewMode !== 'trash'}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/test-case-id', tc.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          className={cn(
                            'hover:bg-slate-50 dark:hover:bg-[#1b1e24]/80 transition-colors group cursor-pointer',
                            isSelected && 'bg-blue-50/60 dark:bg-blue-950/20',
                          )}
                          onClick={() => openEditor(tc.id)}
                        >
                          <td
                            className="px-3 py-2 text-center"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectOne(tc.id);
                            }}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-slate-500" />
                            )}
                          </td>

                          {visibleColumns.priority && (
                            <td className="px-3 py-2">
                              <span
                                className={cn(
                                  'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold border uppercase leading-tight',
                                  getPriorityColor(tc.priority),
                                )}
                              >
                                {getPriorityLabel(tc.priority)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.type && (
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                {tc.workItemType === 'CHECKLIST' ? (
                                  <span title="Чек-лист" className="text-emerald-500">
                                    <ListChecks className="w-4 h-4" />
                                  </span>
                                ) : tc.isAutomated ? (
                                  <span title="Автотест" className="text-cyan-500">
                                    <Bot className="w-4 h-4" />
                                  </span>
                                ) : (
                                  <span title="Ручной тест" className="text-slate-400">
                                    <UserCheck className="w-4 h-4" />
                                  </span>
                                )}
                                {(tc.isShared || tc.workItemType === 'SHARED_STEP') && (
                                  <span title="Общие шаги" className="text-indigo-400">
                                    <Sparkles className="w-3.5 h-3.5" />
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {visibleColumns.suite && (
                            <td className="px-3 py-2">
                              {tc.suite ? (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedSuiteId(tc.suite.id);
                                    setSelectedSuiteName(tc.suite.name);
                                  }}
                                  className="text-slate-700 dark:text-slate-300 hover:text-blue-500 truncate block max-w-[130px]"
                                  title={tc.suite.name}
                                >
                                  {tc.suite.name}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-600">Общие</span>
                              )}
                            </td>
                          )}

                          {visibleColumns.id && (
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {tc.numericId
                                ? String(tc.numericId).padStart(6, '0')
                                : String(100001 + idx)}
                            </td>
                          )}

                          {visibleColumns.title && (
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFavoriteMutation.mutate({ id: tc.id, isFavorite: !tc.isFavorite });
                                  }}
                                  title={tc.isFavorite ? 'Убрать из избранного' : 'В избранное'}
                                  className="text-slate-300 dark:text-slate-600 hover:text-amber-400 shrink-0"
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${
                                      tc.isFavorite ? 'fill-amber-400 text-amber-400' : ''
                                    }`}
                                  />
                                </button>
                                <div className="font-medium text-slate-900 dark:text-slate-200 group-hover:text-blue-500 transition-colors">
                                  {tc.title}
                                </div>
                              </div>
                            </td>
                          )}

                          {visibleColumns.status && (
                            <td className="px-3 py-2">
                              <span
                                className={cn(
                                  'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold border leading-tight',
                                  getStatusColor(tc.status),
                                )}
                              >
                                {getStatusLabel(tc.status)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.tags && (
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap gap-1">
                                {tc.tags?.map((tag: any) => (
                                  <span
                                    key={tag.id}
                                    className="px-1.5 py-0.2 rounded text-[10px] border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1b1e24] dark:text-slate-300 flex items-center gap-1"
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: tag.color || '#3B82F6' }}
                                    />
                                    {tag.name}
                                  </span>
                                ))}
                              </div>
                            </td>
                          )}

                          {visibleColumns.duration && (
                            <td className="px-3 py-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {tc.duration || '—'}
                            </td>
                          )}

                          {visibleColumns.createdAt && (
                            <td className="px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDate(tc.createdAt)}
                            </td>
                          )}

                          {visibleColumns.author && (
                            <td className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                              {tc.author?.name || '—'}
                            </td>
                          )}

                          <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {caseViewMode === 'trash' ? (
                                <>
                                  <button
                                    onClick={() => restoreMutation.mutate(tc.id)}
                                    title="Восстановить"
                                    className="p-1 rounded text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (confirm(`Удалить тест-кейс «${tc.title}» навсегда?`)) {
                                        permanentDeleteMutation.mutate(tc.id);
                                      }
                                    }}
                                    title="Удалить навсегда"
                                    className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => openEditor(tc.id)}
                                    title="Редактировать"
                                    className="p-1 rounded text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <FileEdit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (confirm(`Переместить тест-кейс «${tc.title}» в корзину?`)) {
                                        deleteMutation.mutate(tc.id);
                                      }
                                    }}
                                    title="В корзину"
                                    className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>

          {/* Infinite Scroll Sentinel */}
          <div ref={loadMoreRef} className="py-3 flex items-center justify-center">
            {isFetchingNextPage && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                <span>Загрузка тест-кейсов...</span>
              </div>
            )}
          </div>
        </div>

        {/* Status Footer */}
        <div className="px-4 py-2 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#111318] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <div>
            Загружено <span className="text-slate-900 dark:text-slate-200 font-semibold">{items.length}</span> из{' '}
            <span className="text-slate-900 dark:text-slate-200 font-semibold">{pagination.total}</span>
          </div>

          <div className="flex items-center gap-2">
            {isFetchingNextPage ? (
              <span className="inline-flex items-center gap-1.5 text-blue-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Подгружаем...
              </span>
            ) : hasNextPage ? (
              <button
                type="button"
                onClick={() => fetchNextPage()}
                className="px-2.5 py-1 rounded bg-white dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer transition-colors"
              >
                Загрузить ещё
              </button>
            ) : items.length > 0 ? (
              <span className="text-[11px] text-slate-400">Все тест-кейсы загружены</span>
            ) : null}

            {items.length > PAGE_SIZE && (
              <button
                type="button"
                onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white dark:bg-[#1b1e24] border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-600 dark:text-slate-300 text-[11px] cursor-pointer transition-colors"
                title="Прокрутить наверх"
              >
                <ArrowUp className="w-3 h-3" />
                Наверх
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Slide-Over Filter Drawer */}
      <FilterDrawer
        isOpen={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        filters={{
          search,
          priority: priorityFilter,
          status: statusFilter,
          workItemType: workItemTypeFilter,
          isAutomated: automationFilter,
          isShared: sharedFilter,
          tagId: tagFilter,
          suiteId: selectedSuiteId,
          withoutLinks: withoutLinksFilter,
        }}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
        tags={tags}
        suites={availableSuites}
      />

      {currentProject?.id && (
        <ImportExportModal
          isOpen={isImportExportOpen}
          onClose={() => setIsImportExportOpen(false)}
          projectId={currentProject.id}
          defaultSuiteId={selectedSuiteId}
          currentCases={items}
        />
      )}
    </div>
  );
};
