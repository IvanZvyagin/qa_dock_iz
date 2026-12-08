import type { ActiveTab } from '../store/useAppStore';

export interface ParsedAppUrl {
  projectKey?: string;
  tab?: ActiveTab;
  caseRef?: string;
  planId?: string;
  runId?: string;
}

const TAB_TO_SEGMENT: Record<ActiveTab, string> = {
  'test-cases': 'cases',
  'test-plans': 'plans',
  'test-runs': 'runs',
  configurations: 'configurations',
  analytics: 'analytics',
  automation: 'automation',
  settings: 'settings',
  admin: 'admin',
};

const SEGMENT_TO_TAB: Record<string, ActiveTab> = {
  cases: 'test-cases',
  'test-cases': 'test-cases',
  plans: 'test-plans',
  'test-plans': 'test-plans',
  runs: 'test-runs',
  'test-runs': 'test-runs',
  configurations: 'configurations',
  analytics: 'analytics',
  dashboards: 'analytics',
  automation: 'automation',
  settings: 'settings',
  admin: 'admin',
};

export function parseAppUrl(pathname: string): ParsedAppUrl {
  const parts = (pathname || '/')
    .split('/')
    .map((p) => decodeURIComponent(p.trim()))
    .filter(Boolean);

  if (parts.length === 0) return {};

  if (parts[0] === 'admin') {
    return { tab: 'admin' };
  }

  if (parts[0] === 'projects' && parts[1]) {
    const projectKey = parts[1];
    const segment = parts[2] || 'cases';
    const tab = SEGMENT_TO_TAB[segment] || 'test-cases';
    const entityId = parts[3];

    if (tab === 'test-cases' && entityId) {
      return { projectKey, tab, caseRef: entityId };
    }
    if (tab === 'test-plans' && entityId) {
      return { projectKey, tab, planId: entityId };
    }
    if (tab === 'test-runs' && entityId) {
      return { projectKey, tab, runId: entityId };
    }
    return { projectKey, tab };
  }

  return {};
}

export function buildAppUrl(params: {
  projectKey?: string | null;
  activeTab: ActiveTab;
  editingTestCaseId?: string | null;
  editingTestCaseNumericId?: number | null;
  activeTestPlanId?: string | null;
  activeTestRunId?: string | null;
}): string {
  if (params.activeTab === 'admin') {
    return '/admin';
  }
  if (!params.projectKey) {
    return '/';
  }

  const key = encodeURIComponent(params.projectKey);
  const seg = TAB_TO_SEGMENT[params.activeTab] || 'cases';

  if (params.activeTab === 'test-cases' && (params.editingTestCaseNumericId || params.editingTestCaseId)) {
    const ref = params.editingTestCaseNumericId
      ? String(params.editingTestCaseNumericId)
      : encodeURIComponent(params.editingTestCaseId!);
    return `/projects/${key}/cases/${ref}`;
  }
  if (params.activeTab === 'test-plans' && params.activeTestPlanId) {
    return `/projects/${key}/plans/${encodeURIComponent(params.activeTestPlanId)}`;
  }
  if (params.activeTab === 'test-runs' && params.activeTestRunId) {
    return `/projects/${key}/runs/${encodeURIComponent(params.activeTestRunId)}`;
  }

  return `/projects/${key}/${seg}`;
}
