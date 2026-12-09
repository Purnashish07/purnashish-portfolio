const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-portfolio-email-test-'));
process.env.NODE_ENV = 'test';
process.env.SQLITE_PATH = path.join(tmpDir, 'test.sqlite');
process.env.DATABASE_URL = '';
process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.ADMIN_BOOTSTRAP_PASSWORD = '';
process.env.ADMIN_EMAIL = '';
process.env.RESEND_API_KEY = 'test-resend-key';
process.env.EMAIL_FROM = 'Portfolio Test <sender@example.com>';
process.env.NOTIFY_ADMIN_EMAIL = 'admin@example.com';
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
process.env.SITE_URL = 'https://portfolio.example.com/';
process.env.ALLOWED_ORIGINS = 'https://portfolio.example.com';

const originalFetch = global.fetch;
const { createApp } = require('../src/app');
const { closeDb, queryOne } = require('../src/db');

let server;
let baseUrl;
let resendRequest;

function submitQuery(payload) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      `${baseUrl}/api/queries`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(JSON.stringify(payload)),
          'Idempotency-Key': 'abcdef0123456789abcdef0123456789'
        }
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => {
          resolve({ status: response.statusCode, body: JSON.parse(body) });
        });
      }
    );
    request.on('error', reject);
    request.end(JSON.stringify(payload));
  });
}

test.before(async () => {
  global.fetch = async (url, options) => {
    resendRequest = { url, options };
    return {
      ok: false,
      status: 503,
      json: async () => ({ message: 'provider detail that must not reach visitors' })
    };
  };

  server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeDb();
  global.fetch = originalFetch;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('A provider failure does not undo a saved query or expose provider details', async () => {
  const response = await submitQuery({
    fullName: 'Visitor Example',
    email: 'visitor@example.com',
    category: 'General Questions',
    subject: 'Question about the portfolio',
    message: 'This query is long enough to pass all server-side validation checks.'
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.status, 'submitted');
  assert.equal(response.body.notificationStatus, 'failed');
  assert.match(response.body.message, /saved privately/);
  assert.doesNotMatch(JSON.stringify(response.body), /provider detail|test-resend-key/);

  const savedQuery = await queryOne('SELECT COUNT(*) AS count FROM queries');
  assert.equal(Number(savedQuery.count), 1);
  assert.equal(resendRequest.url, 'https://api.resend.com/emails');
  assert.equal(resendRequest.options.headers.Authorization, 'Bearer test-resend-key');
  assert.equal(resendRequest.options.signal instanceof AbortSignal, true);

  const emailPayload = JSON.parse(resendRequest.options.body);
  assert.equal(emailPayload.from, 'Portfolio Test <sender@example.com>');
  assert.deepEqual(emailPayload.to, ['admin@example.com']);
  assert.equal(emailPayload.reply_to, 'visitor@example.com');
  assert.match(emailPayload.text, /Visitor Example/);
  assert.match(emailPayload.text, /Question about the portfolio/);
  assert.match(emailPayload.text, /This query is long enough/);
});
