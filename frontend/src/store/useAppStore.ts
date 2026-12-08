import { create } from 'zustand';

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description?: string;
  isFavorite?: boolean;
  isArchived?: boolean;
  _count?: {
    testCases: number;
    testPlans: number;
    testRuns: number;
  };
}

export type ThemeMode = 'dark' | 'light' | 'system';

export const applyThemeToDocument = (theme: ThemeMode) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark = typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
};

const initialTheme: ThemeMode = (typeof localStorage !== 'undefined' && (localStorage.getItem('qa_dock_theme') as ThemeMode)) || 'dark';
applyThemeToDocument(initialTheme);

if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const currentTheme = (localStorage.getItem('qa_dock_theme') as ThemeMode) || 'dark';
    if (currentTheme === 'system') {
      applyThemeToDocument('system');
    }
  });
}

export type ActiveTab =
  | 'test-cases'
  | 'test-plans'
  | 'test-runs'
  | 'configurations'
  | 'analytics'
  | 'automation'
  | 'settings'
  | 'admin';

interface AppState {
  user: User | null;
  token: string | null;
  theme: ThemeMode;
  currentProject: Project | null;
  activeTab: ActiveTab;
  isEditorOpen: boolean;
  editingTestCaseId: string | null;
  editingTestCaseNumericId: number | null;
  activeTestPlanId: string | null;
  activeTestRunId: string | null;
  isAuthModalOpen: boolean;
  isProfileModalOpen: boolean;
  isHotkeysModalOpen: boolean;
  isSearchModalOpen: boolean;

  setTheme: (theme: ThemeMode) => void;
  setAuth: (user: User, token: string) => void;
  updateUser: (patch: Partial<User>) => void;
  logout: () => void;
  setCurrentProject: (project: Project | null) => void;
  setActiveTab: (tab: ActiveTab) => void;
  selectedSuiteId: string | null;
  setSelectedSuiteId: (suiteId: string | null) => void;
  caseViewMode: 'all' | 'favorites' | 'trash';
  setCaseViewMode: (mode: 'all' | 'favorites' | 'trash') => void;
  openEditor: (testCaseId?: string | null, numericId?: number | null) => void;
  setEditingTestCaseNumericId: (numericId: number | null) => void;
  closeEditor: () => void;
  setActiveTestPlanId: (planId: string | null) => void;
  setActiveTestRunId: (runId: string | null) => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  openHotkeysModal: () => void;
  closeHotkeysModal: () => void;
  openSearchModal: () => void;
  closeSearchModal: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  token: typeof localStorage !== 'undefined' ? localStorage.getItem('qa_dock_token') : null,
  theme: initialTheme,
  currentProject: null,
  activeTab: 'test-cases',
  selectedSuiteId: null,
  caseViewMode: 'all',
  isEditorOpen: false,
  editingTestCaseId: null,
  editingTestCaseNumericId: null,
  activeTestPlanId: null,
  activeTestRunId: null,
  isAuthModalOpen: false,
  isProfileModalOpen: false,
  isHotkeysModalOpen: false,
  isSearchModalOpen: false,

  setTheme: (theme) => {
    localStorage.setItem('qa_dock_theme', theme);
    applyThemeToDocument(theme);
    set({ theme });
  },
  setAuth: (user, token) => {
    localStorage.setItem('qa_dock_token', token);
    set({ user, token, isAuthModalOpen: false });
  },
  updateUser: (patch) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...patch } : null,
    })),
  logout: () => {
    localStorage.removeItem('qa_dock_token');
    set({ user: null, token: null, currentProject: null, selectedSuiteId: null, isAuthModalOpen: true, isProfileModalOpen: false });
  },
  setCurrentProject: (project) =>
    set({
      currentProject: project,
      selectedSuiteId: null,
      caseViewMode: 'all',
      activeTestPlanId: null,
      activeTestRunId: null,
      isEditorOpen: false,
      editingTestCaseId: null,
      editingTestCaseNumericId: null,
    }),
  setActiveTab: (activeTab) =>
    set({
      activeTab,
      activeTestRunId: null,
      activeTestPlanId: null,
    }),
  setSelectedSuiteId: (selectedSuiteId) => set({ selectedSuiteId, caseViewMode: 'all' }),
  setCaseViewMode: (caseViewMode) => set({ caseViewMode, selectedSuiteId: null }),
  openEditor: (testCaseId = null, numericId = null) =>
    set({
      isEditorOpen: true,
      editingTestCaseId: testCaseId,
      editingTestCaseNumericId: numericId,
    }),
  setEditingTestCaseNumericId: (editingTestCaseNumericId) =>
    set({ editingTestCaseNumericId }),
  closeEditor: () =>
    set({
      isEditorOpen: false,
      editingTestCaseId: null,
      editingTestCaseNumericId: null,
    }),
  setActiveTestPlanId: (activeTestPlanId) =>
    set((state) => ({
      activeTestPlanId,
      activeTab: activeTestPlanId ? 'test-plans' : state.activeTab,
    })),
  setActiveTestRunId: (activeTestRunId) =>
    set((state) => ({
      activeTestRunId,
      activeTab: activeTestRunId ? 'test-runs' : state.activeTab,
    })),
  openAuthModal: () => set({ isAuthModalOpen: true }),
  closeAuthModal: () => set({ isAuthModalOpen: false }),
  openProfileModal: () => set({ isProfileModalOpen: true }),
  closeProfileModal: () => set({ isProfileModalOpen: false }),
  openHotkeysModal: () => set({ isHotkeysModalOpen: true }),
  closeHotkeysModal: () => set({ isHotkeysModalOpen: false }),
  openSearchModal: () => set({ isSearchModalOpen: true }),
  closeSearchModal: () => set({ isSearchModalOpen: false }),
}));
