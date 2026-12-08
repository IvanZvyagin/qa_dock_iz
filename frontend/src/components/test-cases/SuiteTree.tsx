import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Folder,
  Layers,
  Plus,
  Trash2,
  Edit2,
  Search,
  Inbox,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  X,
  Star,
} from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { TreeSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';
import { useAppStore } from '../../store/useAppStore';

export interface TestSuiteItem {
  id: string;
  name: string;
  description?: string;
  parentId?: string | null;
  totalCasesCount?: number;
  _count?: {
    testCases: number;
  };
}

interface SuiteTreeProps {
  projectId: string;
  selectedSuiteId: string | null; // null = all, 'root' = unassigned, or specific suite id
  onSelectSuite: (suiteId: string | null, suiteName?: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const SuiteTree: React.FC<SuiteTreeProps> = ({
  projectId,
  selectedSuiteId,
  onSelectSuite,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { caseViewMode, setCaseViewMode } = useAppStore();

  const [search, setSearch] = useState('');
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingSuiteId, setEditingSuiteId] = useState<string | null>(null);
  const [suiteName, setSuiteName] = useState('');
  const [suiteDesc, setSuiteDesc] = useState('');
  const [suiteParentId, setSuiteParentId] = useState<string | null>(null);
  const [expandedSuiteIds, setExpandedSuiteIds] = useState<string[]>([]);
  const [activeMenuSuiteId, setActiveMenuSuiteId] = useState<string | null>(null);
  const initializedProjectRef = useRef<string | null>(null);

  // Fetch Suites
  const { data, isLoading } = useQuery<{
    suites: TestSuiteItem[];
    counts: { total: number; unassigned: number };
  }>({
    queryKey: ['test-suites', projectId],
    queryFn: async () => {
      if (!projectId) return { suites: [], counts: { total: 0, unassigned: 0 } };
      const res = await api.get(`/projects/${projectId}/suites`);
      return res.data;
    },
    enabled: !!projectId,
  });

  const suites = data?.suites || [];
  const counts = data?.counts || { total: 0, unassigned: 0 };

  // Build maps for children, parent lookup, and accurate recursive case counts
  const { childrenMap, suiteById, recursiveCountMap } = useMemo(() => {
    const byId = new Map<string, TestSuiteItem>();
    const kids = new Map<string, TestSuiteItem[]>();

    for (const s of suites) {
      byId.set(s.id, s);
      const key = s.parentId || 'ROOT';
      const arr = kids.get(key) || [];
      arr.push(s);
      kids.set(key, arr);
    }

    const totalMap = new Map<string, number>();
    const calcTotal = (id: string, visited = new Set<string>()): number => {
      if (totalMap.has(id)) return totalMap.get(id)!;
      if (visited.has(id)) return 0;
      visited.add(id);

      const node = byId.get(id);
      if (!node) return 0;
      if (typeof node.totalCasesCount === 'number') {
        totalMap.set(id, node.totalCasesCount);
        return node.totalCasesCount;
      }
      let sum = node._count?.testCases || 0;
      for (const child of kids.get(id) || []) {
        sum += calcTotal(child.id, visited);
      }
      totalMap.set(id, sum);
      return sum;
    };

    for (const s of suites) calcTotal(s.id);

    return { childrenMap: kids, suiteById: byId, recursiveCountMap: totalMap };
  }, [suites]);

  // Auto-expand root and first-level folders on initial project load so hierarchy is visible immediately
  useEffect(() => {
    if (!projectId || suites.length === 0) return;
    if (initializedProjectRef.current === projectId) return;
    initializedProjectRef.current = projectId;

    const toExpand: string[] = [];
    for (const s of suites) {
      const hasKids = (childrenMap.get(s.id) || []).length > 0;
      if (hasKids && (!s.parentId || !suiteById.get(s.parentId)?.parentId)) {
        toExpand.push(s.id);
      }
    }
    setExpandedSuiteIds(toExpand);
  }, [projectId, suites, childrenMap, suiteById]);

  // Close context menu on outside click
  useEffect(() => {
    if (!activeMenuSuiteId) return;
    const onClick = () => setActiveMenuSuiteId(null);
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [activeMenuSuiteId]);

  const moveCaseToSuite = async (caseId: string, targetSuiteId: string | null) => {
    try {
      await api.patch(`/projects/${projectId}/test-cases/${caseId}`, { suiteId: targetSuiteId });
      queryClient.invalidateQueries({ queryKey: ['test-cases', projectId] });
      queryClient.invalidateQueries({ queryKey: ['test-suites', projectId] });
      toast.success('Тест-кейс перемещён');
    } catch (err: any) {
      toast.error('Ошибка перемещения', err.response?.data?.message || err.message);
    }
  };

  const moveSuiteToParent = async (suiteId: string, targetParentId: string | null) => {
    if (suiteId === targetParentId) return;
    try {
      await api.patch(`/projects/${projectId}/suites/${suiteId}`, { parentId: targetParentId });
      queryClient.invalidateQueries({ queryKey: ['test-suites', projectId] });
      queryClient.invalidateQueries({ queryKey: ['test-cases', projectId] });
      if (targetParentId && !expandedSuiteIds.includes(targetParentId)) {
        setExpandedSuiteIds((prev) => [...prev, targetParentId]);
      }
      toast.success('Секция перемещена');
    } catch (err: any) {
      toast.error('Ошибка перемещения секции', err.response?.data?.message || err.message);
    }
  };

  // Create Suite Mutation
  const createMutation = useMutation({
    mutationFn: async (payload: { name: string; description?: string; parentId?: string | null }) => {
      return api.post(`/projects/${projectId}/suites`, payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['test-suites', projectId] });
      if (suiteParentId && !expandedSuiteIds.includes(suiteParentId)) {
        setExpandedSuiteIds((prev) => [...prev, suiteParentId]);
      }
      toast.success('Тест-сьют создан', `Папка «${res.data.name}» успешно добавлена`);
      setIsModalOpen(false);
      setSuiteName('');
      setSuiteDesc('');
      setSuiteParentId(null);
    },
    onError: (err: any) => {
      toast.error('Ошибка создания сьюта', err.response?.data?.message || err.message);
    },
  });

  // Edit Suite Mutation
  const editMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: { name: string; description?: string; parentId?: string | null };
    }) => {
      return api.patch(`/projects/${projectId}/suites/${id}`, payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['test-suites', projectId] });
      queryClient.invalidateQueries({ queryKey: ['test-cases', projectId] });
      toast.success('Сьют обновлён', `Изменения в «${res.data.name}» сохранены`);
      setIsModalOpen(false);
      setSuiteName('');
      setSuiteDesc('');
      setSuiteParentId(null);
      setEditingSuiteId(null);
    },
    onError: (err: any) => {
      toast.error('Ошибка сохранения сьюта', err.response?.data?.message || err.message);
    },
  });

  // Delete Suite Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.delete(`/projects/${projectId}/suites/${id}`);
    },
    onSuccess: (_res, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['test-suites', projectId] });
      queryClient.invalidateQueries({ queryKey: ['test-cases', projectId] });
      toast.success('Сьют удалён', 'Тест-кейсы перенесены в общий список');
      if (selectedSuiteId === deletedId) {
        onSelectSuite(null, 'Все тест-кейсы');
      }
      setActiveMenuSuiteId(null);
    },
    onError: (err: any) => {
      toast.error('Ошибка удаления', err.response?.data?.message || err.message);
    },
  });

  const handleOpenCreate = (parentId?: string | null) => {
    setModalMode('create');
    setEditingSuiteId(null);
    setSuiteName('');
    setSuiteDesc('');
    setSuiteParentId(parentId || null);
    setIsModalOpen(true);
    setActiveMenuSuiteId(null);
  };

  const handleOpenEdit = (suite: TestSuiteItem) => {
    setModalMode('edit');
    setEditingSuiteId(suite.id);
    setSuiteName(suite.name);
    setSuiteDesc(suite.description || '');
    setSuiteParentId(suite.parentId || null);
    setIsModalOpen(true);
    setActiveMenuSuiteId(null);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suiteName.trim()) return;

    if (modalMode === 'create') {
      createMutation.mutate({
        name: suiteName.trim(),
        description: suiteDesc.trim() || undefined,
        parentId: suiteParentId,
      });
    } else if (editingSuiteId) {
      editMutation.mutate({
        id: editingSuiteId,
        payload: {
          name: suiteName.trim(),
          description: suiteDesc.trim() || undefined,
          parentId: suiteParentId,
        },
      });
    }
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedSuiteIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  // Nested-aware search: keep matching suites AND all their ancestors (and expand ancestors while searching)
  const { visibleSuiteIds, searchExpandedIds } = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return { visibleSuiteIds: null as Set<string> | null, searchExpandedIds: new Set<string>() };
    }
    const visible = new Set<string>();
    const expand = new Set<string>();

    const addDescendants = (id: string) => {
      for (const child of childrenMap.get(id) || []) {
        if (!visible.has(child.id)) {
          visible.add(child.id);
          addDescendants(child.id);
        }
      }
    };

    for (const s of suites) {
      if (s.name.toLowerCase().includes(q)) {
        visible.add(s.id);
        addDescendants(s.id);
        let curParent = s.parentId;
        const guard = new Set<string>();
        while (curParent && !guard.has(curParent)) {
          guard.add(curParent);
          visible.add(curParent);
          expand.add(curParent);
          curParent = suiteById.get(curParent)?.parentId || null;
        }
      }
    }
    return { visibleSuiteIds: visible, searchExpandedIds: expand };
  }, [search, suites, childrenMap, suiteById]);

  // Exclude self and descendants from parent selector when editing a suite
  const excludedParentIds = useMemo(() => {
    const set = new Set<string>();
    if (modalMode !== 'edit' || !editingSuiteId) return set;
    const walk = (id: string) => {
      set.add(id);
      for (const c of childrenMap.get(id) || []) {
        if (!set.has(c.id)) walk(c.id);
      }
    };
    walk(editingSuiteId);
    return set;
  }, [modalMode, editingSuiteId, childrenMap]);

  const getVisibleChildren = (parentKey: string): TestSuiteItem[] => {
    const list = childrenMap.get(parentKey) || [];
    if (!visibleSuiteIds) return list;
    return list.filter((s) => visibleSuiteIds.has(s.id));
  };

  const rootSuites = getVisibleChildren('ROOT');

  if (isCollapsed) {
    return (
      <div className="w-11 h-full border-r border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-[#111318] p-2 flex flex-col items-center gap-3 shrink-0 transition-all duration-200">
        <button
          onClick={onToggleCollapse}
          title="Развернуть дерево секций"
          className="p-1.5 rounded-md text-slate-500 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Folder className="w-4 h-4" />
        </button>
        <button
          onClick={() => onSelectSuite(null, 'Все тест-кейсы')}
          title={`Все кейсы (${counts.total})`}
          className={cn(
            'p-1.5 rounded-md text-xs transition-colors',
            selectedSuiteId === null
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-600/20 dark:text-blue-400 font-bold'
              : 'text-slate-400 hover:text-slate-600',
          )}
        >
          <Layers className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="w-full h-full border-r border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-[#111318] flex flex-col shrink-0 overflow-hidden transition-colors">
      {/* Search & Create Header (Test IT style) */}
      <div className="p-2.5 border-b border-slate-200/80 dark:border-slate-800/80 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-xs text-slate-800 dark:text-slate-200">
            <Folder className="w-3.5 h-3.5 text-blue-500" />
            <span>Секции</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => handleOpenCreate(null)}
              title="Создать новую секцию"
              className="flex items-center gap-1 px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-600 dark:bg-blue-600/15 dark:hover:bg-blue-600/25 dark:text-blue-400 text-[11px] font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Папка</span>
            </button>
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                title="Свернуть дерево"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Поиск по имени"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-[#181b22] border border-slate-200/80 dark:border-slate-700/70 text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Tree Nodes List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5 text-xs">
        {isLoading ? (
          <TreeSkeleton count={5} />
        ) : (
          <>
            {/* "All Test Cases" root node */}
            <button
              onClick={() => {
                setCaseViewMode('all');
                onSelectSuite(null, 'Все тест-кейсы');
              }}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left transition-colors group',
                caseViewMode === 'all' && selectedSuiteId === null
                  ? 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-950/40 dark:text-indigo-300'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50',
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <Layers className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate">Все тест-кейсы</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                {counts.total}
              </span>
            </button>

            {/* "Unassigned" node (drop target -> suiteId: null / move suite to root) */}
            <button
              onClick={() => {
                setCaseViewMode('all');
                onSelectSuite('root', 'Без папки');
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverTarget('root');
              }}
              onDragLeave={() => setDragOverTarget(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverTarget(null);
                const draggedSuiteId = e.dataTransfer.getData('text/test-suite-id');
                if (draggedSuiteId) {
                  moveSuiteToParent(draggedSuiteId, null);
                  return;
                }
                const caseId = e.dataTransfer.getData('text/test-case-id');
                if (caseId) moveCaseToSuite(caseId, null);
              }}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left transition-colors group',
                dragOverTarget === 'root'
                  ? 'ring-2 ring-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                  : caseViewMode === 'all' && selectedSuiteId === 'root'
                  ? 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-950/40 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50',
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <Inbox className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">Без папки</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                {counts.unassigned}
              </span>
            </button>

            {/* Favorites */}
            <button
              onClick={() => setCaseViewMode('favorites')}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left transition-colors group',
                caseViewMode === 'favorites'
                  ? 'bg-amber-50 text-amber-700 font-semibold dark:bg-amber-950/30 dark:text-amber-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50',
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <Star className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Избранное</span>
              </div>
            </button>

            {/* Trash */}
            <button
              onClick={() => setCaseViewMode('trash')}
              className={cn(
                'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left transition-colors group',
                caseViewMode === 'trash'
                  ? 'bg-rose-50 text-rose-700 font-semibold dark:bg-rose-950/30 dark:text-rose-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50',
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="truncate">Корзина</span>
              </div>
            </button>

            <div className="pt-2 pb-1 px-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Структура секций</span>
              {suites.some((s) => (childrenMap.get(s.id) || []).length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    const parentIds = suites
                      .filter((s) => (childrenMap.get(s.id) || []).length > 0)
                      .map((s) => s.id);
                    setExpandedSuiteIds((prev) =>
                      prev.length >= parentIds.length ? [] : parentIds,
                    );
                  }}
                  className="normal-case font-normal text-[10px] text-slate-400 hover:text-indigo-400 cursor-pointer"
                >
                  {expandedSuiteIds.length > 0 ? 'Свернуть все' : 'Развернуть все'}
                </button>
              )}
            </div>

            {/* Recursive Test IT-style Section Tree */}
            {rootSuites.length === 0 ? (
              <div className="p-4 text-center text-[11px] text-slate-400 italic">
                {search ? 'Секции не найдены' : 'Секций пока нет. Нажмите «+ Папка», чтобы сгруппировать тесты.'}
              </div>
            ) : (
              (() => {
                const renderSuiteNode = (
                  suite: TestSuiteItem,
                  depth: number,
                  pathPrefix: string,
                ): React.ReactNode => {
                  const isSelected = caseViewMode === 'all' && selectedSuiteId === suite.id;
                  const children = getVisibleChildren(suite.id);
                  const hasChildren = (childrenMap.get(suite.id) || []).length > 0;
                  const isExpanded =
                    expandedSuiteIds.includes(suite.id) || searchExpandedIds.has(suite.id);
                  const fullPath = pathPrefix ? `${pathPrefix} / ${suite.name}` : suite.name;
                  const directCount = suite._count?.testCases || 0;
                  const totalCount = recursiveCountMap.get(suite.id) ?? directCount;

                  return (
                    <div key={suite.id} className="select-none">
                      <div
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.setData('text/test-suite-id', suite.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={() => {
                          setCaseViewMode('all');
                          onSelectSuite(suite.id, fullPath);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverTarget(suite.id);
                        }}
                        onDragLeave={() => setDragOverTarget(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverTarget(null);
                          const draggedSuiteId = e.dataTransfer.getData('text/test-suite-id');
                          if (draggedSuiteId && draggedSuiteId !== suite.id) {
                            moveSuiteToParent(draggedSuiteId, suite.id);
                            return;
                          }
                          const caseId = e.dataTransfer.getData('text/test-case-id');
                          if (caseId) moveCaseToSuite(caseId, suite.id);
                        }}
                        className={cn(
                          'flex items-center justify-between gap-1 px-2 py-1.5 rounded-md cursor-pointer transition-colors group relative',
                          dragOverTarget === suite.id
                            ? 'ring-2 ring-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                            : isSelected
                            ? 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-500/15 dark:text-indigo-200'
                            : depth === 0
                            ? 'text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50',
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {hasChildren ? (
                            <button
                              type="button"
                              onClick={(e) => toggleExpand(suite.id, e)}
                              className="w-4 h-4 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 h-4 flex items-center justify-center shrink-0">
                              <span
                                className={cn(
                                  'w-1.5 h-1.5 rounded-full transition-colors',
                                  isSelected
                                    ? 'bg-indigo-500'
                                    : 'bg-slate-400/70 dark:bg-slate-500',
                                )}
                              />
                            </span>
                          )}

                          <span className="truncate leading-snug" title={suite.name}>
                            {suite.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {/* Hover quick actions like Test IT: ... and + */}
                          <div className="hidden group-hover:flex items-center gap-0.5 mr-0.5">
                            <button
                              type="button"
                              title="Действия"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuSuiteId(activeMenuSuiteId === suite.id ? null : suite.id);
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Добавить подсекцию"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCreate(suite.id);
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Accurate recursive counter (direct + all nested subfolders) */}
                          {totalCount > 0 && (
                            <span
                              title={
                                hasChildren
                                  ? `В этой секции: ${directCount}, всего с вложенными: ${totalCount}`
                                  : `Тест-кейсов: ${totalCount}`
                              }
                              className={cn(
                                'text-[11px] font-mono tabular-nums px-1',
                                isSelected
                                  ? 'text-indigo-600 dark:text-indigo-300'
                                  : 'text-slate-400 dark:text-slate-500',
                              )}
                            >
                              {totalCount}
                            </span>
                          )}
                        </div>

                        {activeMenuSuiteId === suite.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-1 top-full mt-1 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl z-50 py-1"
                          >
                            <button
                              onClick={() => handleOpenCreate(suite.id)}
                              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Plus className="w-3 h-3" /> Подсекция
                            </button>
                            <button
                              onClick={() => handleOpenEdit(suite)}
                              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit2 className="w-3 h-3" /> Изменить
                            </button>
                            <button
                              onClick={() => {
                                if (
                                  confirm(
                                    `Удалить секцию «${suite.name}»? Тест-кейсы не удалятся, а перейдут в общий список.`,
                                  )
                                ) {
                                  deleteMutation.mutate(suite.id);
                                }
                              }}
                              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="w-3 h-3" /> Удалить
                            </button>
                          </div>
                        )}
                      </div>

                      {hasChildren && isExpanded && children.length > 0 && (
                        <div className="ml-3.5 pl-2 border-l border-slate-200/80 dark:border-slate-800/80 space-y-0.5 mt-0.5">
                          {children.map((child) => renderSuiteNode(child, depth + 1, fullPath))}
                        </div>
                      )}
                    </div>
                  );
                };

                return rootSuites.map((suite) => renderSuiteNode(suite, 0, ''));
              })()
            )}
          </>
        )}
      </div>

      {/* Modal: Create / Edit Suite */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0c101c] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                {modalMode === 'create' ? 'Новая секция' : 'Редактировать секцию'}
              </h4>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Название секции <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="например, Авторизация или Ролевая модель"
                  value={suiteName}
                  onChange={(e) => setSuiteName(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Родительская секция
                </label>
                <select
                  value={suiteParentId || ''}
                  onChange={(e) => setSuiteParentId(e.target.value || null)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Корневой уровень</option>
                  {suites
                    .filter((s) => !excludedParentIds.has(s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                  Описание (опционально)
                </label>
                <textarea
                  rows={2}
                  placeholder="Область тестирования данного раздела..."
                  value={suiteDesc}
                  onChange={(e) => setSuiteDesc(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={!suiteName.trim() || createMutation.isPending || editMutation.isPending}
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-2xs disabled:opacity-50"
                >
                  {createMutation.isPending || editMutation.isPending ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
