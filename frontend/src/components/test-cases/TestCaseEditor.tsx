import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  GripVertical,
  Bot,
  Tag as TagIcon,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Unlink,
  AlertCircle,
  Copy,
  FileText,
  Link2,
  History,
  Paperclip,
  Activity,
  ExternalLink,
  Download,
  Upload,
  Info,
  MessageSquare,
  Send,
  RotateCcw,
  GitCompare,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { api } from '../../lib/api';
import { cn, getPriorityLabel, getStatusLabel, getStatusColor } from '../../lib/utils';
import { SharedStepsModal, TestCaseItem } from './SharedStepsModal';
import { TestCaseVersionDiffModal } from './TestCaseVersionDiffModal';
import { useToast } from '../ui/Toast';

interface Step {
  id?: string;
  action: string;
  expectedResult: string;
  stepOrder: number;
  sharedTestCaseId?: string;
  sharedTestCase?: any;
}

interface SimpleStep {
  action: string;
  expectedResult: string;
}

interface CaseLink {
  id: string;
  type: 'Related' | 'Blocked by' | 'Defect' | 'Requirement';
  title: string;
  url: string;
}

interface CaseParameter {
  id: string;
  name: string;
  values: string;
}

interface CaseAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

type WorkItemType = 'TEST_CASE' | 'CHECKLIST' | 'SHARED_STEP';

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface TestCaseEditorProps {
  onSaved: () => void;
  defaultSuiteId?: string | null;
}

type TestCaseStatusType = 'DRAFT' | 'ACTIVE' | 'DEPRECATED' | 'READY' | 'NOT_READY' | 'NEEDS_WORK';

function parseConditionSteps(raw?: string | null): SimpleStep[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item: any) => ({
        action: String(item?.action ?? ''),
        expectedResult: String(item?.expectedResult ?? ''),
      }));
    }
  } catch {
    // fallback for legacy plain-text preconditions/postconditions
  }
  return [{ action: raw, expectedResult: '' }];
}

function serializeConditionSteps(list: SimpleStep[]): string | undefined {
  const valid = list.filter((s) => s.action.trim() || s.expectedResult.trim());
  if (valid.length === 0) return undefined;
  return JSON.stringify(
    valid.map((s) => ({
      action: s.action.trim(),
      expectedResult: s.expectedResult.trim(),
    })),
  );
}

