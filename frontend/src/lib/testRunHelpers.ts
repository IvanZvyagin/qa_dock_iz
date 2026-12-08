export interface StepResultItem {
  id?: string;
  action?: string;
  expectedResult?: string;
}

export interface DefectPayloadInput {
  runTitle?: string;
  runId?: string | null;
  environment?: string | null;
  configurationName?: string | null;
  testCase?: {
    numericId?: number | null;
    title?: string;
    priority?: string;
    preConditions?: string | null;
    steps?: StepResultItem[];
  };
  stepResults?: Record<string, string>;
  actualResult?: string;
  errorLogs?: string;
  failureReason?: string;
  attachments?: Array<{ fileName: string }>;
}

const FAILURE_REASON_LABELS: Record<string, string> = {
  PRODUCT_BUG: 'Баг продукта',
  ENVIRONMENT: 'Проблема окружения',
  FLAKY: 'Нестабильный тест (Flaky)',
  OUTDATED: 'Устаревший тест-кейс',
};

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function buildClipboardScreenshotName(mimeType?: string, now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const mime = (mimeType || '').toLowerCase();
  const ext = mime.includes('jpeg') || mime.includes('jpg')
    ? 'jpg'
    : mime.includes('webp')
      ? 'webp'
      : mime.includes('gif')
        ? 'gif'
        : 'png';
  return `screenshot-${stamp}.${ext}`;
}

export function buildDefectPayload(input: DefectPayloadInput): {
  summary: string;
  description: string;
} {
  const casePrefix = input.testCase?.numericId ? `#${input.testCase.numericId} ` : '';
  const caseTitle = input.testCase?.title || 'Тест-кейс';
  const summary = `[QA Dock] ${casePrefix}${caseTitle}`.trim();

  const lines: string[] = [];
  lines.push(`Тест-кейс: ${casePrefix}${caseTitle}`);
  if (input.runTitle) {
    lines.push(`Прогон: ${input.runTitle}${input.runId ? ` (${input.runId})` : ''}`);
  } else if (input.runId) {
    lines.push(`Прогон: ${input.runId}`);
  }
  if (input.environment) {
    lines.push(`Окружение: ${input.environment}`);
  }
  if (input.configurationName) {
    lines.push(`Конфигурация: ${input.configurationName}`);
  }
  if (input.failureReason) {
    lines.push(
      `Причина: ${FAILURE_REASON_LABELS[input.failureReason] || input.failureReason}`,
    );
  }

  if (input.testCase?.preConditions?.trim()) {
    lines.push('', 'Предусловия:', input.testCase.preConditions.trim());
  }

  const steps = input.testCase?.steps || [];
  const stepResults = input.stepResults || {};
  const failedSteps = steps
    .map((step, idx) => ({
      index: idx + 1,
      step,
      status: stepResults[step.id || String(idx)],
    }))
    .filter((entry) => entry.status === 'FAILED' || entry.status === 'BLOCKED');

  if (failedSteps.length > 0) {
    lines.push('', 'Упавшие / заблокированные шаги:');
    for (const entry of failedSteps) {
      lines.push(
        `Шаг ${entry.index} [${entry.status}]: ${entry.step.action || '—'}`,
      );
      if (entry.step.expectedResult) {
        lines.push(`  Ожидаемый результат: ${entry.step.expectedResult}`);
      }
    }
  } else if (steps.length > 0) {
    lines.push('', 'Шаги воспроизведения:');
    steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step.action || '—'}`);
      if (step.expectedResult) {
        lines.push(`   Ожидаемый результат: ${step.expectedResult}`);
      }
    });
  }

  if (input.actualResult?.trim()) {
    lines.push('', 'Фактический результат:', input.actualResult.trim());
  }

  if (input.errorLogs?.trim()) {
    lines.push('', 'Логи ошибок:', input.errorLogs.trim());
  }

  if (input.attachments && input.attachments.length > 0) {
    lines.push(
      '',
      `Вложения в QA Dock (${input.attachments.length}):`,
      ...input.attachments.map((a) => `- ${a.fileName}`),
    );
  }

  return {
    summary,
    description: lines.join('\n'),
  };
}
