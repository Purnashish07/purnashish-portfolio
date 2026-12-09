const crypto = require('node:crypto');
const { config } = require('../config/env');
const repo = require('../db/repositories');

const SESSION_COOKIE_NAME = 'pa_admin_session';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function hashSessionToken(rawToken) {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(rawToken)
    .digest('hex');
}

async function authenticateAdmin({ email, password, ipAddress, userAgent }) {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized || !password) return null;

  // Enforce single authorized admin identity when ADMIN_EMAIL is configured
  if (normalized !== config.adminEmail) {
    return null;
  }

  const user = await repo.findAdminByEmail(normalized);
  if (!user) return null;

  const valid = verifyPassword(password, user.password_hash);
  if (!valid) return null;

  await repo.purgeExpiredSessions();

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 60 * 60 * 1000);

  await repo.createSession({
    tokenHash,
    adminId: user.id,
    csrfToken,
    ipAddress,
    userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
    expiresAt
  });

  return {
    rawToken,
    csrfToken,
    expiresAt,
    admin: {
      id: Number(user.id),
      email: user.email
    }
  };
}

async function getSessionFromToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSessionToken(rawToken);
  const session = await repo.findValidSession(tokenHash);
  if (!session) return null;
  if (session.admin_email.toLowerCase() !== config.adminEmail) {
    return null;
  }
  return {
    tokenHash,
    adminId: Number(session.admin_id),
    email: session.admin_email,
    csrfToken: session.csrf_token,
    expiresAt: session.expires_at
  };
}

async function revokeSession(rawToken) {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  await repo.deleteSession(tokenHash);
}

/**
 * Only bootstraps an initial admin account if:
 * 1) zero admin accounts exist in DB, AND
 * 2) ADMIN_BOOTSTRAP_PASSWORD is explicitly provided in environment variables.
 */
async function ensureBootstrapAdminIfRequested() {
  const count = await repo.countAdminUsers();
  if (count > 0) return { status: 'exists' };
  if (!config.adminBootstrapPassword) {
    return { status: 'missing_setup' };
  }
  if (config.adminBootstrapPassword.length < 10) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD must be at least 10 characters.');
  }
  const passwordHash = hashPassword(config.adminBootstrapPassword);
  await repo.upsertAdminUser({
    email: config.adminEmail,
    passwordHash,
    authProviderId: 'local-env-bootstrap'
  });
  return { status: 'bootstrapped', email: config.adminEmail };
}

module.exports = {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  authenticateAdmin,
  getSessionFromToken,
  revokeSession,
  ensureBootstrapAdminIfRequested
};
