import { performance } from 'node:perf_hooks';

const BASE_URL = process.env.BASE_URL ?? 'http://host.docker.internal:3001/api';
const ADMIN_PASS = process.env.SEED_ADMIN_PASSWORD;
const N = 20;

if (!ADMIN_PASS) {
  throw new Error('Missing SEED_ADMIN_PASSWORD');
}

async function call(method, path, token, body) {
  const t0 = performance.now();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  await res.text();
  return { status: res.status, ms: performance.now() - t0 };
}

function summarize(name, results, expectedStatus) {
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const errors = results.filter((r) => r.status !== expectedStatus).length;
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const p95 = times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)];
  return `| ${name} | ${N} | ${times[0].toFixed(1)} | ${avg.toFixed(1)} | ${p95.toFixed(1)} | ${times.at(-1).toFixed(1)} | ${((errors / N) * 100).toFixed(1)}% |`;
}

async function loginRaw(username, password) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const json = await res.json().catch(() => ({}));
  if (res.status !== 200) {
    throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(json)}`);
  }
  return { token: json.accessToken, id: json.user.id };
}

async function main() {
  const admin = await loginRaw('admin', ADMIN_PASS);
  const user1 = await loginRaw('user1', 'User@12345');
  const staff1 = await loginRaw('staff1', 'Staff@12345');

  const assignIds = [];
  for (let i = 0; i < N; i++) {
    const res = await fetch(`${BASE_URL}/tickets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${user1.token}`,
      },
      body: JSON.stringify({
        title: `Bench assign #${i}`,
        description: 'Pre-created for assign benchmark',
        category: 'MAINTENANCE',
        suggestedPriority: 'LOW',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status !== 201) {
      throw new Error(`Pre-create ticket failed at #${i}: ${res.status} ${JSON.stringify(json)}`);
    }
    assignIds.push(json.id);
  }
  const commentTicketId = assignIds[0];

  const loginRes = [];
  const createRes = [];
  const listRes = [];
  const assignRes = [];
  const commentRes = [];

  for (let i = 0; i < N; i++) {
    loginRes.push(await call('POST', '/auth/login', null, { username: 'user1', password: 'User@12345' }));
    createRes.push(await call('POST', '/tickets', user1.token, {
      title: `Bench create #${i}`,
      description: 'Latency measurement payload',
      category: 'IT',
      suggestedPriority: 'HIGH',
    }));
    listRes.push(await call('GET', '/tickets?page=1&pageSize=20&effectivePriority=HIGH', admin.token));
    assignRes.push(await call('PATCH', `/tickets/${assignIds[i]}/assign`, admin.token, {
      assigneeId: staff1.id,
      officialPriority: 'MEDIUM',
    }));
    commentRes.push(await call('POST', `/tickets/${commentTicketId}/comments`, staff1.token, {
      content: `Benchmark comment #${i}`,
    }));
  }

  console.log('| API | Lan lap | Min (ms) | Avg (ms) | P95 (ms) | Max (ms) | Loi |');
  console.log('|---|---|---|---|---|---|---|');
  console.log(summarize('POST /api/auth/login', loginRes, 200));
  console.log(summarize('POST /api/tickets', createRes, 201));
  console.log(summarize('GET /api/tickets (loc/phan trang)', listRes, 200));
  console.log(summarize('PATCH /api/tickets/:id/assign', assignRes, 200));
  console.log(summarize('POST /api/tickets/:id/comments', commentRes, 201));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});