const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

// Configure isolated test environment before requiring app modules
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-portfolio-test-'));
process.env.NODE_ENV = 'test';
process.env.SQLITE_PATH = path.join(tmpDir, 'test.sqlite');
process.env.DATABASE_URL = '';
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.ADMIN_EMAIL = 'purnashatroliya0116@gmail.com';
process.env.ADMIN_BOOTSTRAP_PASSWORD = 'StrongTestPassword!2026';
process.env.RESEND_API_KEY = '';
process.env.EMAIL_FROM = '';
process.env.NOTIFY_ADMIN_EMAIL = '';
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
process.env.SMTP_SECURE = 'false';
process.env.ALLOWED_ORIGINS = 'https://allowed.example.com/';
process.env.SITE_URL = 'https://portfolio.example.com/';

const { initDb, closeDb } = require('../src/db');
const { ensureBootstrapAdminIfRequested } = require('../src/services/auth');
const { createApp } = require('../src/app');

let server;
let baseUrl;
let adminCookie = '';
let adminCsrf = '';
let submittedQueryId = '';

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const arr = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const sessionPart = arr.find((c) => c.startsWith('pa_admin_session='));
  return sessionPart ? sessionPart.split(';')[0] : '';
}

async function req(routePath, options = {}) {
  const res = await fetch(`${baseUrl}${routePath}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response
  }
  return { status: res.status, headers: res.headers, text, json };
}

test.before(async () => {
  await initDb();
  await ensureBootstrapAdminIfRequested();
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Public pages load and backend source files are never exposed statically', async () => {
  const home = await req('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Purnashish Atroliya/);
  assert.match(home.text, /assets\/avatar-3d\.webp/);

  const caseStudy = await req('/project.html?id=sathi');
  assert.equal(caseStudy.status, 200);

  const stylesheet = await req('/styles.css');
  assert.equal(stylesheet.status, 200);
  assert.match(stylesheet.headers.get('content-type'), /text\/css/);

  const avatar = await req('/assets/avatar-3d.webp');
  assert.equal(avatar.status, 200);
  assert.match(avatar.headers.get('content-type'), /image\/webp/);

  const adminPage = await req('/admin');
  assert.equal(adminPage.status, 200);
  assert.match(adminPage.text, /Private Admin Dashboard/);

  const adminHtmlPage = await req('/admin.html');
  assert.equal(adminHtmlPage.status, 200);
  assert.match(adminHtmlPage.text, /Private Admin Dashboard/);

  for (const assetPath of ['/admin.css', '/admin.js', '/projects.js', '/script.js']) {
    const asset = await req(assetPath);
    assert.equal(asset.status, 200, `${assetPath} should be available`);
  }

  // Ensure backend code & env files cannot be downloaded
  const serverJsRes = await req('/server.js');
  assert.equal(serverJsRes.status, 404);
  assert.doesNotMatch(serverJsRes.text, /ensureBootstrapAdminIfRequested/);

  const envExampleRes = await req('/.env.example');
  assert.equal(envExampleRes.status, 404);
  assert.doesNotMatch(envExampleRes.text, /RESEND_API_KEY/);
});

test('CORS normalizes configured origins, permits same-origin preflights, and rejects others', async () => {
  const allowedPreflight = await req('/api/queries', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://allowed.example.com',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,idempotency-key'
    }
  });
  assert.equal(allowedPreflight.status, 204);
  assert.equal(
    allowedPreflight.headers.get('access-control-allow-origin'),
    'https://allowed.example.com'
  );
  assert.equal(allowedPreflight.headers.get('access-control-allow-credentials'), 'true');
  assert.match(allowedPreflight.headers.get('vary') || '', /Origin/i);

  const sameOriginPreflight = await req('/api/queries', {
    method: 'OPTIONS',
    headers: {
      Origin: baseUrl,
      'Access-Control-Request-Method': 'POST'
    }
  });
  assert.equal(sameOriginPreflight.status, 204);
  assert.equal(sameOriginPreflight.headers.get('access-control-allow-origin'), baseUrl);

  const blocked = await req('/api/health', {
    headers: { Origin: 'https://untrusted.example.com' }
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.error, 'Cross-origin request blocked.');
  assert.equal(blocked.headers.get('access-control-allow-origin'), null);
});

test('Public query validation rejects invalid inputs and honeypot spam', async () => {
  const invalid = await req('/api/queries', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'A',
      email: 'not-an-email',
      category: 'InvalidCategory',
      subject: 'Hi',
      message: 'Too short'
    })
  });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.json.fields.fullName);
  assert.ok(invalid.json.fields.email);
  assert.ok(invalid.json.fields.category);
  assert.ok(invalid.json.fields.subject);
  assert.ok(invalid.json.fields.message);

  const headerInjection = await req('/api/queries', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Test User',
      email: 'test@example.com',
      category: 'General Questions',
      subject: 'Help\r\nBcc:attacker@example.com',
      message: 'This message has enough characters to pass the normal length validation.'
    })
  });
  assert.equal(headerInjection.status, 400);
  assert.ok(headerInjection.json.fields.subject);

  const spam = await req('/api/queries', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Bot User',
      email: 'bot@example.com',
      category: 'General Questions',
      subject: 'Automated spam test',
      message: 'This is a long enough spam test message with a filled honeypot.',
      website: 'https://spam.example.com'
    })
  });
  assert.equal(spam.status, 400);
});

test('Visitor query persists privately with unique Query ID and stays hidden from public APIs', async () => {
  const longMessage =
    'Hello Purnashish! I reviewed Sathi and would like to ask how FalkorDB graph nodes are structured across sessions without leaking unrelated bug context. '.repeat(2);
  const submission = {
    fullName: 'Aarav Sharma',
    email: 'aarav.private@example.com',
    category: 'AI & Machine Learning',
    subject: 'Question on Sathi graph memory isolation',
    message: longMessage.trim()
  };
  const idempotencyKey = '0123456789abcdef0123456789abcdef';

  const created = await req('/api/queries', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(submission)
  });

  assert.equal(created.status, 201);
  assert.match(created.json.queryId, /^QRY-[A-F0-9]{64}$/);
  assert.equal(created.json.notificationStatus, 'not_configured');
  submittedQueryId = created.json.queryId;

  const retry = await req('/api/queries', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(submission)
  });
  assert.equal(retry.status, 200);
  assert.equal(retry.json.queryId, created.json.queryId);
  assert.equal(retry.json.duplicate, true);
  assert.equal(retry.json.notificationStatus, 'not_resent');

  const reusedKey = await req('/api/queries', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ ...submission, message: `${submission.message} edited` })
  });
  assert.equal(reusedKey.status, 409);

  // Unauthenticated admin access must fail
  const unauthStats = await req('/api/admin/stats');
  assert.equal(unauthStats.status, 401);

  const unauthQueries = await req('/api/admin/queries');
  assert.equal(unauthQueries.status, 401);

  // Public Q&A must still be empty (private by default)
  const qna = await req('/api/qna');
  assert.equal(qna.status, 200);
  assert.equal(qna.json.items.length, 0);
});

test('Admin authentication, CSRF protection, stats, inbox, and untruncated query detail work', async () => {
  const badLogin = await req('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'purnashatroliya0116@gmail.com',
      password: 'WrongPassword123'
    })
  });
  assert.equal(badLogin.status, 401);

  const wrongEmailLogin = await req('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'attacker@example.com',
      password: 'StrongTestPassword!2026'
    })
  });
  assert.equal(wrongEmailLogin.status, 401);

  const goodLogin = await req('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'purnashatroliya0116@gmail.com',
      password: 'StrongTestPassword!2026'
    })
  });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.json.csrfToken);
  adminCsrf = goodLogin.json.csrfToken;
  adminCookie = extractCookie(goodLogin.headers.getSetCookie?.() || goodLogin.headers.get('set-cookie'));
  assert.ok(adminCookie.includes('pa_admin_session='));

  const statsRes = await req('/api/admin/stats', {
    headers: { Cookie: adminCookie }
  });
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.json.stats.totalQueries, 1);
  assert.equal(statsRes.json.stats.newQueries, 1);
  assert.equal(statsRes.json.stats.unreadQueries, 1);

  const detailRes = await req(`/api/admin/queries/${submittedQueryId}`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.json.query.email, 'aarav.private@example.com');
  assert.ok(detailRes.json.query.message.length > 250);

  // Mutation without CSRF token must be rejected
  const noCsrf = await req(`/api/admin/queries/${submittedQueryId}`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie },
    body: JSON.stringify({ isRead: true })
  });
  assert.equal(noCsrf.status, 403);

  // Mark as read + archive + restore
  const markRead = await req(`/api/admin/queries/${submittedQueryId}`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({ isRead: true })
  });
  assert.equal(markRead.status, 200);
  assert.equal(markRead.json.query.isRead, true);
  assert.equal(markRead.json.query.status, 'Read');

  const archiveRes = await req(`/api/admin/queries/${submittedQueryId}`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({ isArchived: true })
  });
  assert.equal(archiveRes.json.query.isArchived, true);

  const restoreRes = await req(`/api/admin/queries/${submittedQueryId}`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({ isArchived: false })
  });
  assert.equal(restoreRes.json.query.isArchived, false);
});

test('Reply workflow records honest delivery status and allows multiple replies', async () => {
  const r1 = await req(`/api/admin/queries/${submittedQueryId}/reply`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({
      message: 'Thanks Aarav! Each task scopes graph queries by namespace tags inside FalkorDB.'
    })
  });
  assert.equal(r1.status, 200);
  assert.equal(r1.json.delivery.deliveryStatus, 'not_configured');
  assert.equal(r1.json.reply.deliveryStatus, 'not_configured');

  const r2 = await req(`/api/admin/queries/${submittedQueryId}/reply`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({
      message: 'Follow-up: you can also run the mock fallback mode locally without Docker.'
    })
  });
  assert.equal(r2.status, 200);

  const detail = await req(`/api/admin/queries/${submittedQueryId}`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(detail.json.replies.length, 2);
});

test('Private-to-public Q&A publishing exposes only approved anonymized fields and supports unpublishing', async () => {
  const pubRes = await req(`/api/admin/queries/${submittedQueryId}/publish`, {
    method: 'PUT',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf },
    body: JSON.stringify({
      publicQuestion: 'How do you isolate shared memory across multi-agent sessions in Sathi?',
      publicAnswer:
        'Each agent reads and writes typed context nodes scoped by task metadata in FalkorDB, preventing unrelated bug context from polluting new sessions.',
      category: 'AI & Machine Learning',
      tags: ['agentic-ai', 'graph-memory', 'falkordb']
    })
  });
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.json.publicQna.isPublished, true);

  // Public Q&A endpoint must now return the item WITHOUT any private sender data
  const publicList = await req('/api/qna?q=FalkorDB&category=AI+%26+Machine+Learning');
  assert.equal(publicList.status, 200);
  assert.equal(publicList.json.items.length, 1);
  const item = publicList.json.items[0];
  assert.equal(item.answeredBy, 'Purnashish Atroliya');
  assert.equal(item.email, undefined);
  assert.equal(item.fullName, undefined);
  assert.equal(item.originalQueryId, undefined);
  assert.doesNotMatch(JSON.stringify(item), /aarav\.private@example\.com/i);

  // Unpublish immediately hides it from public Q&A while keeping private records intact
  const unpubRes = await req(`/api/admin/queries/${submittedQueryId}/unpublish`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf }
  });
  assert.equal(unpubRes.status, 200);
  assert.equal(unpubRes.json.publicQna.isPublished, false);

  const afterUnpub = await req('/api/qna');
  assert.equal(afterUnpub.json.items.length, 0);

  const privateStillThere = await req(`/api/admin/queries/${submittedQueryId}`, {
    headers: { Cookie: adminCookie }
  });
  assert.equal(privateStillThere.status, 200);
  assert.equal(privateStillThere.json.replies.length, 2);

  // Logout revokes session
  const logoutRes = await req('/api/admin/logout', {
    method: 'POST',
    headers: { Cookie: adminCookie, 'x-csrf-token': adminCsrf }
  });
  assert.equal(logoutRes.status, 200);

  const meAfterLogout = await req('/api/admin/me', {
    headers: { Cookie: adminCookie }
  });
  assert.equal(meAfterLogout.status, 401);
});
