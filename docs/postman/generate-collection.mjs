import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseUrl(rawPath) {
  const [pathPart, queryPart] = rawPath.split('?');
  const url = {
    raw: `{{baseUrl}}${rawPath}`,
    host: ['{{baseUrl}}'],
    path: pathPart.split('/').filter(Boolean),
  };
  if (queryPart) {
    url.query = queryPart.split('&').map((pair) => {
      const idx = pair.indexOf('=');
      return idx === -1
        ? { key: pair, value: '' }
        : { key: pair.slice(0, idx), value: pair.slice(idx + 1) };
    });
  }
  return url;
}

function makeReq({
  name,
  method,
  path,
  tokenVar,
  body,
  expectStatus,
  expectProblem = false,
  preScript = [],
  extraTests = [],
}) {
  const header = [];
  if (tokenVar) {
    header.push({ key: 'Authorization', value: `Bearer {{${tokenVar}}}` });
  }
  if (body !== undefined) {
    header.push({ key: 'Content-Type', value: 'application/json' });
  }

  const testLines = [
    `pm.test("Status code is ${expectStatus}", () => { pm.response.to.have.status(${expectStatus}); });`,
    'pm.test("No passwordHash leaked", () => { pm.expect(pm.response.text()).to.not.include("passwordHash"); });',
    'pm.test("Response time < 3000ms", () => { pm.expect(pm.response.responseTime).to.be.below(3000); });',
  ];

  if (expectProblem) {
    testLines.push(
      'pm.test("RFC 9457 Problem Details", () => {',
      '  pm.expect(pm.response.headers.get("Content-Type")).to.include("application/problem+json");',
      '  const err = pm.response.json();',
      '  pm.expect(err).to.include.all.keys("type", "title", "status", "detail", "instance");',
      `  pm.expect(err.status).to.eql(${expectStatus});`,
      '});',
    );
  }
  testLines.push(...extraTests);

  const event = [];
  if (preScript.length > 0) {
    event.push({
      listen: 'prerequest',
      script: { type: 'text/javascript', exec: preScript },
    });
  }
  event.push({
    listen: 'test',
    script: { type: 'text/javascript', exec: testLines },
  });

  const request = { method, header, url: parseUrl(path) };
  if (body !== undefined) {
    request.body = {
      mode: 'raw',
      raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2),
      options: { raw: { language: 'json' } },
    };
  }

  return { name, request, event };
}

function loginSaveTests(prefix) {
  return [
    'const res = pm.response.json();',
    'pm.expect(res).to.have.property("accessToken");',
    `pm.environment.set("${prefix}Token", res.accessToken);`,
    `pm.environment.set("${prefix}Id", String(res.user.id));`,
  ];
}

const same401Detail = [
  'pm.expect(pm.response.json().detail).to.eql("Invalid credentials");',
];