export const TestCaseEditor: React.FC<TestCaseEditorProps> = ({ onSaved, defaultSuiteId }) => {
  const { currentProject, editingTestCaseId, closeEditor, setEditingTestCaseNumericId } = useAppStore();
  const toast = useToast();
  const [diffVersion, setDiffVersion] = useState<any | null>(null);
  const [isRestoringVersion, setIsRestoringVersion] = useState(false);

  const [activeSectionTab, setActiveSectionTab] = useState<
    'description' | 'results' | 'changes' | 'attachments' | 'links' | 'automation' | 'comments'
  >('description');
  const [customFields, setCustomFields] = useState<Record<string, any>>({});
  const [projectCustomFields, setProjectCustomFields] = useState<any[]>([]);
  const [projectParameters, setProjectParameters] = useState<Array<{ id: string; name: string; values: string[] }>>([]);
  const [projectMembers, setProjectMembers] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [isPreOpen, setIsPreOpen] = useState(true);
  const [isStepsOpen, setIsStepsOpen] = useState(true);
  const [isPostOpen, setIsPostOpen] = useState(true);
  const [isParamsOpen, setIsParamsOpen] = useState(true);

  const [numericId, setNumericId] = useState<number | null>(null);
  const [version, setVersion] = useState<number>(1);
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number>(1);
  const [isVersionDropdownOpen, setIsVersionDropdownOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [testResults, setTestResults] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<CaseAttachment[]>([]);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [links, setLinks] = useState<CaseLink[]>([]);
  const [newLinkType, setNewLinkType] = useState<CaseLink['type']>('Related');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [parameters, setParameters] = useState<CaseParameter[]>([]);
  const [workItemType, setWorkItemType] = useState<WorkItemType>('TEST_CASE');
  const [title, setTitle] = useState('');
  const [suiteId, setSuiteId] = useState<string>(defaultSuiteId || '');
  const [availableSuites, setAvailableSuites] = useState<{ id: string; name: string }[]>([]);
  const [description, setDescription] = useState('');
  const [preSteps, setPreSteps] = useState<SimpleStep[]>([]);
  const [postSteps, setPostSteps] = useState<SimpleStep[]>([]);
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [status, setStatus] = useState<TestCaseStatusType>('ACTIVE');
  const [duration, setDuration] = useState('10m');
  const [isAutomated, setIsAutomated] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [automationId, setAutomationId] = useState('');
  const [steps, setSteps] = useState<Step[]>([
    { action: 'Открыть целевую страницу в браузере', expectedResult: 'Страница успешно загрузилась без ошибок', stepOrder: 0 },
  ]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Shared Steps Modal state
  const [isSharedModalOpen, setIsSharedModalOpen] = useState(false);
  const [sharedModalMode, setSharedModalMode] = useState<'preconditions' | 'steps'>('steps');
  const [expandedSharedStepIndices, setExpandedSharedStepIndices] = useState<number[]>([]);

  // Load available tags and suites
  useEffect(() => {
    if (!currentProject?.id) return;
    api.get(`/projects/${currentProject.id}/tags`).then((res) => {
      setAvailableTags(res.data);
    }).catch(console.error);

    api.get(`/projects/${currentProject.id}/suites`).then((res) => {
      setAvailableSuites(res.data.suites || []);
    }).catch(console.error);
  }, [currentProject?.id]);

  // Load existing test case if editing
  useEffect(() => {
    if (editingTestCaseId && currentProject?.id) {
      setIsLoading(true);
      api
        .get(`/projects/${currentProject.id}/test-cases/${editingTestCaseId}`)
        .then((res) => {
          const tc = res.data;
          setNumericId(tc.numericId ?? null);
          setEditingTestCaseNumericId(tc.numericId ?? null);
          setVersion(tc.version ?? 1);
          setSelectedVersionNumber(tc.version ?? 1);
          setVersions(tc.versions || []);
          setTestResults(tc.testResults || []);
          setAttachments(tc.attachments || []);
          setLinks(Array.isArray(tc.links) ? tc.links : []);
          setParameters(Array.isArray(tc.parameters) ? tc.parameters : []);
          setWorkItemType(tc.workItemType || (tc.isShared ? 'SHARED_STEP' : 'TEST_CASE'));
          setTitle(tc.title || '');
          setSuiteId(tc.suiteId || '');
          setDescription(tc.description || '');
          setPreSteps(parseConditionSteps(tc.preConditions));
          setPostSteps(parseConditionSteps(tc.postConditions));
          setPriority(tc.priority || 'MEDIUM');
          setStatus(tc.status || 'ACTIVE');
          setDuration(tc.duration || '');
          setIsAutomated(tc.isAutomated || false);
          setIsShared(tc.isShared || false);
          setAutomationId(tc.automationId || '');
          setCustomFields(tc.customFields && typeof tc.customFields === 'object' ? tc.customFields : {});
          setSelectedTagIds((tc.tags || []).map((t: Tag) => t.id));
          if (tc.steps && tc.steps.length > 0) {
            setSteps(tc.steps);
          }
        })
        .catch(console.error)
        .finally(() => setIsLoading(false));

      api
        .get(`/projects/${currentProject.id}/test-cases/${editingTestCaseId}/comments`)
        .then((res) => setComments(res.data || []))
        .catch(() => setComments([]));
    }
  }, [editingTestCaseId, currentProject?.id]);

  useEffect(() => {
    if (!currentProject?.id) return;
    api
      .get(`/projects/${currentProject.id}/custom-fields`)
      .then((res) => setProjectCustomFields(res.data || []))
      .catch(() => setProjectCustomFields([]));
    api
      .get(`/projects/${currentProject.id}/members`)
      .then((res) => setProjectMembers(res.data || []))
      .catch(() => setProjectMembers([]));
    api
      .get(`/projects/${currentProject.id}/configurations/parameters`)
      .then((res) => setProjectParameters(res.data || []))
      .catch(() => setProjectParameters([]));
  }, [currentProject?.id]);

  const resetFormForNew = () => {
    setTitle('');
    setDescription('');
    setPreSteps([]);
    setPostSteps([]);
    setPriority('MEDIUM');
    setStatus('ACTIVE');
    setDuration('10m');
    setIsAutomated(false);
    setIsShared(false);
    setWorkItemType('TEST_CASE');
    setLinks([]);
    setParameters([]);
    setAttachments([]);
    setTestResults([]);
    setAutomationId('');
    setCustomFields({});
    setComments([]);
    setSelectedTagIds([]);
    setSteps([
      { action: 'Открыть целевую страницу в браузере', expectedResult: 'Страница успешно загрузилась без ошибок', stepOrder: 0 },
    ]);
    setSaveError(null);
  };

  // Preconditions / Postconditions step helpers
  const addConditionStep = (setter: React.Dispatch<React.SetStateAction<SimpleStep[]>>) => {
    setter((prev) => [...prev, { action: '', expectedResult: '' }]);
  };

  const updateConditionStep = (
    setter: React.Dispatch<React.SetStateAction<SimpleStep[]>>,
    index: number,
    field: 'action' | 'expectedResult',
    value: string,
  ) => {
    setter((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const cloneConditionStep = (
    setter: React.Dispatch<React.SetStateAction<SimpleStep[]>>,
    index: number,
  ) => {
    setter((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, { ...prev[index] });
      return next;
    });
  };

  const removeConditionStep = (
    setter: React.Dispatch<React.SetStateAction<SimpleStep[]>>,
    index: number,
  ) => {
    setter((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Main Steps actions
  const addStep = () => {
    setSteps([
      ...steps,
      { action: '', expectedResult: '', stepOrder: steps.length },
    ]);
  };

  const removeStep = (index: number) => {
    if (steps.length <= 1) return;
    const updated = steps.filter((_, idx) => idx !== index).map((s, idx) => ({ ...s, stepOrder: idx }));
    setSteps(updated);
  };

  const cloneStep = (index: number) => {
    const target = steps[index];
    const newStep = { ...target, id: undefined, stepOrder: index + 1 };
    const updated = [...steps];
    updated.splice(index + 1, 0, newStep);
    setSteps(updated.map((s, idx) => ({ ...s, stepOrder: idx })));
  };

  const updateStep = (index: number, field: 'action' | 'expectedResult', value: string) => {
    const updated = [...steps];
    updated[index] = { ...updated[index], [field]: value };
    setSteps(updated);
  };

  // Drag and drop steps reordering
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    const updated = [...steps];
    const draggedItem = updated[draggedIndex];
    updated.splice(draggedIndex, 1);
    updated.splice(index, 0, draggedItem);
    setDraggedIndex(index);
    setSteps(updated.map((s, idx) => ({ ...s, stepOrder: idx })));
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const toggleSharedStepExpand = (index: number) => {
    setExpandedSharedStepIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const unpackSharedStep = (index: number) => {
    const step = steps[index];
    const subSteps: Step[] = (step.sharedTestCase?.steps || []).map((s: any, idx: number) => ({
      action: s.action,
      expectedResult: s.expectedResult,
      stepOrder: index + idx,
    }));

    if (subSteps.length === 0) {
      updateStep(index, 'action', step.action.replace('⚡ [Общие шаги] ', ''));
      const updated = [...steps];
      delete updated[index].sharedTestCaseId;
      delete updated[index].sharedTestCase;
      setSteps(updated);
      return;
    }

    const updated = [...steps];
    updated.splice(index, 1, ...subSteps);
    setSteps(updated.map((s, idx) => ({ ...s, stepOrder: idx })));
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleCreateTag = async () => {
    if (!newTagName.trim() || !currentProject?.id) return;
    try {
      const res = await api.post(`/projects/${currentProject.id}/tags`, {
        name: newTagName.trim(),
        color: '#3B82F6',
      });
      setAvailableTags((prev) => [...prev, res.data]);
      setSelectedTagIds((prev) => [...prev, res.data.id]);
      setNewTagName('');
    } catch (err) {
      console.error('Failed to create tag', err);
    }
  };

  const handlePreconditionsInsert = (formattedText: string) => {
    setPreSteps((prev) => [...prev, { action: formattedText, expectedResult: '' }]);
  };

  const handleStepsInsert = (
    testCase: TestCaseItem,
    insertMode: 'clone_all_steps' | 'as_shared_step',
  ) => {
    if (insertMode === 'clone_all_steps') {
      const importedSteps: Step[] = (testCase.steps || []).map((s, idx) => ({
        action: s.action,
        expectedResult: s.expectedResult,
        stepOrder: steps.length + idx,
      }));
      if (importedSteps.length === 0) {
        importedSteps.push({
          action: `[Общие шаги] ${testCase.title}`,
          expectedResult: 'Все шаги модуля выполнены успешно',
          stepOrder: steps.length,
        });
      }
      setSteps((prev) => [...prev, ...importedSteps].map((s, idx) => ({ ...s, stepOrder: idx })));
    } else {
      const newStep: Step = {
        action: `⚡ [Общие шаги] ${testCase.title}`,
        expectedResult: `Все проверки кейса "${testCase.title}" пройдены успешно (${testCase.steps?.length || 0} шагов)`,
        stepOrder: steps.length,
        sharedTestCaseId: testCase.id,
        sharedTestCase: testCase,
      };
      setSteps((prev) => [...prev, newStep].map((s, idx) => ({ ...s, stepOrder: idx })));
      setExpandedSharedStepIndices((prev) => [...prev, steps.length]);
    }
  };

  const handleRestoreVersion = async (targetVersionNumber: number) => {
    if (!currentProject?.id || !editingTestCaseId) return;
    if (!confirm(`Восстановить тест-кейс к состоянию версии v${targetVersionNumber}? Текущее состояние сохранится в истории.`)) {
      return;
    }
    setIsRestoringVersion(true);
    try {
      await api.post(
        `/projects/${currentProject.id}/test-cases/${editingTestCaseId}/versions/${targetVersionNumber}/restore`,
      );
      const refreshed = await api.get(
        `/projects/${currentProject.id}/test-cases/${editingTestCaseId}`,
      );
      const tc = refreshed.data;
      setVersion(tc.version ?? 1);
      setSelectedVersionNumber(tc.version ?? 1);
      setVersions(tc.versions || []);
      setTitle(tc.title || '');
      setDescription(tc.description || '');
      setPreSteps(parseConditionSteps(tc.preConditions));
      setPostSteps(parseConditionSteps(tc.postConditions));
      setPriority(tc.priority || 'MEDIUM');
      setStatus(tc.status || 'ACTIVE');
      setSteps(tc.steps && tc.steps.length > 0 ? tc.steps : [{ action: '', expectedResult: '', stepOrder: 0 }]);
      setDiffVersion(null);
      toast.success('Версия восстановлена', `Создана новая версия v${tc.version} из v${targetVersionNumber}`);
      onSaved();
    } catch (err: any) {
      toast.error('Ошибка отката версии', err.response?.data?.message || err.message);
    } finally {
      setIsRestoringVersion(false);
    }
  };

  const handleSelectVersion = (v: any) => {
    setSelectedVersionNumber(v.version);
    setIsVersionDropdownOpen(false);
    setTitle(v.title || '');
    setDescription(v.description || '');
    setPreSteps(parseConditionSteps(v.preConditions));
    setPostSteps(parseConditionSteps(v.postConditions));
    setPriority(v.priority || 'MEDIUM');
    setStatus(v.status || 'ACTIVE');
    if (Array.isArray(v.stepsSnapshot) && v.stepsSnapshot.length > 0) {
      setSteps(
        v.stepsSnapshot.map((s: any, idx: number) => ({
          action: s.action || '',
          expectedResult: s.expectedResult || '',
          stepOrder: s.stepOrder ?? idx,
        })),
      );
    }
  };

  const handleAddLink = () => {
    if (!newLinkUrl.trim()) return;
    setLinks((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        type: newLinkType,
        title: newLinkTitle.trim() || newLinkUrl.trim(),
        url: newLinkUrl.trim(),
      },
    ]);
    setNewLinkTitle('');
    setNewLinkUrl('');
  };

  const handleRemoveLink = (id: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const handleAddParameter = () => {
    setParameters((prev) => [
      ...prev,
      { id: Date.now().toString(), name: '', values: '' },
    ]);
  };

  const handleUpdateParameter = (id: string, field: 'name' | 'values', val: string) => {
    setParameters((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: val } : p)),
    );
  };

  const handleRemoveParameter = (id: string) => {
    setParameters((prev) => prev.filter((p) => p.id !== id));
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingTestCaseId || !currentProject?.id) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Файл слишком большой', 'Максимальный размер вложения — 5 МБ');
      return;
    }
    setIsUploadingAttachment(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = String(reader.result || '');
        const res = await api.post(
          `/projects/${currentProject.id}/test-cases/${editingTestCaseId}/attachments`,
          {
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            contentBase64: base64,
          },
        );
        setAttachments((prev) => [res.data, ...prev]);
        toast.success('Файл загружен', file.name);
        setIsUploadingAttachment(false);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      toast.error('Ошибка загрузки', err.response?.data?.message || err.message);
      setIsUploadingAttachment(false);
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (att: CaseAttachment) => {
    if (!editingTestCaseId || !currentProject?.id) return;
    try {
      const res = await api.get(
        `/projects/${currentProject.id}/test-cases/${editingTestCaseId}/attachments/${att.id}`,
      );
      const link = document.createElement('a');
      link.href = res.data.contentBase64;
      link.download = att.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      toast.error('Ошибка скачивания', err.response?.data?.message || err.message);
    }
  };

  const handleDeleteAttachment = async (attId: string) => {
    if (!editingTestCaseId || !currentProject?.id) return;
    try {
      await api.delete(
        `/projects/${currentProject.id}/test-cases/${editingTestCaseId}/attachments/${attId}`,
      );
      setAttachments((prev) => prev.filter((a) => a.id !== attId));
      toast.success('Вложение удалено', 'Файл удалён из тест-кейса');
    } catch (err: any) {
      toast.error('Ошибка удаления', err.response?.data?.message || err.message);
    }
  };

  const AUTOMATION_ID_REGEX = /^[a-zA-Z0-9._\-/:#]{3,200}$/;
  const isAutomationIdInvalid =
    isAutomated && automationId.trim().length > 0 && !AUTOMATION_ID_REGEX.test(automationId.trim());

  const submitSave = async (createAnother: boolean) => {
    setSaveError(null);

    if (!title.trim()) {
      setSaveError('Пожалуйста, укажите название тест-кейса.');
      return;
    }

    if (isAutomationIdInvalid) {
      setSaveError(
        'Некорректный Automation ID: используйте от 3 до 200 символов (латиница, цифры, . _ - / : #) без пробелов.',
      );
      setActiveSectionTab('automation');
      return;
    }

    if (!currentProject?.id) {
      setSaveError('Ошибка: проект не выбран.');
      return;
    }

    setIsSaving(true);

    const validSteps = steps
      .filter((s) => s.action.trim() || s.expectedResult.trim())
      .map((s, idx) => ({
        id: s.id,
        action: s.action.trim() || 'Выполнить шаг теста',
        expectedResult: s.expectedResult.trim() || 'Шаг выполнен успешно',
        stepOrder: idx,
        sharedTestCaseId: s.sharedTestCaseId || undefined,
      }));

    const payload = {
      title: title.trim(),
      suiteId: suiteId ? suiteId : null,
      description: description.trim() || undefined,
      preConditions: serializeConditionSteps(preSteps),
      postConditions: serializeConditionSteps(postSteps),
      priority,
      status,
      workItemType,
      duration: duration.trim() || undefined,
      links,
      parameters,
      customFields,
      isAutomated,
      isShared: workItemType === 'SHARED_STEP' ? true : isShared,
      automationId: isAutomated && automationId.trim() ? automationId.trim() : undefined,
      tagIds: selectedTagIds,
      steps: validSteps.length > 0 ? validSteps : undefined,
    };

    try {
      if (editingTestCaseId) {
        await api.patch(
          `/projects/${currentProject.id}/test-cases/${editingTestCaseId}`,
          payload,
        );
        toast.success('Тест-кейс обновлён', `«${title.trim()}» успешно сохранён`);
      } else {
        await api.post(`/projects/${currentProject.id}/test-cases`, payload);
        toast.success('Тест-кейс создан', `«${title.trim()}» добавлен в проект`);
      }
      onSaved();
      if (createAnother && !editingTestCaseId) {
        resetFormForNew();
      } else {
        closeEditor();
      }
    } catch (err: any) {
      console.error('Failed to save test case', err);
      const msg = err.response?.data?.message;
      const errorMsg = Array.isArray(msg) ? msg.join(', ') : (msg || 'Не удалось сохранить тест-кейс.');
      setSaveError(errorMsg);
      toast.error('Ошибка сохранения', errorMsg);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!isSaving && !isLoading) {
          submitSave(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const renderSimpleStepSection = (
    label: string,
    list: SimpleStep[],
    setter: React.Dispatch<React.SetStateAction<SimpleStep[]>>,
    isOpen: boolean,
    setIsOpen: (v: boolean) => void,
    extraAction?: React.ReactNode,
  ) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <span>{label}</span>
          <span className="px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-[#23262b] text-[10px] font-mono text-slate-600 dark:text-slate-300">
            {list.length}
          </span>
        </button>
        {extraAction}
      </div>

      {isOpen && (
        <div className="space-y-2">
          {list.length > 0 && (
            <div className="grid grid-cols-[28px_1fr_1fr_56px] gap-2 px-2 text-[11px] text-slate-400">
              <span />
              <span>Действие</span>
              <span>Ожидаемый результат</span>
              <span />
            </div>
          )}

          {list.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[28px_1fr_1fr_56px] items-start gap-2 p-2 rounded bg-slate-50/70 dark:bg-[#181a1d] border border-slate-200 dark:border-slate-800"
            >
              <div className="pt-1.5 text-center text-[11px] font-mono text-slate-400">
                {idx + 1}
              </div>
              <textarea
                rows={2}
                placeholder="Действие..."
                value={item.action}
                onChange={(e) => updateConditionStep(setter, idx, 'action', e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 resize-y"
              />
              <textarea
                rows={2}
                placeholder="Ожидаемый результат..."
                value={item.expectedResult}
                onChange={(e) => updateConditionStep(setter, idx, 'expectedResult', e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 resize-y"
              />
              <div className="flex items-center justify-end gap-1 pt-1">
                <button
                  type="button"
                  onClick={() => cloneConditionStep(setter, idx)}
                  title="Дублировать"
                  className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeConditionStep(setter, idx)}
                  title="Удалить"
                  className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => addConditionStep(setter)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-[#23262b] dark:hover:bg-[#2c3036] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className="fixed inset-0 z-50 bg-white dark:bg-[#141619] flex flex-col animate-in fade-in duration-150">
        {/* Top Bar (Test IT style) */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111318] flex items-center gap-3 shrink-0">
          {numericId && (
            <span className="font-mono text-sm font-bold text-slate-700 dark:text-slate-200 px-2 py-1 rounded bg-slate-200/70 dark:bg-[#1b1e24] shrink-0">
              {String(numericId).padStart(6, '0')}
            </span>
          )}
          <input
            type="text"
            placeholder="Введите название"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="flex-1 px-3 py-1.5 bg-white dark:bg-[#141619] border border-slate-300 dark:border-slate-700 rounded text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />

          <button
            type="button"
            disabled={isSaving || isLoading}
            onClick={() => submitSave(false)}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSaving ? 'Сохранение...' : 'Сохранить'}
          </button>

          {!editingTestCaseId && (
            <button
              type="button"
              disabled={isSaving || isLoading}
              onClick={() => submitSave(true)}
              className="hidden sm:inline-flex px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-[#23262b] dark:hover:bg-[#2c3036] text-slate-800 dark:text-slate-200 rounded text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer shrink-0"
            >
              Сохранить и создать новый
            </button>
          )}

          <button
            type="button"
            onClick={closeEditor}
            className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {saveError && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {/* 3-Column Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Navigation Tabs */}
          <div className="w-full lg:w-52 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#111318] p-2.5 flex lg:flex-col gap-1 shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveSectionTab('description')}
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'description'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Описание</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('results')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'results'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5" />
                <span>История результатов</span>
              </span>
              {testResults.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 rounded bg-slate-200/70 dark:bg-[#23262b]">
                  {testResults.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('changes')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'changes'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex items-center gap-2">
                <History className="w-3.5 h-3.5" />
                <span>Изменения</span>
              </span>
              {versions.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 rounded bg-slate-200/70 dark:bg-[#23262b]">
                  {versions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('attachments')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'attachments'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5" />
                <span>Вложения</span>
              </span>
              {attachments.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 rounded bg-slate-200/70 dark:bg-[#23262b]">
                  {attachments.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('links')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'links'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ссылки</span>
              </span>
              {links.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 rounded bg-slate-200/70 dark:bg-[#23262b]">
                  {links.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSectionTab('automation')}
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                activeSectionTab === 'automation'
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
              )}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Связанные автотесты</span>
            </button>

            {editingTestCaseId && (
              <button
                type="button"
                onClick={() => setActiveSectionTab('comments')}
                className={cn(
                  'flex items-center justify-between px-3 py-2 rounded text-xs font-medium transition-colors text-left cursor-pointer shrink-0',
                  activeSectionTab === 'comments'
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60',
                )}
              >
                <span className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Комментарии</span>
                </span>
                {comments.length > 0 && (
                  <span className="text-[10px] px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                    {comments.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Center Content Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-7 bg-white dark:bg-[#141619]">
            {isLoading ? (
              <div className="py-16 text-center text-xs text-slate-400">Загрузка тест-кейса...</div>
            ) : activeSectionTab === 'comments' && editingTestCaseId ? (
              <div className="w-full space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Комментарии и обсуждение
                </h3>

                <div className="space-y-3">
                  {comments.length === 0 ? (
                    <div className="p-6 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181a1d] text-xs text-slate-400 text-center">
                      Комментариев пока нет. Оставьте первый комментарий или упомяните коллегу через @.
                    </div>
                  ) : (
                    comments.map((c: any) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181a1d] space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {c.author?.name || 'Пользователь'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400">
                              {new Date(c.createdAt).toLocaleString('ru-RU')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.delete(
                                  `/projects/${currentProject?.id}/test-cases/${editingTestCaseId}/comments/${c.id}`,
                                );
                                setComments((prev) => prev.filter((x) => x.id !== c.id));
                              }}
                              className="text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {c.content}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {projectMembers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">Упомянуть:</span>
                      {projectMembers.map((m: any) => (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() =>
                            setNewComment((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${m.user?.name} `)
                          }
                          className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100"
                        >
                          @{m.user?.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Напишите комментарий..."
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#181a1d] text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={!newComment.trim() || isPostingComment}
                      onClick={async () => {
                        if (!newComment.trim() || !currentProject?.id) return;
                        setIsPostingComment(true);
                        try {
                          const mentions = projectMembers
                            .filter((m: any) => newComment.includes(`@${m.user?.name}`))
                            .map((m: any) => m.userId);
                          const res = await api.post(
                            `/projects/${currentProject.id}/test-cases/${editingTestCaseId}/comments`,
                            { content: newComment.trim(), mentions },
                          );
                          setComments((prev) => [...prev, res.data]);
                          setNewComment('');
                        } finally {
                          setIsPostingComment(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 self-end"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Отправить
                    </button>
                  </div>
                </div>
              </div>
            ) : activeSectionTab === 'results' ? (
              <div className="w-full space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  История результатов прохождения
                </h3>
                {testResults.length === 0 ? (
                  <div className="p-6 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181a1d] text-xs text-slate-400 text-center">
                    Этот тест-кейс ещё не запускался в тест-ранах.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {testResults.map((res: any) => (
                      <div
                        key={res.id}
                        className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181a1d] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold border leading-tight',
                                getStatusColor(res.status),
                              )}
                            >
                              {getStatusLabel(res.status)}
                            </span>
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {res.testRun?.title || 'Тест-ран'}
                            </span>
                            {res.testRun?.environment && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-[#23262b] text-[10px] text-slate-500 dark:text-slate-400">
                                {res.testRun.environment}
                              </span>
                            )}
                          </div>
                          {res.errorMessage && (
                            <div className="text-[11px] text-rose-500 font-mono">
                              {res.errorMessage}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {new Date(res.createdAt).toLocaleString('ru-RU')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : activeSectionTab === 'attachments' ? (
              <div className="w-full space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Вложения ({attachments.length})
                  </h3>
                </div>

                {editingTestCaseId ? (
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        const dt = new DataTransfer();
                        dt.items.add(file);
                        handleUploadAttachment({
                          target: { files: dt.files, value: '' },
                        } as any);
                      }
                    }}
                    className="w-full flex flex-col items-center justify-center gap-2 py-10 px-6 rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-[#181a1d]/60 hover:border-blue-500/70 hover:bg-blue-500/5 transition-colors cursor-pointer text-center"
                  >
                    <Paperclip className="w-6 h-6 text-blue-500" />
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {isUploadingAttachment ? 'Загрузка файла...' : 'Загрузка файлов'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Перетащите файлы в эту область или просто нажмите на неё.
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Максимальный размер файла — 5 МБ
                    </div>
                    <input
                      type="file"
                      className="hidden"
                      disabled={isUploadingAttachment}
                      onChange={handleUploadAttachment}
                    />
                  </label>
                ) : (
                  <div className="w-full py-10 px-6 rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-[#181a1d]/60 text-xs text-slate-400 text-center">
                    Сохраните тест-кейс, чтобы прикреплять файлы.
                  </div>
                )}

                {attachments.length > 0 && (
                  <div className="space-y-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181a1d] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Paperclip className="w-4 h-4 text-blue-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {att.fileName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {(att.size / 1024).toFixed(1)} КБ • {new Date(att.createdAt).toLocaleString('ru-RU')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(att)}
                            title="Скачать"
                            className="p-1.5 rounded text-slate-400 hover:text-blue-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAttachment(att.id)}
                            title="Удалить"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : activeSectionTab === 'links' ? (
              <div className="w-full space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Ссылки ({links.length})
                </h3>

                <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181a1d] grid grid-cols-1 sm:grid-cols-[130px_1fr_1fr_auto] gap-2 items-center">
                  <select
                    value={newLinkType}
                    onChange={(e) => setNewLinkType(e.target.value as CaseLink['type'])}
                    className="px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="Related">Related</option>
                    <option value="Requirement">Requirement</option>
                    <option value="Defect">Defect</option>
                    <option value="Blocked by">Blocked by</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Название ссылки"
                    value={newLinkTitle}
                    onChange={(e) => setNewLinkTitle(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                  />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={handleAddLink}
                    className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer"
                  >
                    Добавить
                  </button>
                </div>

                {links.length === 0 ? (
                  <div className="p-6 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181a1d] text-xs text-slate-400 text-center">
                    Ссылок пока нет.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {links.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181a1d] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-blue-600/15 text-blue-500 dark:text-blue-300 text-[10px] font-semibold shrink-0">
                            {lnk.type}
                          </span>
                          <a
                            href={lnk.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-blue-600 dark:text-blue-400 hover:underline truncate flex items-center gap-1"
                          >
                            <span className="truncate">{lnk.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveLink(lnk.id)}
                          className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : activeSectionTab === 'changes' ? (
              <div className="w-full space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Журнал изменений тест-кейса
                </h3>
                {versions.length === 0 ? (
                  <div className="p-6 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181a1d] text-xs text-slate-400 text-center">
                    История изменений появится после сохранения тест-кейса.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {versions.map((v: any, idx: number) => {
                      const prev = versions[idx + 1];
                      const authorName = v.changedBy?.name || 'Система';
                      const authorInitial = authorName[0].toUpperCase();
                      const rows: { field: string; value: string }[] = [];
                      if (!prev) {
                        rows.push({ field: 'Создан', value: 'Создан тест-кейс' });
                      } else {
                        if (v.title !== prev.title) rows.push({ field: 'Название', value: `${prev.title} → ${v.title}` });
                        if (v.status !== prev.status) rows.push({ field: 'Статус', value: `${getStatusLabel(prev.status)} → ${getStatusLabel(v.status)}` });
                        if (v.priority !== prev.priority) rows.push({ field: 'Приоритет', value: `${getPriorityLabel(prev.priority)} → ${getPriorityLabel(v.priority)}` });
                        if (v.preConditions !== prev.preConditions) rows.push({ field: 'Предусловия', value: 'Обновлены предусловия' });
                        if (v.postConditions !== prev.postConditions) rows.push({ field: 'Постусловия', value: 'Обновлены постусловия' });
                        const prevStepsLen = Array.isArray(prev.stepsSnapshot) ? prev.stepsSnapshot.length : 0;
                        const curStepsLen = Array.isArray(v.stepsSnapshot) ? v.stepsSnapshot.length : 0;
                        if (JSON.stringify(v.stepsSnapshot) !== JSON.stringify(prev.stepsSnapshot)) {
                          rows.push({ field: 'Шаги', value: `Обновлены шаги (${prevStepsLen} → ${curStepsLen})` });
                        }
                        if (rows.length === 0) {
                          rows.push({ field: 'Обновлён', value: `Сохранена версия v${v.version}` });
                        }
                      }
                      return (
                        <div key={v.id} className="w-full space-y-2 text-xs">
                          <div className="w-full px-3 py-2 rounded bg-slate-100 dark:bg-[#1b1e24] flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-[#2a2e35] text-slate-700 dark:text-slate-200 flex items-center justify-center text-[11px] font-medium shrink-0">
                                {authorInitial}
                              </span>
                              <div>
                                <div className="text-blue-600 dark:text-blue-400 font-medium leading-tight">
                                  {authorName}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {new Date(v.createdAt).toLocaleString('ru-RU')}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {v.version !== version && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setDiffVersion(v)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141619] text-slate-700 dark:text-slate-200 hover:border-indigo-500 text-[11px] font-medium transition-colors"
                                    title="Сравнить с текущей версией"
                                  >
                                    <GitCompare className="w-3 h-3 text-indigo-500" />
                                    <span>Сравнить</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRestoringVersion}
                                    onClick={() => handleRestoreVersion(v.version)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-[11px] font-medium transition-colors disabled:opacity-50"
                                    title={`Откатить кейс к версии v${v.version}`}
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Восстановить</span>
                                  </button>
                                </>
                              )}
                              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded border border-blue-500/70 bg-blue-500/10 text-blue-500 dark:text-blue-400 font-mono font-semibold text-[11px] leading-tight">
                                v{v.version}
                              </span>
                            </div>
                          </div>

                          <div className="px-3 space-y-1.5">
                            {rows.map((r, rIdx) => (
                              <div key={rIdx} className="grid grid-cols-[140px_1fr] gap-4 py-1">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {r.field}
                                </span>
                                <span className="text-slate-600 dark:text-slate-300">
                                  {r.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeSectionTab === 'automation' ? (
              <div className="w-full space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Связь с автотестами (CI/CD)
                </h3>

                <label className="flex items-center gap-2.5 p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181a1d] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAutomated}
                    onChange={(e) => setIsAutomated(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-600"
                  />
                  <Bot className="w-4 h-4 text-cyan-500" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Тест-кейс автоматизирован
                  </span>
                </label>

                {isAutomated && (
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                      Automation ID (идентификатор в CI/CD отчётах)
                    </label>
                    <input
                      type="text"
                      placeholder="например, tests/login.spec.ts#testLogin"
                      value={automationId}
                      onChange={(e) => setAutomationId(e.target.value)}
                      className={cn(
                        'w-full px-3 py-2 rounded bg-slate-50 dark:bg-[#181a1d] border text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none',
                        isAutomationIdInvalid
                          ? 'border-rose-500 focus:border-rose-500'
                          : 'border-slate-200 dark:border-slate-700 focus:border-blue-500',
                      )}
                    />
                    {isAutomationIdInvalid ? (
                      <p className="mt-1.5 text-[11px] text-rose-500">
                        Допустимы только латинские буквы, цифры и символы . _ - / : # (от 3 до 200 символов, без пробелов).
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Формат: латиница, цифры, . _ - / : # (без пробелов и кириллицы).
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* ПРЕДУСЛОВИЯ ТЕСТА */}
                {renderSimpleStepSection(
                  'Предусловия теста',
                  preSteps,
                  setPreSteps,
                  isPreOpen,
                  setIsPreOpen,
                  <button
                    type="button"
                    onClick={() => {
                      setSharedModalMode('preconditions');
                      setIsSharedModalOpen(true);
                    }}
                    className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Вставить из готового кейса</span>
                  </button>,
                )}

                {/* ШАГИ */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setIsStepsOpen(!isStepsOpen)}
                      className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {isStepsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      <span>Шаги</span>
                      <span className="px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-[#23262b] text-[10px] font-mono text-slate-600 dark:text-slate-300">
                        {steps.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSharedModalMode('steps');
                        setIsSharedModalOpen(true);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-[#23262b] dark:hover:bg-[#2c3036] text-slate-700 dark:text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-blue-500" />
                      <span>Вставить общие шаги</span>
                    </button>
                  </div>

                  {isStepsOpen && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-[36px_1fr_1fr_72px] gap-2 px-2 text-[11px] text-slate-400">
                        <span />
                        <span>Действие</span>
                        <span>Ожидаемый результат</span>
                        <span />
                      </div>

                      {steps.map((step, idx) => {
                        const isSharedStep = !!step.sharedTestCaseId;
                        const isExpanded = expandedSharedStepIndices.includes(idx);

                        return (
                          <div
                            key={idx}
                            draggable
                            onDragStart={() => handleDragStart(idx)}
                            onDragOver={(e) => handleDragOver(e, idx)}
                            onDragEnd={handleDragEnd}
                            className={cn(
                              'rounded border p-2 transition-colors',
                              isSharedStep
                                ? 'bg-blue-50/40 dark:bg-blue-950/15 border-blue-200 dark:border-blue-800/50'
                                : 'bg-slate-50/70 dark:bg-[#181a1d] border-slate-200 dark:border-slate-800',
                              draggedIndex === idx && 'opacity-50',
                            )}
                          >
                            <div className="grid grid-cols-[36px_1fr_1fr_72px] items-start gap-2">
                              <div className="flex items-center gap-1 pt-1.5 text-slate-400 cursor-grab">
                                <GripVertical className="w-3.5 h-3.5" />
                                <span className="text-[11px] font-mono">{idx + 1}</span>
                              </div>

                              <textarea
                                rows={2}
                                placeholder="Действие..."
                                value={step.action}
                                onChange={(e) => updateStep(idx, 'action', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 resize-y"
                              />
                              <textarea
                                rows={2}
                                placeholder="Ожидаемый результат..."
                                value={step.expectedResult}
                                onChange={(e) => updateStep(idx, 'expectedResult', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700/80 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 resize-y"
                              />

                              <div className="flex items-center justify-end gap-1 pt-1">
                                {isSharedStep && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => toggleSharedStepExpand(idx)}
                                      title="Показать вложенные шаги"
                                      className="p-1 rounded text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                    >
                                      {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => unpackSharedStep(idx)}
                                      title="Отвязать и распаковать шаги"
                                      className="p-1 rounded text-slate-400 hover:text-amber-500 cursor-pointer"
                                    >
                                      <Unlink className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => cloneStep(idx)}
                                  title="Дублировать шаг"
                                  className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeStep(idx)}
                                  disabled={steps.length <= 1}
                                  title="Удалить шаг"
                                  className="p-1 rounded text-slate-400 hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isSharedStep && isExpanded && step.sharedTestCase?.steps && (
                              <div className="mt-2 ml-9 pl-3 border-l-2 border-blue-400/40 space-y-1">
                                {step.sharedTestCase.steps.map((sub: any, sIdx: number) => (
                                  <div key={sIdx} className="text-[11px] text-slate-500 dark:text-slate-400 grid grid-cols-2 gap-2">
                                    <span>{sIdx + 1}. {sub.action}</span>
                                    <span className="text-slate-400">{sub.expectedResult}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={addStep}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-[#23262b] dark:hover:bg-[#2c3036] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Добавить</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* ПОСТУСЛОВИЯ ТЕСТА */}
                {renderSimpleStepSection(
                  'Постусловия теста',
                  postSteps,
                  setPostSteps,
                  isPostOpen,
                  setIsPostOpen,
                )}

                {/* ПАРАМЕТРЫ */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setIsParamsOpen(!isParamsOpen)}
                    className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {isParamsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    <span>Параметры</span>
                    <span className="px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-[#23262b] text-[10px] font-mono text-slate-600 dark:text-slate-300">
                      {parameters.length}
                    </span>
                  </button>

                  {isParamsOpen && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 px-3 py-2 rounded bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-600 dark:text-blue-300">
                        <Info className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Используйте <code className="font-mono font-semibold">%имя_параметра%</code> в шагах, чтобы подставлять значения из таблицы параметров.
                        </span>
                      </div>

                      {projectParameters.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-400">Глобальные параметры проекта:</span>
                          {projectParameters.map((gp) => (
                            <button
                              key={gp.id}
                              type="button"
                              onClick={() => {
                                if (!parameters.some((p) => p.name === gp.name)) {
                                  setParameters((prev) => [
                                    ...prev,
                                    { id: gp.id, name: gp.name, values: gp.values.join(', ') },
                                  ]);
                                }
                              }}
                              title={`Добавить %${gp.name}% (${gp.values.join(', ')})`}
                              className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50 hover:bg-indigo-100 font-mono"
                            >
                              + %{gp.name}%
                            </button>
                          ))}
                        </div>
                      )}

                      {parameters.map((param) => (
                        <div
                          key={param.id}
                          className="grid grid-cols-[1fr_2fr_32px] gap-2 items-center p-2 rounded bg-slate-50/70 dark:bg-[#181a1d] border border-slate-200 dark:border-slate-800"
                        >
                          <input
                            type="text"
                            placeholder="Имя параметра (напр. login)"
                            value={param.name}
                            onChange={(e) => handleUpdateParameter(param.id, 'name', e.target.value)}
                            className="px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                          />
                          <input
                            type="text"
                            placeholder="Значения через запятую (напр. admin, user1, guest)"
                            value={param.values}
                            onChange={(e) => handleUpdateParameter(param.id, 'values', e.target.value)}
                            className="px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveParameter(param.id)}
                            className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={handleAddParameter}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-[#23262b] dark:hover:bg-[#2c3036] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Добавить параметр</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right Metadata Sidebar (Test IT style) */}
          <div className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#111318] p-5 overflow-y-auto space-y-4 text-xs shrink-0">
            {/* Версия (Test IT dropdown) */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Версия</label>
              <div className="relative">
                {(() => {
                  const activeVerObj = versions.find((v) => v.version === selectedVersionNumber);
                  const authorName = activeVerObj?.changedBy?.name || 'Система';
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsVersionDropdownOpen(!isVersionDropdownOpen)}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border transition-colors cursor-pointer gap-2',
                          isVersionDropdownOpen
                            ? 'border-blue-500'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600',
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded border border-blue-500/70 bg-blue-500/10 text-blue-500 dark:text-blue-400 font-mono font-semibold text-[11px] shrink-0">
                            v{selectedVersionNumber}
                          </span>
                          <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                            {authorName}
                          </span>
                        </div>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>

                      {isVersionDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 rounded bg-white dark:bg-[#181a1d] border border-slate-200 dark:border-slate-700 shadow-xl z-30 py-1 max-h-56 overflow-y-auto">
                          {versions.length === 0 ? (
                            <div className="px-3 py-2 text-[11px] text-slate-400">
                              v{version} (текущая)
                            </div>
                          ) : (
                            versions.map((v: any) => {
                              const vAuthorName = v.changedBy?.name || 'Система';
                              const isSelected = v.version === selectedVersionNumber;
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => handleSelectVersion(v)}
                                  title={`${vAuthorName} • ${new Date(v.createdAt).toLocaleString('ru-RU')}`}
                                  className={cn(
                                    'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                                    isSelected
                                      ? 'bg-slate-100 dark:bg-[#23262b]'
                                      : 'hover:bg-slate-50 dark:hover:bg-[#202328]',
                                  )}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="px-2 py-0.5 rounded border border-blue-500/70 bg-blue-500/10 text-blue-500 dark:text-blue-400 font-mono font-semibold text-[11px] shrink-0">
                                      v{v.version}
                                    </span>
                                    <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                                      {vAuthorName}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {v.version === version ? 'актуальная' : new Date(v.createdAt).toLocaleDateString('ru-RU')}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
            {/* Теги */}
            <div className="space-y-1.5">
              <label className="text-slate-500 dark:text-slate-400 block">Теги</label>
              <div className="flex flex-wrap gap-1.5">
                {availableTags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={cn(
                        'px-2 py-0.5 rounded text-[11px] border transition-colors flex items-center gap-1 cursor-pointer',
                        active
                          ? 'bg-blue-600/15 border-blue-500 text-blue-600 dark:text-blue-300 font-medium'
                          : 'bg-white dark:bg-[#141619] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400',
                      )}
                    >
                      <TagIcon className="w-2.5 h-2.5" />
                      <span>{tag.name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  placeholder="Новый тег..."
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateTag();
                    }
                  }}
                  className="flex-1 px-2.5 py-1 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleCreateTag}
                  className="px-2.5 py-1 rounded bg-slate-200 dark:bg-[#23262b] text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-[#2c3036] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Тип рабочего элемента */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Тип</label>
              <select
                value={workItemType}
                onChange={(e) => setWorkItemType(e.target.value as WorkItemType)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="TEST_CASE">Тест-кейс</option>
                <option value="CHECKLIST">Чек-лист</option>
                <option value="SHARED_STEP">Общий шаг</option>
              </select>
            </div>

            {/* Секция */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Секция</label>
              <select
                value={suiteId}
                onChange={(e) => setSuiteId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="">Без папки</option>
                {availableSuites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Приоритет */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Приоритет</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="LOW">Низкий</option>
                <option value="MEDIUM">Средний</option>
                <option value="HIGH">Высокий</option>
                <option value="CRITICAL">Критический</option>
              </select>
            </div>

            {/* Статус */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Статус</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TestCaseStatusType)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="ACTIVE">Активный</option>
                <option value="READY">Готов</option>
                <option value="NOT_READY">Не готов</option>
                <option value="NEEDS_WORK">Требуется доработка</option>
                <option value="DRAFT">Черновик</option>
                <option value="DEPRECATED">Устаревший</option>
              </select>
            </div>

            {/* Продолжительность */}
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <label className="text-slate-500 dark:text-slate-400">Продолжит.</label>
              <input
                type="text"
                placeholder="10m"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Описание */}
            <div className="space-y-1.5">
              <label className="text-slate-500 dark:text-slate-400 block">Описание</label>
              <textarea
                rows={3}
                placeholder="Введите описание"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>

            {/* Кастомные поля проекта */}
            {projectCustomFields.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Кастомные поля
                </div>
                {projectCustomFields.map((cf: any) => (
                  <div key={cf.id} className="space-y-1">
                    <label className="text-slate-500 dark:text-slate-400 block text-[11px]">
                      {cf.name}
                      {cf.isRequired && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    {cf.fieldType === 'CHECKBOX' ? (
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(customFields[cf.name])}
                          onChange={(e) =>
                            setCustomFields((prev) => ({ ...prev, [cf.name]: e.target.checked }))
                          }
                        />
                        <span>Да</span>
                      </label>
                    ) : cf.fieldType === 'SELECT' ? (
                      <select
                        value={customFields[cf.name] || ''}
                        onChange={(e) =>
                          setCustomFields((prev) => ({ ...prev, [cf.name]: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value="">— Не выбрано —</option>
                        {(Array.isArray(cf.options) ? cf.options : []).map((opt: string) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={cf.fieldType === 'NUMBER' ? 'number' : 'text'}
                        value={customFields[cf.name] ?? ''}
                        onChange={(e) =>
                          setCustomFields((prev) => ({ ...prev, [cf.name]: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#141619] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Общий тест-кейс */}
            <label className="flex items-start gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isShared}
                onChange={(e) => setIsShared(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
              />
              <div>
                <div className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-blue-500" />
                  <span>Общий тест-кейс</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Доступен для вставки как шаблон шагов в другие кейсы
                </div>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* Version Diff & Rollback Modal */}
      <TestCaseVersionDiffModal
        targetVersion={diffVersion}
        current={{
          version,
          title,
          description,
          preConditions: serializeConditionSteps(preSteps),
          postConditions: serializeConditionSteps(postSteps),
          priority,
          status,
          steps: steps.map((s) => ({
            action: s.action || '',
            expectedResult: s.expectedResult || '',
          })),
        }}
        isRestoring={isRestoringVersion}
        onClose={() => setDiffVersion(null)}
        onRestore={handleRestoreVersion}
      />

      {/* Shared Steps Modal */}
      {currentProject?.id && (
        <SharedStepsModal
          isOpen={isSharedModalOpen}
          projectId={currentProject.id}
          currentTestCaseId={editingTestCaseId}
          mode={sharedModalMode}
          onClose={() => setIsSharedModalOpen(false)}
          onSelectForPreconditions={handlePreconditionsInsert}
          onSelectForSteps={handleStepsInsert}
        />
      )}
    </>
  );
};
