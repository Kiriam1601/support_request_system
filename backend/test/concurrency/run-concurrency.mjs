const BASE_URL = process.env.BASE_URL ?? 'http://host.docker.internal:3001/api';
const ADMIN_PASS = process.env.SEED_ADMIN_PASSWORD;
if (!ADMIN_PASS) throw new Error('Missing SEED_ADMIN_PASSWORD');

async function req(method, path, token, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(username, password) {
  const r = await req('POST', '/auth/login', null, { username, password });
  if (r.status !== 200) {
    throw new Error(`Login failed for ${username}: ${r.status} ${JSON.stringify(r.data)}`);
  }
  return { token: r.data.accessToken, id: r.data.user.id };
}

async function createTicket(userToken, title) {
  const r = await req('POST', '/tickets', userToken, {
    title,
    description: 'Concurrency verification ticket',
    category: 'IT',
    suggestedPriority: 'MEDIUM',
  });
  if (r.status !== 201) {
    throw new Error(`Create ticket failed: ${r.status} ${JSON.stringify(r.data)}`);
  }
  return r.data.id;
}

const sortNums = (arr) => [...arr].sort((a, b) => a - b);

async function main() {
  const admin = await login('admin', ADMIN_PASS);
  const user1 = await login('user1', 'User@12345');
  const staff1 = await login('staff1', 'Staff@12345');
  const staff2 = await login('staff2', 'Staff@12345');

  let allPassed = true;

  // CON-01: 2 PATCH /assign song song trên cùng 1 ticket NEW
  const t1 = await createTicket(user1.token, `CON-01 ${Date.now()}`);
  const r1 = await Promise.all([
    req('PATCH', `/tickets/${t1}/assign`, admin.token, {
      assigneeId: staff1.id,
      officialPriority: 'HIGH',
    }),
    req('PATCH', `/tickets/${t1}/assign`, admin.token, {
      assigneeId: staff2.id,
      officialPriority: 'LOW',
    }),
  ]);
  const s1 = sortNums(r1.map((x) => x.status));
  const detail1 = await req('GET', `/tickets/${t1}`, admin.token);
  const pass1 =
    s1[0] === 200 &&
    s1[1] === 409 &&
    detail1.data.status === 'ASSIGNED' &&
    detail1.data.statusHistories?.length === 1;
  allPassed &&= pass1;
  console.log(
    `CON-01 (ticket #${t1}): statuses=[${s1.join(', ')}], status=${detail1.data.status}, histories=${detail1.data.statusHistories?.length} => ${pass1 ? 'PASS' : 'FAIL'}`,
  );

  // CON-02: 2 PATCH /close song song trên cùng 1 ticket RESOLVED
  const t2 = await createTicket(user1.token, `CON-02 ${Date.now()}`);
  await req('PATCH', `/tickets/${t2}/assign`, admin.token, { assigneeId: staff1.id });
  await req('PATCH', `/tickets/${t2}/accept`, staff1.token);
  await req('PATCH', `/tickets/${t2}/resolve`, staff1.token);
  const r2 = await Promise.all([
    req('PATCH', `/tickets/${t2}/close`, user1.token),
    req('PATCH', `/tickets/${t2}/close`, user1.token),
  ]);
  const s2 = sortNums(r2.map((x) => x.status));
  const detail2 = await req('GET', `/tickets/${t2}`, admin.token);
  const pass2 =
    s2[0] === 200 &&
    s2[1] === 409 &&
    detail2.data.status === 'CLOSED' &&
    detail2.data.statusHistories?.length === 4;
  allPassed &&= pass2;
  console.log(
    `CON-02 (ticket #${t2}): statuses=[${s2.join(', ')}], status=${detail2.data.status}, histories=${detail2.data.statusHistories?.length} => ${pass2 ? 'PASS' : 'FAIL'}`,
  );

  // CON-03: PATCH /close song song với POST /comments (đồng bộ bằng SELECT ... FOR UPDATE)
  const t3 = await createTicket(user1.token, `CON-03 ${Date.now()}`);
  await req('PATCH', `/tickets/${t3}/assign`, admin.token, { assigneeId: staff1.id });
  await req('PATCH', `/tickets/${t3}/accept`, staff1.token);
  await req('PATCH', `/tickets/${t3}/resolve`, staff1.token);
  const [closeRes, cmtRes] = await Promise.all([
    req('PATCH', `/tickets/${t3}/close`, user1.token),
    req('POST', `/tickets/${t3}/comments`, staff1.token, { content: 'Race comment' }),
  ]);
  const detail3 = await req('GET', `/tickets/${t3}`, admin.token);
  const cmts3 = await req('GET', `/tickets/${t3}/comments`, admin.token);
  const expectedCmtCount = cmtRes.status === 201 ? 1 : 0;
  const pass3 =
    closeRes.status === 200 &&
    [201, 409].includes(cmtRes.status) &&
    detail3.data.status === 'CLOSED' &&
    detail3.data.statusHistories?.length === 4 &&
    cmts3.data?.length === expectedCmtCount;
  allPassed &&= pass3;
  console.log(
    `CON-03 (ticket #${t3}): close=${closeRes.status}, comment=${cmtRes.status}, status=${detail3.data.status}, histories=${detail3.data.statusHistories?.length}, comments=${cmts3.data?.length} => ${pass3 ? 'PASS' : 'FAIL'}`,
  );

  console.log(
    `\nSQL verify:\ndocker compose exec db-test psql -U test_user -d ticket_test -c "SELECT ticket_id, from_status, to_status FROM status_histories WHERE ticket_id IN (${t1}, ${t2}, ${t3}) ORDER BY ticket_id, id;"`,
  );

  if (!allPassed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});