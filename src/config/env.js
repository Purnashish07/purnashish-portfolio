const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const DEFAULT_ADMIN_EMAIL = 'purnashatroliya0116@gmail.com';

function normalizeOrigin(value, { requireHttps = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(url.protocol)) return null;
  if (requireHttps && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  return url.origin;
}

function parseOrigins(raw, options = {}) {
  if (!raw || typeof raw !== 'string') return [];
  const values = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return [...new Set(values.map((value) => {
    const origin = normalizeOrigin(value, options);
    if (!origin) {
      throw new Error('ALLOWED_ORIGINS must contain valid HTTP(S) origins.');
    }
    return origin;
  }))];
}

function parseSiteUrl(raw, production) {
  if (!raw || !raw.trim()) return production ? '' : 'http://localhost:3000';

  const origin = normalizeOrigin(raw, { requireHttps: production });
  if (!origin) {
    throw new Error('SITE_URL must be a valid site origin.');
  }
  return origin;
}

const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral fallback ONLY for local non-production dev when SESSION_SECRET is unset
const devFallbackSecret = crypto.randomBytes(48).toString('hex');
const defaultAllowedOrigins = isProduction ? '' : 'http://localhost:3000';

const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  allowedOrigins: parseOrigins(process.env.ALLOWED_ORIGINS || defaultAllowedOrigins, {
    requireHttps: isProduction
  }),
  siteUrl: parseSiteUrl(process.env.SITE_URL, isProduction),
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
  emailFrom: (process.env.EMAIL_FROM || '').trim(),
  notifyAdminEmail: (process.env.NOTIFY_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '').trim(),
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim()
  }
};

module.exports = { config, DEFAULT_ADMIN_EMAIL, normalizeOrigin, parseOrigins };
