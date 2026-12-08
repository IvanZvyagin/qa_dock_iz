import React, { useState, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { api } from './lib/api';
import { buildAppUrl, parseAppUrl } from './lib/urlRouting';
import { AppLayout } from './components/layout/AppLayout';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { TestCaseGrid } from './components/test-cases/TestCaseGrid';
import { TestCaseEditor } from './components/test-cases/TestCaseEditor';
import { TestRunView } from './components/test-runs/TestRunView';
import { TestPlansView } from './components/test-plans/TestPlansView';
import { ConfigurationsView } from './components/configurations/ConfigurationsView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { ProjectSettingsView } from './components/settings/ProjectSettingsView';
import { AdminView } from './components/admin/AdminView';
import { UserProfileModal } from './components/profile/UserProfileModal';
import { HotkeysModal } from './components/ui/HotkeysModal';
import { AutotestsView } from './components/automation/AutotestsView';
import { CreateProjectModal } from './components/projects/CreateProjectModal';
import { AuthModal } from './components/auth/AuthModal';
import { ToastProvider } from './components/ui/Toast';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5000,
    },
  },
});

const MainDashboard: React.FC = () => {
  const {
    token,
    setAuth,
    currentProject,
    setCurrentProject,
    activeTab,
    setActiveTab,
    selectedSuiteId,
    isEditorOpen,
    editingTestCaseId,
    editingTestCaseNumericId,
    openEditor,
    closeEditor,
    activeTestPlanId,
    setActiveTestPlanId,
    activeTestRunId,
    setActiveTestRunId,
    isAuthModalOpen,
    openAuthModal,
    closeAuthModal,
    isProfileModalOpen,
    closeProfileModal,
    isHotkeysModalOpen,
    openHotkeysModal,
    closeHotkeysModal,
    isSearchModalOpen,
    openSearchModal,
    closeSearchModal,
  } = useAppStore();

  // Global hotkeys: Ctrl+K for global search, Esc to close modals/editor, ? to toggle hotkeys help
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSearchModalOpen) {
          closeSearchModal();
        } else {
          openSearchModal();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (isSearchModalOpen) {
          closeSearchModal();
        } else if (isHotkeysModalOpen) {
          closeHotkeysModal();
        } else if (isProfileModalOpen) {
          closeProfileModal();
        } else if (isEditorOpen) {
          closeEditor();
        }
        return;
      }

      if (!isTyping && e.key === '?') {
        e.preventDefault();
        if (isHotkeysModalOpen) {
          closeHotkeysModal();
        } else {
          openHotkeysModal();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSearchModalOpen,
    openSearchModal,
    closeSearchModal,
    isHotkeysModalOpen,
    isProfileModalOpen,
    isEditorOpen,
    closeHotkeysModal,
    openHotkeysModal,
    closeProfileModal,
    closeEditor,
  ]);

  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isKeycloakLoading, setIsKeycloakLoading] = useState(false);

  // Check for Keycloak redirect authorization code in URL params
  useEffect(() => {
    const handleKeycloakRedirect = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const code = urlParams.get('code');

      if (code) {
        // Clean URL to prevent re-using code on refresh
        window.history.replaceState({}, document.title, window.location.pathname);
        setIsKeycloakLoading(true);

        try {
          const res = await api.post('/auth/keycloak/callback', {
            code,
            redirectUri: window.location.origin,
          });

          setAuth(res.data.user, res.data.accessToken);
          setIsInitializing(false);
        } catch (err: any) {
          console.error('Keycloak authentication failed', err);
          alert('Ошибка авторизации через Keycloak: ' + (err.response?.data?.message || err.message));
          openAuthModal();
        } finally {
          setIsKeycloakLoading(false);
        }
        return;
      }

      // If no Keycloak code, check stored token or auto-authenticate
      const storedToken = localStorage.getItem('qa_dock_token');
      if (storedToken) {
        try {
          const meRes = await api.get('/auth/me');
          setAuth(meRes.data, storedToken);
        } catch {
          localStorage.removeItem('qa_dock_token');
          openAuthModal();
        } finally {
          setIsInitializing(false);
        }
        return;
      }

      openAuthModal();
      setIsInitializing(false);
    };

    handleKeycloakRedirect();
  }, [setAuth, openAuthModal]);

  // Fetch all user projects from PostgreSQL backend
  const { data: projects = [], isLoading, refetch } = useQuery({
    queryKey: ['projects', token],
    queryFn: async () => {
      if (!token && !localStorage.getItem('qa_dock_token')) {
        return [];
      }
      try {
        const res = await api.get('/projects');
        let projectList = res.data;

        // If user has zero projects, automatically bootstrap initial demo project
        if (Array.isArray(projectList) && projectList.length === 0) {
          try {
            const createRes = await api.post('/projects', {
              name: 'Demo E2E Suite',
              key: 'DEMO',
              description: 'Основное рабочее пространство QA Dock',
            });
            projectList = [createRes.data];
          } catch (createErr) {
            console.error('Failed to auto-create default project', createErr);
          }
        }

        return projectList;
      } catch (err: any) {
        if (err.response?.status === 401) {
          openAuthModal();
        }
        return [];
      }
    },
    enabled: !isInitializing && !isKeycloakLoading,
  });

  // Deep URL routing: hydrate state from URL when projects load & handle popstate
  const hasHydratedUrlRef = useRef(false);
  const isApplyingPopStateRef = useRef(false);

  const applyUrlToState = async (pathname: string, projectList: any[]) => {
    const parsed = parseAppUrl(pathname);
    let targetProject = currentProject;

    if (parsed.projectKey && projectList.length > 0) {
      const matched = projectList.find(
        (p) => p.key?.toUpperCase() === parsed.projectKey!.toUpperCase() || p.id === parsed.projectKey,
      );
      if (matched) {
        targetProject = matched;
        if (currentProject?.id !== matched.id) {
          setCurrentProject(matched);
        }
      }
    } else if (!targetProject && projectList.length > 0) {
      targetProject = projectList[0];
      setCurrentProject(projectList[0]);
    }

    if (parsed.tab) {
      setActiveTab(parsed.tab);
    }

    if (parsed.planId) {
      setActiveTestPlanId(parsed.planId);
    } else if (parsed.runId) {
      setActiveTestRunId(parsed.runId);
    } else if (parsed.caseRef && targetProject?.id) {
      if (/^\d+$/.test(parsed.caseRef)) {
        try {
          const res = await api.get(
            `/projects/${targetProject.id}/test-cases/by-numeric/${parsed.caseRef}`,
          );
          openEditor(res.data.id, res.data.numericId ?? parseInt(parsed.caseRef, 10));
        } catch {
          // ignore if not found
        }
      } else {
        openEditor(parsed.caseRef, null);
      }
    } else {
      closeEditor();
    }
  };

  useEffect(() => {
    if (isLoading || isInitializing || projects.length === 0 || hasHydratedUrlRef.current) {
      return;
    }
    hasHydratedUrlRef.current = true;
    applyUrlToState(window.location.pathname, projects);
  }, [projects, isLoading, isInitializing]);

  useEffect(() => {
    const onPopState = () => {
      if (!projects || projects.length === 0) return;
      isApplyingPopStateRef.current = true;
      applyUrlToState(window.location.pathname, projects).finally(() => {
        isApplyingPopStateRef.current = false;
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [projects, currentProject]);

  // Keep browser URL in sync with navigation state
  useEffect(() => {
    if (!hasHydratedUrlRef.current || isApplyingPopStateRef.current) return;
    const nextPath = buildAppUrl({
      projectKey: currentProject?.key,
      activeTab,
      editingTestCaseId: isEditorOpen ? editingTestCaseId : null,
      editingTestCaseNumericId: isEditorOpen ? editingTestCaseNumericId : null,
      activeTestPlanId,
      activeTestRunId,
    });
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, [
    currentProject?.key,
    activeTab,
    isEditorOpen,
    editingTestCaseId,
    editingTestCaseNumericId,
    activeTestPlanId,
    activeTestRunId,
  ]);

  if (isKeycloakLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50 dark:bg-[#070a11] text-slate-900 dark:text-slate-100 flex-col gap-4">
        <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/30 animate-pulse">
          <KeyRound className="w-6 h-6 text-white animate-spin" />
        </div>
        <div className="text-xs font-semibold tracking-wide">Авторизация через Keycloak SSO...</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">Синхронизация профиля и ролей с QA Dock</div>
      </div>
    );
  }

  return (
    <>
      <AppLayout
        projects={projects}
        isLoadingProjects={isLoading || isInitializing}
        onCreateProjectClick={() => setIsCreateProjectOpen(true)}
      >
        {/* Active Tab View Switcher */}
        {activeTab === 'test-cases' && <TestCaseGrid />}
        {activeTab === 'test-plans' && <TestPlansView />}
        {activeTab === 'test-runs' && <TestRunView />}
        {activeTab === 'configurations' && <ConfigurationsView />}
        {activeTab === 'analytics' && <AnalyticsView />}
        {activeTab === 'automation' && <AutotestsView />}
        {activeTab === 'settings' && <ProjectSettingsView />}
        {activeTab === 'admin' && <AdminView />}

        {/* Test Case Editor Drawer/Modal */}
        {isEditorOpen && (
          <TestCaseEditor
            defaultSuiteId={selectedSuiteId}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ['test-cases'] });
              queryClient.invalidateQueries({ queryKey: ['projects'] });
              queryClient.invalidateQueries({ queryKey: ['test-cases-all'] });
              queryClient.invalidateQueries({ queryKey: ['test-suites'] });
            }}
          />
        )}

        {/* Create Project Modal */}
        <CreateProjectModal
          isOpen={isCreateProjectOpen}
          onClose={() => setIsCreateProjectOpen(false)}
          onProjectCreated={(newProj) => {
            refetch();
            setCurrentProject(newProj);
          }}
        />
      </AppLayout>

      {/* Auth Modal for Login / Registration / Switch Account */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={token ? closeAuthModal : undefined}
        onSuccess={() => {
          closeAuthModal();
          refetch();
        }}
      />

      <UserProfileModal />
      <HotkeysModal />
      <GlobalSearchModal />
    </>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MainDashboard />
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
