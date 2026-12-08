import { getPriorityLabel, getStatusLabel } from './utils';

const FAILURE_REASON_LABELS: Record<string, string> = {
  PRODUCT_BUG: 'Баг продукта',
  ENVIRONMENT: 'Проблема окружения',
  FLAKY: 'Нестабильный тест (Flaky)',
  OUTDATED: 'Устаревший тест-кейс',
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileName(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'report'
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getStatusBadgeCss(status: string): string {
  switch (status) {
    case 'PASSED':
      return 'background:#dcfce7;color:#166534;border:1px solid #86efac;';
    case 'FAILED':
      return 'background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;';
    case 'BLOCKED':
      return 'background:#ffedd5;color:#9a3412;border:1px solid #fdba74;';
    case 'SKIPPED':
      return 'background:#fef3c7;color:#92400e;border:1px solid #fcd34d;';
    default:
      return 'background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;';
  }
}

export function buildTestRunHtmlReport(run: any, projectName?: string): string {
  const results = run?.testResults || [];
  const stats = run?.stats || {
    total: results.length,
    passed: results.filter((r: any) => r.status === 'PASSED').length,
    failed: results.filter((r: any) => r.status === 'FAILED').length,
    blocked: results.filter((r: any) => r.status === 'BLOCKED').length,
    skipped: results.filter((r: any) => r.status === 'SKIPPED').length,
    notStarted: results.filter((r: any) => r.status === 'NOT_STARTED').length,
    passRate:
      results.length > 0
        ? `${((results.filter((r: any) => r.status === 'PASSED').length / results.length) * 100).toFixed(1)}%`
        : '0%',
  };

  const rowsHtml = results
    .map((r: any, idx: number) => {
      const idLabel = r.testCase?.numericId ? `#${r.testCase.numericId}` : `#${idx + 1}`;
      const cfgName = r.configuration?.name || r.testPoint?.configuration?.name || '—';
      const reason = r.failureReason ? FAILURE_REASON_LABELS[r.failureReason] || r.failureReason : '—';
      const defectCell = r.defectUrl
        ? `<a href="${escapeHtml(r.defectUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.defectUrl)}</a>`
        : '—';
      return `<tr>
        <td class="mono">${escapeHtml(idLabel)}</td>
        <td><strong>${escapeHtml(r.testCase?.title || '—')}</strong></td>
        <td>${escapeHtml(cfgName)}</td>
        <td><span class="badge" style="${getStatusBadgeCss(r.status)}">${escapeHtml(getStatusLabel(r.status))}</span></td>
        <td>${escapeHtml(getPriorityLabel(r.testCase?.priority))}</td>
        <td>${escapeHtml(reason)}</td>
        <td>${escapeHtml(r.actualResult || r.errorLogs || '—')}</td>
        <td>${defectCell}</td>
      </tr>`;
    })
    .join('\n');

  const generatedAt = new Date().toLocaleString('ru-RU');

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>Отчёт по прогону — ${escapeHtml(run?.title || 'QA Dock')}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
  .wrap { max-width: 1200px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
  h1 { margin: 0 0 6px; font-size: 20px; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 20px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #f8fafc; }
  .card-label { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .card-val { font-size: 22px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .mono { font-family: ui-monospace, SFMono-Regular, monospace; white-space: nowrap; }
  .badge { display: inline-flex; align-items: center; white-space: nowrap; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>Отчёт по тестовому прогону: ${escapeHtml(run?.title || 'Без названия')}</h1>
    <div class="meta">Проект: ${escapeHtml(projectName || 'QA Dock')} • Окружение: ${escapeHtml(run?.environment || 'Default')} • Сформирован: ${escapeHtml(generatedAt)}</div>
    <div class="cards">
      <div class="card"><div class="card-label">Всего</div><div class="card-val">${stats.total}</div></div>
      <div class="card"><div class="card-label">Успешно</div><div class="card-val" style="color:#16a34a">${stats.passed}</div></div>
      <div class="card"><div class="card-label">Провалено</div><div class="card-val" style="color:#dc2626">${stats.failed}</div></div>
      <div class="card"><div class="card-label">Заблокировано</div><div class="card-val" style="color:#ea580c">${stats.blocked}</div></div>
      <div class="card"><div class="card-label">В ожидании</div><div class="card-val" style="color:#64748b">${stats.notStarted ?? 0}</div></div>
      <div class="card"><div class="card-label">Успешность</div><div class="card-val" style="color:#4f46e5">${escapeHtml(stats.passRate)}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>ID</th><th>Тест-кейс</th><th>Конфигурация</th><th>Статус</th><th>Приоритет</th><th>Причина</th><th>Комментарий / Логи</th><th>Дефект</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
</body>
</html>`;
}

export function buildTestPlanHtmlReport(plan: any, projectName?: string): string {
  const points = plan?.testPoints || [];
  const total = points.length;
  const passed = points.filter((p: any) => p.status === 'PASSED').length;
  const failed = points.filter((p: any) => p.status === 'FAILED').length;
  const blocked = points.filter((p: any) => p.status === 'BLOCKED').length;
  const notStarted = points.filter((p: any) => p.status === 'NOT_STARTED').length;
  const passRate = total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '0%';

  const rowsHtml = points
    .map((pt: any, idx: number) => {
      const idLabel = pt.testCase?.numericId ? `#${pt.testCase.numericId}` : `#${idx + 1}`;
      return `<tr>
        <td class="mono">${escapeHtml(idLabel)}</td>
        <td><strong>${escapeHtml(pt.testCase?.title || '—')}</strong></td>
        <td>${escapeHtml(pt.testPlanSuite?.name || 'Основной набор')}</td>
        <td>${escapeHtml(pt.configuration?.name || '—')}</td>
        <td>${escapeHtml(pt.assignee?.name || 'Не назначен')}</td>
        <td><span class="badge" style="${getStatusBadgeCss(pt.status)}">${escapeHtml(getStatusLabel(pt.status))}</span></td>
        <td class="mono">v${escapeHtml(pt.testCaseVersion ?? 1)}</td>
      </tr>`;
    })
    .join('\n');

  const generatedAt = new Date().toLocaleString('ru-RU');

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>Отчёт по тест-плану — ${escapeHtml(plan?.title || 'QA Dock')}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
  .wrap { max-width: 1200px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
  h1 { margin: 0 0 6px; font-size: 20px; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 20px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #f8fafc; }
  .card-label { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .card-val { font-size: 22px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .mono { font-family: ui-monospace, SFMono-Regular, monospace; white-space: nowrap; }
  .badge { display: inline-flex; align-items: center; white-space: nowrap; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>Отчёт по тест-плану: ${escapeHtml(plan?.title || 'Без названия')}</h1>
    <div class="meta">Проект: ${escapeHtml(projectName || 'QA Dock')}${plan?.build ? ` • Сборка: ${escapeHtml(plan.build)}` : ''} • Сформирован: ${escapeHtml(generatedAt)}</div>
    <div class="cards">
      <div class="card"><div class="card-label">Точек</div><div class="card-val">${total}</div></div>
      <div class="card"><div class="card-label">Успешно</div><div class="card-val" style="color:#16a34a">${passed}</div></div>
      <div class="card"><div class="card-label">Провалено</div><div class="card-val" style="color:#dc2626">${failed}</div></div>
      <div class="card"><div class="card-label">Заблокировано</div><div class="card-val" style="color:#ea580c">${blocked}</div></div>
      <div class="card"><div class="card-label">В ожидании</div><div class="card-val" style="color:#64748b">${notStarted}</div></div>
      <div class="card"><div class="card-label">Успешность</div><div class="card-val" style="color:#4f46e5">${escapeHtml(passRate)}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>ID</th><th>Тест-кейс</th><th>Набор</th><th>Конфигурация</th><th>Исполнитель</th><th>Статус</th><th>Версия</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
</body>
</html>`;
}

export function exportTestRunToHtml(run: any, projectName?: string) {
  const html = buildTestRunHtmlReport(run, projectName);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `run-report-${sanitizeFileName(run?.title || 'run')}.html`);
}

export function exportTestPlanToHtml(plan: any, projectName?: string) {
  const html = buildTestPlanHtmlReport(plan, projectName);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `plan-report-${sanitizeFileName(plan?.title || 'plan')}.html`);
}

export async function exportTestRunToXlsx(run: any, projectName?: string) {
  const XLSX = await import('xlsx');
  const results = run?.testResults || [];
  const stats = run?.stats || { total: results.length, passed: 0, failed: 0, blocked: 0, skipped: 0, notStarted: 0, passRate: '0%' };

  const summaryRows = [
    ['Параметр', 'Значение'],
    ['Проект', projectName || 'QA Dock'],
    ['Тестовый прогон', run?.title || ''],
    ['Окружение', run?.environment || 'Default'],
    ['Всего кейсов', stats.total],
    ['Успешно', stats.passed],
    ['Провалено', stats.failed],
    ['Заблокировано', stats.blocked],
    ['Пропущено', stats.skipped],
    ['В ожидании', stats.notStarted ?? 0],
    ['Успешность', stats.passRate],
    ['Сформирован', new Date().toLocaleString('ru-RU')],
  ];

  const detailRows = results.map((r: any, idx: number) => ({
    ID: r.testCase?.numericId ? `#${r.testCase.numericId}` : `#${idx + 1}`,
    'Тест-кейс': r.testCase?.title || '',
    Конфигурация: r.configuration?.name || r.testPoint?.configuration?.name || '',
    Статус: getStatusLabel(r.status),
    Приоритет: getPriorityLabel(r.testCase?.priority),
    'Причина падения': r.failureReason ? FAILURE_REASON_LABELS[r.failureReason] || r.failureReason : '',
    'Фактический результат': r.actualResult || '',
    'Логи ошибок': r.errorLogs || '',
    Дефект: r.defectUrl || '',
    'Вложения (шт.)': r.attachments?.length || 0,
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  const wsDetails = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Сводка');
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Результаты');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `run-report-${sanitizeFileName(run?.title || 'run')}.xlsx`);
}

export async function exportTestPlanToXlsx(plan: any, projectName?: string) {
  const XLSX = await import('xlsx');
  const points = plan?.testPoints || [];
  const total = points.length;
  const passed = points.filter((p: any) => p.status === 'PASSED').length;
  const failed = points.filter((p: any) => p.status === 'FAILED').length;
  const blocked = points.filter((p: any) => p.status === 'BLOCKED').length;
  const notStarted = points.filter((p: any) => p.status === 'NOT_STARTED').length;

  const summaryRows = [
    ['Параметр', 'Значение'],
    ['Проект', projectName || 'QA Dock'],
    ['Тест-план', plan?.title || ''],
    ['Сборка', plan?.build || ''],
    ['Всего точек', total],
    ['Успешно', passed],
    ['Провалено', failed],
    ['Заблокировано', blocked],
    ['В ожидании', notStarted],
    ['Успешность', total > 0 ? `${((passed / total) * 100).toFixed(1)}%` : '0%'],
    ['Сформирован', new Date().toLocaleString('ru-RU')],
  ];

  const detailRows = points.map((pt: any, idx: number) => ({
    ID: pt.testCase?.numericId ? `#${pt.testCase.numericId}` : `#${idx + 1}`,
    'Тест-кейс': pt.testCase?.title || '',
    Набор: pt.testPlanSuite?.name || 'Основной набор',
    Конфигурация: pt.configuration?.name || '',
    Исполнитель: pt.assignee?.name || 'Не назначен',
    Статус: getStatusLabel(pt.status),
    Версия: `v${pt.testCaseVersion ?? 1}`,
  }));

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  const wsDetails = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Сводка');
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Точки тестирования');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `plan-report-${sanitizeFileName(plan?.title || 'plan')}.xlsx`);
}