const collection = {
  info: {
    name: 'HK261 Support Request System API (6 Test Groups)',
    description:
      'Integration, RBAC, OWASP Authorization/IDOR, FSM & RFC 9457 tests for support_request_system.',
    schema:
      'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: [
    {
      name: '01. Auth & Revocation',
      item: [
        makeReq({
          name: 'AUTH-01 Login admin',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'admin', password: '{{adminPassword}}' },
          expectStatus: 200,
          preScript: ['pm.environment.set("runSuffix", String(Date.now()));'],
          extraTests: loginSaveTests('admin'),
        }),
        makeReq({
          name: 'AUTH-02 Login user1',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'user1', password: 'User@12345' },
          expectStatus: 200,
          extraTests: loginSaveTests('user1'),
        }),
        makeReq({
          name: 'AUTH-03 Login user2',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'user2', password: 'User@12345' },
          expectStatus: 200,
          extraTests: loginSaveTests('user2'),
        }),
        makeReq({
          name: 'AUTH-04 Login staff1',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'staff1', password: 'Staff@12345' },
          expectStatus: 200,
          extraTests: loginSaveTests('staff1'),
        }),
        makeReq({
          name: 'AUTH-05 Login staff2',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'staff2', password: 'Staff@12345' },
          expectStatus: 200,
          extraTests: loginSaveTests('staff2'),
        }),
        makeReq({
          name: 'AUTH-06 Wrong password returns unified 401',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'admin', password: 'WrongPassword!' },
          expectStatus: 401,
          expectProblem: true,
          extraTests: same401Detail,
        }),
        makeReq({
          name: 'AUTH-07 Unknown user returns unified 401',
          method: 'POST',
          path: '/auth/login',
          body: { username: 'nonexistent_user_xyz', password: 'WrongPassword!' },
          expectStatus: 401,
          expectProblem: true,
          extraTests: same401Detail,
        }),
        makeReq({
          name: 'AUTH-08 Missing token returns 401',
          method: 'GET',
          path: '/tickets',
          expectStatus: 401,
          expectProblem: true,
        }),
      ],
    },
    {
      name: '02. Accounts & SEC-04',
      item: [
        makeReq({
          name: 'ACC-00 Static route GET /accounts/me',
          method: 'GET',
          path: '/accounts/me',
          tokenVar: 'user1Token',
          expectStatus: 200,
          extraTests: [
            'pm.expect(pm.response.json().id).to.eql(Number(pm.environment.get("user1Id")));',
          ],
        }),
        makeReq({
          name: 'ACC-01 Duplicate username returns 409',
          method: 'POST',
          path: '/accounts',
          tokenVar: 'adminToken',
          body: {
            username: 'user1',
            password: 'Password@123',
            fullName: 'Duplicate User',
            role: 'USER',
          },
          expectStatus: 409,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-02 Block mass-assignment role on PATCH /accounts/:id',
          method: 'PATCH',
          path: '/accounts/{{user1Id}}',
          tokenVar: 'adminToken',
          body: { role: 'ADMIN' },
          expectStatus: 400,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-03 USER denied GET /accounts',
          method: 'GET',
          path: '/accounts',
          tokenVar: 'user1Token',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-04 Block deactivate ADMIN account',
          method: 'PATCH',
          path: '/accounts/{{adminId}}/deactivate',
          tokenVar: 'adminToken',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-05 Create temp_u1 (USER)',
          method: 'POST',
          path: '/accounts',
          tokenVar: 'adminToken',
          body: {
            username: 'temp_u1_{{runSuffix}}',
            password: 'Password@123',
            fullName: 'Temp User With Ticket',
            role: 'USER',
          },
          expectStatus: 201,
          extraTests: [
            'pm.environment.set("tempUser1Id", String(pm.response.json().id));',
          ],
        }),
        makeReq({
          name: 'ACC-06 Login temp_u1',
          method: 'POST',
          path: '/auth/login',
          body: {
            username: 'temp_u1_{{runSuffix}}',
            password: 'Password@123',
          },
          expectStatus: 200,
          extraTests: [
            'pm.environment.set("tempUser1Token", pm.response.json().accessToken);',
          ],
        }),
        makeReq({
          name: 'ACC-07 temp_u1 creates open ticket',
          method: 'POST',
          path: '/tickets',
          tokenVar: 'tempUser1Token',
          body: {
            title: 'Open ticket blocking deactivation',
            description: 'Must block account deactivation with 409.',
            category: 'IT',
            suggestedPriority: 'LOW',
          },
          expectStatus: 201,
        }),
        makeReq({
          name: 'ACC-08 Block deactivate account with unclosed ticket',
          method: 'PATCH',
          path: '/accounts/{{tempUser1Id}}/deactivate',
          tokenVar: 'adminToken',
          expectStatus: 409,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-09 Create temp_u2 (no tickets)',
          method: 'POST',
          path: '/accounts',
          tokenVar: 'adminToken',
          body: {
            username: 'temp_u2_{{runSuffix}}',
            password: 'Password@123',
            fullName: 'Temp User Revocation',
            role: 'USER',
          },
          expectStatus: 201,
          extraTests: [
            'pm.environment.set("tempUser2Id", String(pm.response.json().id));',
          ],
        }),
        makeReq({
          name: 'ACC-10 Login temp_u2',
          method: 'POST',
          path: '/auth/login',
          body: {
            username: 'temp_u2_{{runSuffix}}',
            password: 'Password@123',
          },
          expectStatus: 200,
          extraTests: [
            'pm.environment.set("tempUser2Token", pm.response.json().accessToken);',
          ],
        }),
        makeReq({
          name: 'ACC-11 Deactivate temp_u2 succeeds',
          method: 'PATCH',
          path: '/accounts/{{tempUser2Id}}/deactivate',
          tokenVar: 'adminToken',
          expectStatus: 200,
          extraTests: [
            'pm.expect(pm.response.json().isActive).to.eql(false);',
          ],
        }),
        makeReq({
          name: 'ACC-12 SEC-04 Revoked JWT rejected with 401',
          method: 'GET',
          path: '/accounts/me',
          tokenVar: 'tempUser2Token',
          expectStatus: 401,
          expectProblem: true,
        }),
        makeReq({
          name: 'ACC-13 Deactivated user login returns unified 401',
          method: 'POST',
          path: '/auth/login',
          body: {
            username: 'temp_u2_{{runSuffix}}',
            password: 'Password@123',
          },
          expectStatus: 401,
          expectProblem: true,
          extraTests: same401Detail,
        }),
      ],
    },
    {
      name: '03. Tickets & IDOR',
      item: [
        makeReq({
          name: 'TKT-01 Reject mass-assignment status on create',
          method: 'POST',
          path: '/tickets',
          tokenVar: 'user1Token',
          body: {
            title: 'Attempt closed creation',
            description: 'Should be rejected by ValidationPipe.',
            category: 'IT',
            suggestedPriority: 'LOW',
            status: 'CLOSED',
          },
          expectStatus: 400,
          expectProblem: true,
        }),
        makeReq({
          name: 'TKT-02 USER creates valid ticket (NEW)',
          method: 'POST',
          path: '/tickets',
          tokenVar: 'user1Token',
          body: {
            title: 'Postman FSM ticket {{runSuffix}}',
            description: 'Ticket created for integration verification.',
            category: 'IT',
            suggestedPriority: 'MEDIUM',
          },
          expectStatus: 201,
          extraTests: [
            'const t = pm.response.json();',
            'pm.expect(t.status).to.eql("NEW");',
            'pm.expect(t.assigneeId).to.eql(null);',
            'pm.expect(t.officialPriority).to.eql(null);',
            'pm.expect(t.effectivePriority).to.eql("MEDIUM");',
            'pm.environment.set("ticketId", String(t.id));',
          ],
        }),
        makeReq({
          name: 'TKT-03 Filter by status, category, effectivePriority',
          method: 'GET',
          path: '/tickets?page=1&pageSize=10&status=NEW&category=IT&effectivePriority=MEDIUM',
          tokenVar: 'adminToken',
          expectStatus: 200,
          extraTests: [
            'const body = pm.response.json();',
            'pm.expect(body).to.have.all.keys("data", "meta");',
            'pm.expect(body.data.length).to.be.above(0);',
            'body.data.forEach((t) => {',
            '  pm.expect(t.status).to.eql("NEW");',
            '  pm.expect(t.category).to.eql("IT");',
            '  pm.expect(t.effectivePriority).to.eql("MEDIUM");',
            '});',
          ],
        }),
        makeReq({
          name: 'TKT-04 Reject invalid status filter',
          method: 'GET',
          path: '/tickets?status=ABC',
          tokenVar: 'adminToken',
          expectStatus: 400,
          expectProblem: true,
        }),
        makeReq({
          name: 'TKT-05 IDOR user2 denied GET /tickets/:id of user1',
          method: 'GET',
          path: '/tickets/{{ticketId}}',
          tokenVar: 'user2Token',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'TKT-06 Non-ADMIN assigneeId query param ignored',
          method: 'GET',
          path: '/tickets?page=1&pageSize=20&assigneeId={{staff2Id}}',
          tokenVar: 'user1Token',
          expectStatus: 200,
          extraTests: [
            'const items = pm.response.json().data;',
            'const u1 = Number(pm.environment.get("user1Id"));',
            'const s2 = Number(pm.environment.get("staff2Id"));',
            'pm.expect(items.every((t) => t.creatorId === u1)).to.be.true;',
            'pm.expect(items.some((t) => t.assigneeId !== s2)).to.be.true;',
          ],
        }),
      ],
    },
    {
      name: '04. FSM Transitions',
      item: [
        makeReq({
          name: 'FSM-01 Reject skip NEW -> RESOLVED (409)',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/resolve',
          tokenVar: 'staff1Token',
          expectStatus: 409,
          expectProblem: true,
        }),
        makeReq({
          name: 'FSM-02 ADMIN assign NEW -> ASSIGNED',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/assign',
          tokenVar: 'adminToken',
          body: '{\n  "assigneeId": {{staff1Id}},\n  "officialPriority": "HIGH"\n}',
          expectStatus: 200,
          extraTests: [
            'const t = pm.response.json();',
            'pm.expect(t.status).to.eql("ASSIGNED");',
            'pm.expect(t.officialPriority).to.eql("HIGH");',
            'pm.expect(t.effectivePriority).to.eql("HIGH");',
            'pm.expect(t.statusHistories.length).to.eql(1);',
          ],
        }),
        makeReq({
          name: 'FSM-03 Unassigned staff2 forbidden from accept (403)',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/accept',
          tokenVar: 'staff2Token',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'FSM-04 staff1 accept ASSIGNED -> IN_PROGRESS',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/accept',
          tokenVar: 'staff1Token',
          expectStatus: 200,
          extraTests: [
            'const t = pm.response.json();',
            'pm.expect(t.status).to.eql("IN_PROGRESS");',
            'pm.expect(t.statusHistories.length).to.eql(2);',
          ],
        }),
        makeReq({
          name: 'FSM-05 staff1 resolve IN_PROGRESS -> RESOLVED',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/resolve',
          tokenVar: 'staff1Token',
          expectStatus: 200,
          extraTests: [
            'const t = pm.response.json();',
            'pm.expect(t.status).to.eql("RESOLVED");',
            'pm.expect(t.statusHistories.length).to.eql(3);',
          ],
        }),
        makeReq({
          name: 'FSM-06 ADMIN forbidden from closing ticket (403)',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/close',
          tokenVar: 'adminToken',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'FSM-07 user1 close RESOLVED -> CLOSED',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/close',
          tokenVar: 'user1Token',
          expectStatus: 200,
          extraTests: [
            'const t = pm.response.json();',
            'pm.expect(t.status).to.eql("CLOSED");',
            'pm.expect(t.statusHistories.length).to.eql(4);',
          ],
        }),
        makeReq({
          name: 'FSM-08 Reject reopen CLOSED -> ASSIGNED (409)',
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/assign',
          tokenVar: 'adminToken',
          body: '{\n  "assigneeId": {{staff1Id}}\n}',
          expectStatus: 409,
          expectProblem: true,
        }),
      ],
    },
    {
      name: '05. Comments',
      item: [
        makeReq({
          name: 'CMT-01 Create ticket for comments',
          method: 'POST',
          path: '/tickets',
          tokenVar: 'user1Token',
          body: {
            title: 'Postman comment ticket {{runSuffix}}',
            description: 'Testing static comment permissions.',
            category: 'ADMINISTRATIVE',
            suggestedPriority: 'LOW',
          },
          expectStatus: 201,
          extraTests: [
            'pm.environment.set("commentTicketId", String(pm.response.json().id));',
          ],
        }),
        makeReq({
          name: 'CMT-02 Assign comment ticket to staff1',
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          tokenVar: 'adminToken',
          body: '{\n  "assigneeId": {{staff1Id}}\n}',
          expectStatus: 200,
        }),
        makeReq({
          name: 'CMT-03 user1 posts comment',
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'user1Token',
          body: { content: 'Creator comment on open ticket.' },
          expectStatus: 201,
        }),
        makeReq({
          name: 'CMT-04 staff1 posts comment',
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'staff1Token',
          body: { content: 'Assignee reply on open ticket.' },
          expectStatus: 201,
        }),
        makeReq({
          name: 'CMT-05 ADMIN forbidden from posting comment (403)',
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'adminToken',
          body: { content: 'Admin should be blocked.' },
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'CMT-06 Unrelated user2 forbidden from posting comment (403)',
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'user2Token',
          body: { content: 'Unrelated user should be blocked.' },
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'CMT-07 Reject whitespace-only comment (400)',
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'user1Token',
          body: { content: '   \t  ' },
          expectStatus: 400,
          expectProblem: true,
        }),
        makeReq({
          name: 'CMT-08 GET comments returns 2 entries',
          method: 'GET',
          path: '/tickets/{{commentTicketId}}/comments',
          tokenVar: 'adminToken',
          expectStatus: 200,
          extraTests: ['pm.expect(pm.response.json().length).to.eql(2);'],
        }),
        makeReq({
          name: 'CMT-09 Reject comment on CLOSED ticket (409)',
          method: 'POST',
          path: '/tickets/{{ticketId}}/comments',
          tokenVar: 'user1Token',
          body: { content: 'Cannot comment after closed.' },
          expectStatus: 409,
          expectProblem: true,
        }),
      ],
    },
    {
      name: '06. Statistics',
      item: [
        makeReq({
          name: 'STA-01 ADMIN gets complete statistics',
          method: 'GET',
          path: '/statistics',
          tokenVar: 'adminToken',
          expectStatus: 200,
          extraTests: [
            'const s = pm.response.json();',
            'pm.expect(s.byStatus).to.have.all.keys("NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED");',
            'pm.expect(s.byEffectivePriority).to.have.all.keys("LOW", "MEDIUM", "HIGH");',
            'const sumStatus = Object.values(s.byStatus).reduce((a, b) => a + b, 0);',
            'const sumPrio = Object.values(s.byEffectivePriority).reduce((a, b) => a + b, 0);',
            'pm.expect(sumStatus).to.eql(s.total);',
            'pm.expect(sumPrio).to.eql(s.total);',
          ],
        }),
        makeReq({
          name: 'STA-02 USER forbidden from statistics (403)',
          method: 'GET',
          path: '/statistics',
          tokenVar: 'user1Token',
          expectStatus: 403,
          expectProblem: true,
        }),
        makeReq({
          name: 'STA-03 STAFF forbidden from statistics (403)',
          method: 'GET',
          path: '/statistics',
          tokenVar: 'staff1Token',
          expectStatus: 403,
          expectProblem: true,
        }),
      ],
    },
  ],
};

const outPath = join(__dirname, 'support-request-api.postman_collection.json');
writeFileSync(outPath, JSON.stringify(collection, null, 2), 'utf8');
console.log('Generated:', outPath);