import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  SlidersHorizontal,
  Trash2,
  Edit3,
  Star,
  X,
  Check,
  Grid,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { useToast } from '../ui/Toast';

interface ConfigurationItem {
  id: string;
  name: string;
  description?: string;
  isDefault: boolean;
  capabilities?: Record<string, string>;
  createdAt: string;
}

export const ConfigurationsView: React.FC = () => {
  const { currentProject } = useAppStore();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [viewTab, setViewTab] = useState<'configs' | 'parameters'>('configs');
  const [paramName, setParamName] = useState('');
  const [paramValues, setParamValues] = useState('');
  const [selectedParamIds, setSelectedParamIds] = useState<string[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<ConfigurationItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [capRows, setCapRows] = useState<Array<{ key: string; value: string }>>([
    { key: 'OS', value: '' },
    { key: 'Browser', value: '' },
  ]);

  const { data: configs = [], isLoading } = useQuery<ConfigurationItem[]>({
    queryKey: ['configurations', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      const res = await api.get(`/projects/${currentProject.id}/configurations`);
      return res.data;
    },
    enabled: !!currentProject?.id,
  });

  const openCreate = () => {
    setEditingConfig(null);
    setName('');
    setDescription('');
    setIsDefault(configs.length === 0);
    setCapRows([
      { key: 'OS', value: '' },
      { key: 'Browser', value: '' },
    ]);
    setIsModalOpen(true);
  };

  const openEdit = (cfg: ConfigurationItem) => {
    setEditingConfig(cfg);
    setName(cfg.name);
    setDescription(cfg.description || '');
    setIsDefault(cfg.isDefault);
    const entries = Object.entries(cfg.capabilities || {});
    setCapRows(
      entries.length > 0
        ? entries.map(([key, value]) => ({ key, value: String(value) }))
        : [{ key: '', value: '' }],
    );
    setIsModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) throw new Error('Проект не выбран');
      if (!name.trim()) throw new Error('Введите название конфигурации');
      const capabilities: Record<string, string> = {};
      capRows.forEach((r) => {
        if (r.key.trim() && r.value.trim()) {
          capabilities[r.key.trim()] = r.value.trim();
        }
      });
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        isDefault,
        capabilities,
      };
      if (editingConfig) {
        return api.patch(
          `/projects/${currentProject.id}/configurations/${editingConfig.id}`,
          payload,
        );
      }
      return api.post(`/projects/${currentProject.id}/configurations`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['configurations', currentProject?.id] });
      toast.success(
        editingConfig ? 'Конфигурация обновлена' : 'Конфигурация создана',
        name.trim(),
      );
      setIsModalOpen(false);
    },
    onError: (err: any) => {
      toast.error('Ошибка', err.response?.data?.message || err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/configurations/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['configurations', currentProject?.id] });
      toast.success('Удалено', 'Конфигурация удалена');
    },
  });

  const { data: parameters = [] } = useQuery<Array<{ id: string; name: string; values: string[] }>>({
    queryKey: ['project-parameters', currentProject?.id],
    queryFn: async () => {
      if (!currentProject?.id) return [];
      return (await api.get(`/projects/${currentProject.id}/configurations/parameters`)).data;
    },
    enabled: !!currentProject?.id,
  });

  const createParamMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      const values = paramValues
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      return api.post(`/projects/${currentProject.id}/configurations/parameters`, {
        name: paramName.trim(),
        values,
      });
    },
    onSuccess: () => {
      setParamName('');
      setParamValues('');
      queryClient.invalidateQueries({ queryKey: ['project-parameters', currentProject?.id] });
      toast.success('Параметр добавлен');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  const deleteParamMutation = useMutation({
    mutationFn: async (paramId: string) => {
      if (!currentProject?.id) return;
      return api.delete(`/projects/${currentProject.id}/configurations/parameters/${paramId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-parameters', currentProject?.id] });
      toast.success('Параметр удалён');
    },
  });

  const generateMatrixMutation = useMutation({
    mutationFn: async () => {
      if (!currentProject?.id) return;
      return (
        await api.post(`/projects/${currentProject.id}/configurations/generate-matrix`, {
          parameterIds: selectedParamIds,
        })
      ).data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['configurations', currentProject?.id] });
      toast.success('Матрица сгенерирована', `Создано новых конфигураций: ${res?.createdCount ?? 0}`);
      setViewTab('configs');
    },
    onError: (err: any) => toast.error('Ошибка', err.response?.data?.message || err.message),
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-[#0b0e14] overflow-hidden">
      {/* Toolbar */}
      <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111318]">
        <div className="flex items-center justify-between pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-indigo-500" />
              Конфигурации и параметры проекта
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Окружения, ОС и браузеры для генерации точек тестирования в тест-планах
            </p>
          </div>
          {viewTab === 'configs' && (
            <button
              onClick={openCreate}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Создать конфигурацию
            </button>
          )}
        </div>
        <div className="flex gap-4">
          <button
            onClick={() => setViewTab('configs')}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors ${
              viewTab === 'configs'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Конфигурации ({configs.length})
          </button>
          <button
            onClick={() => setViewTab('parameters')}
            className={`pb-2.5 text-xs font-medium border-b-2 flex items-center gap-1.5 transition-colors ${
              viewTab === 'parameters'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Библиотека параметров и матрица ({parameters.length})
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {viewTab === 'parameters' ? (
          <div className="max-w-4xl space-y-5">
            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Добавить глобальный параметр (доступен в шагах через %param% и для матрицы конфигураций)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Имя параметра</label>
                  <input
                    value={paramName}
                    onChange={(e) => setParamName(e.target.value)}
                    placeholder="Например, OS или Browser"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex gap-2">
                  <div className="flex-1">
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Значения (через запятую)
                    </label>
                    <input
                      value={paramValues}
                      onChange={(e) => setParamValues(e.target.value)}
                      placeholder="Windows 11, macOS, Linux"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs"
                    />
                  </div>
                  <button
                    onClick={() => createParamMutation.mutate()}
                    disabled={!paramName.trim() || !paramValues.trim() || createParamMutation.isPending}
                    className="self-end px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium"
                  >
                    Добавить
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111318] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Параметры проекта (отметьте нужные для генерации матрицы)
                </div>
                <button
                  onClick={() => generateMatrixMutation.mutate()}
                  disabled={selectedParamIds.length === 0 || generateMatrixMutation.isPending}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Сгенерировать матрицу конфигураций
                </button>
              </div>

              {parameters.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Параметров пока нет. Добавьте, например, OS и Browser.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {parameters.map((p) => {
                    const checked = selectedParamIds.includes(p.id);
                    return (
                      <div key={p.id} className="flex items-center justify-between py-2.5 gap-3 text-xs">
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedParamIds((prev) =>
                                checked ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                              )
                            }
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            %{p.name}%
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {p.values.map((v) => (
                              <span
                                key={v}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]"
                              >
                                {v}
                              </span>
                            ))}
                          </div>
                        </label>
                        <button
                          onClick={() => deleteParamMutation.mutate(p.id)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : isLoading ? (
          <div className="text-xs text-slate-500">Загрузка конфигураций...</div>
        ) : configs.length === 0 ? (
          <div className="border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-12 text-center bg-white/50 dark:bg-[#111318]/50">
            <SlidersHorizontal className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Конфигураций пока нет
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Создайте конфигурации (например, Chrome / Windows 11, Safari / iOS), чтобы запускать тест-планы на разных окружениях.
            </p>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Добавить первую конфигурацию
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {configs.map((cfg) => {
              const caps = Object.entries(cfg.capabilities || {});
              return (
                <div
                  key={cfg.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] p-4 flex flex-col justify-between hover:border-indigo-500/40 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {cfg.name}
                        </span>
                        {cfg.isDefault && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            По умолчанию
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(cfg)}
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-200"
                          title="Редактировать"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Удалить конфигурацию «${cfg.name}»?`)) {
                              deleteMutation.mutate(cfg.id);
                            }
                          }}
                          className="p-1.5 rounded hover:bg-rose-500/10 text-slate-400 hover:text-rose-400"
                          title="Удалить"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {cfg.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        {cfg.description}
                      </p>
                    )}

                    {caps.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {caps.map(([k, v]) => (
                          <span
                            key={k}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60"
                          >
                            <span className="text-slate-400">{k}:</span>
                            <span className="font-medium">{String(v)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editingConfig ? 'Редактировать конфигурацию' : 'Новая конфигурация'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Название *
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например: Chrome / Windows 11"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Описание
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Краткое описание окружения"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-400">
                    Параметры (Capabilities)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCapRows([...capRows, { key: '', value: '' }])}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300"
                  >
                    + Добавить параметр
                  </button>
                </div>
                <div className="space-y-2">
                  {capRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        value={row.key}
                        onChange={(e) => {
                          const next = [...capRows];
                          next[idx].key = e.target.value;
                          setCapRows(next);
                        }}
                        placeholder="Ключ (напр. OS)"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        value={row.value}
                        onChange={(e) => {
                          const next = [...capRows];
                          next[idx].value = e.target.value;
                          setCapRows(next);
                        }}
                        placeholder="Значение (напр. Windows 11)"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setCapRows(capRows.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                />
                <span className="text-xs text-slate-300">
                  Использовать как конфигурацию по умолчанию
                </span>
              </label>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Отмена
              </button>
              <button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
