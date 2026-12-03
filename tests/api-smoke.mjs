import assert from 'node:assert/strict';

const BASE_URL = process.env.API_URL || 'http://localhost:4000/api/v1';

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function run() {
  const ts = Date.now();
  const adminEmail = `smoke_admin_${ts}@example.com`;
  const qaEmail = `smoke_qa_${ts}@example.com`;

  console.log('1. Registering admin & QA users...');
  const regAdmin = await req('/auth/register', {
    method: 'POST',
    body: { name: 'Smoke Admin', email: adminEmail, password: 'Password123!' },
  });
  assert.equal(regAdmin.status, 201, `Admin register failed: ${JSON.stringify(regAdmin.data)}`);
  const adminToken = regAdmin.data.accessToken;

  const regQa = await req('/auth/register', {
    method: 'POST',
    body: { name: 'Smoke QA', email: qaEmail, password: 'Password123!' },
  });
  assert.equal(regQa.status, 201, `QA register failed: ${JSON.stringify(regQa.data)}`);
  const qaToken = regQa.data.accessToken;

  console.log('2. Creating project & adding QA member...');
  const prjRes = await req('/projects', {
    method: 'POST',
    token: adminToken,
    body: { name: `Smoke Project ${ts}`, key: `SMK${String(ts).slice(-4)}` },
  });
  assert.equal(prjRes.status, 201);
  const projectId = prjRes.data.id;

  const addMember = await req(`/projects/${projectId}/members`, {
    method: 'POST',
    token: adminToken,
    body: { email: qaEmail, role: 'QA_ENGINEER' },
  });
  assert.equal(addMember.status, 201);

  console.log('3. Importing Test IT cases...');
  const impRes = await req(`/projects/${projectId}/test-cases/import`, {
    method: 'POST',
    token: adminToken,
    body: {
      items: [
        {
          title: 'Smoke Login Case',
          sectionName: 'Auth',
          priority: 'HIGH',
          status: 'READY',
          tags: ['smoke'],
          steps: [{ action: 'Open login', expectedResult: 'Login form shown' }],
        },
      ],
    },
  });
  assert.equal(impRes.status, 201);
  assert.equal(impRes.data.imported, 1);

  const casesRes = await req(`/projects/${projectId}/test-cases`, { token: adminToken });
  assert.equal(casesRes.status, 200);
  const caseId = casesRes.data.items[0].id;
  assert.equal(casesRes.data.items[0].numericId, 100001);

  console.log('4. Creating configuration, test plan, suite, points & launching run...');
  const cfgRes = await req(`/projects/${projectId}/configurations`, {
    method: 'POST',
    token: adminToken,
    body: { name: 'Chrome / Win11', isDefault: true, capabilities: { Browser: 'Chrome' } },
  });
  assert.equal(cfgRes.status, 201);

  const planRes = await req(`/projects/${projectId}/test-plans`, {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Smoke Plan',
      testCaseIds: [caseId],
      configurationIds: [cfgRes.data.id],
    },
  });
  assert.equal(planRes.status, 201);
  const planId = planRes.data.id;
  assert.equal(planRes.data.testPoints.length, 1);

  const runRes = await req(`/projects/${projectId}/test-plans/${planId}/run`, {
    method: 'POST',
    token: adminToken,
    body: { title: 'Smoke Run' },
  });
  assert.equal(runRes.status, 201);
  const runId = runRes.data.id;

  console.log('5. Verifying non-admin gets 403 on delete...');
  const delRunQa = await req(`/projects/${projectId}/test-runs/${runId}`, {
    method: 'DELETE',
    token: qaToken,
  });
  assert.equal(delRunQa.status, 403);

  const delPlanQa = await req(`/projects/${projectId}/test-plans/${planId}`, {
    method: 'DELETE',
    token: qaToken,
  });
  assert.equal(delPlanQa.status, 403);

  const delPrjQa = await req(`/projects/${projectId}`, {
    method: 'DELETE',
    token: qaToken,
  });
  assert.equal(delPrjQa.status, 403);

  console.log('6. Verifying admin can delete run, plan, and project...');
  const delRunAdmin = await req(`/projects/${projectId}/test-runs/${runId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRunAdmin.status, 200);

  const delPlanAdmin = await req(`/projects/${projectId}/test-plans/${planId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delPlanAdmin.status, 200);

  const delPrjAdmin = await req(`/projects/${projectId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delPrjAdmin.status, 200);

  console.log('7. Cleaning up temporary smoke users...');
  const delAdminUser = await req('/auth/me', { method: 'DELETE', token: adminToken });
  assert.equal(delAdminUser.status, 200);
  const delQaUser = await req('/auth/me', { method: 'DELETE', token: qaToken });
  assert.equal(delQaUser.status, 200);

  console.log('ALL API SMOKE TESTS PASSED!');
}

run().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
