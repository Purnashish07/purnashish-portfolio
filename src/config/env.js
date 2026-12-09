const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

function parseOrigins(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const isProduction = process.env.NODE_ENV === 'production';

const config = {
  port: Number(process.env.PORT || 3000),
  isProduction,
  allowedOrigins: parseOrigins(process.env.ALLOWED_ORIGINS || 'http://localhost:3000'),
  siteUrl: (process.env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  databaseSsl: process.env.DATABASE_SSL === 'true',
  databaseSslCa: (process.env.DATABASE_SSL_CA || '').trim(),
  sqlitePath: path.resolve(
    __dirname,
    '../../',
    (process.env.SQLITE_PATH || './data/portfolio.sqlite').trim()
  )
};

module.exports = { config };
