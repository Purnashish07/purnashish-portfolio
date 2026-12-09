const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { getPostgresSslOptions } = require('../src/db');

const projectDir = path.resolve(__dirname, '..');
const runtimeCheck = `
  const http = require('node:http');
  const { createApp } = require('./src/app');
  const server = http.createServer(createApp());
  server.listen(0, '127.0.0.1', async () => {
    try {
      const base = 'http://127.0.0.1:' + server.address().port;
      const page = await fetch(base + '/');
      const api = await fetch(base + '/api/health');
      process.stdout.write('RESULT:' + JSON.stringify({
        pageStatus: page.status,
        apiStatus: api.status
      }));
    } catch (err) {
      console.error(err);
      process.exitCode = 1;
    } finally {
      server.close();
    }
  });
`;

function runRuntimeCheck(env) {
  const result = spawnSync(process.execPath, ['-e', runtimeCheck], {
    cwd: projectDir,
    env: {
      ...process.env,
      ALLOWED_ORIGINS: '',
      SITE_URL: '',
      ...env
    },
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  const match = result.stdout.match(/RESULT:(\{.*\})/);
  assert.ok(match, result.stdout);
  return JSON.parse(match[1]);
}

test('PostgreSQL TLS verifies connections with a configured root CA', () => {
  const caCertificate = '-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----';

  assert.deepEqual(getPostgresSslOptions(true, caCertificate), {
    ca: caCertificate,
    rejectUnauthorized: true
  });
  assert.equal(getPostgresSslOptions(true, ''), true);
  assert.equal(getPostgresSslOptions(false, ''), undefined);
});

test('Production static pages remain available when PostgreSQL is not configured', () => {
  const result = runRuntimeCheck({
    NODE_ENV: 'production',
    DATABASE_URL: '',
    SESSION_SECRET: 'test-secret-with-more-than-thirty-two-characters'
  });

  assert.equal(result.pageStatus, 200);
  assert.equal(result.apiStatus, 503);
});

test('Production API is unavailable without an explicit session secret', () => {
  const result = runRuntimeCheck({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
    SESSION_SECRET: ''
  });

  assert.equal(result.pageStatus, 200);
  assert.equal(result.apiStatus, 503);
});

test('Production database connection failures do not take down static pages', () => {
  const result = runRuntimeCheck({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
    SESSION_SECRET: 'test-secret-with-more-than-thirty-two-characters'
  });

  assert.equal(result.pageStatus, 200);
  assert.equal(result.apiStatus, 503);
});
