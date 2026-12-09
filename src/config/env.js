const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const DEFAULT_ADMIN_EMAIL = 'purnashatroliya0116@gmail.com';

function parseOrigins(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral fallback ONLY for local non-production dev when SESSION_SECRET is unset
const devFallbackSecret = crypto.randomBytes(48).toString('hex');

const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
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
  ),
  sessionSecret: (process.env.SESSION_SECRET || '').trim() || devFallbackSecret,
  hasExplicitSessionSecret: Boolean((process.env.SESSION_SECRET || '').trim()),
  sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 24)),
  adminEmail: (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase(),
  adminBootstrapPassword: (process.env.ADMIN_BOOTSTRAP_PASSWORD || '').trim(),
  resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
  emailFrom: (process.env.EMAIL_FROM || 'Purnashish Atroliya <onboarding@resend.dev>').trim(),
  notifyAdminEmail: (process.env.NOTIFY_ADMIN_EMAIL || process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim(),
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim()
  }
};

module.exports = { config, DEFAULT_ADMIN_EMAIL };
