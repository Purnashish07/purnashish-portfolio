const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.ALLOWED_ORIGINS = '';
process.env.SITE_URL = '';

const { normalizeOrigin, parseOrigins } = require('../src/config/env');

test('Origins normalize HTTPS scheme, hostname casing, default port, and trailing slash', () => {
  assert.equal(
    normalizeOrigin(' HTTPS://Portfolio.Example:443/ '),
    'https://portfolio.example'
  );
});

test('Origins reject paths, credentials, and unsupported protocols', () => {
  assert.equal(normalizeOrigin('https://portfolio.example/admin'), null);
  assert.equal(normalizeOrigin('https://user:pass@portfolio.example'), null);
  assert.equal(normalizeOrigin('file://portfolio.example'), null);
});

test('Origin lists deduplicate normalized entries and require HTTPS when requested', () => {
  assert.deepEqual(
    parseOrigins('https://portfolio.example/, HTTPS://PORTFOLIO.EXAMPLE', {
      requireHttps: true
    }),
    ['https://portfolio.example']
  );
  assert.throws(
    () => parseOrigins('http://portfolio.example', { requireHttps: true }),
    /valid HTTP\(S\) origins/
  );
});
