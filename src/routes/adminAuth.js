const express = require('express');
const rateLimit = require('express-rate-limit');
const { config } = require('../config/env');
const {
  SESSION_COOKIE_NAME,
  authenticateAdmin,
  revokeSession
} = require('../services/auth');
const repo = require('../db/repositories');
const { getDbMode } = require('../db');
const { getEmailConfigurationStatus } = require('../services/email');
const { noCache, requireAdminAuth, requireCsrf } = require('../middleware/auth');

const router = express.Router();
router.use(noCache);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.nodeEnv === 'production' ? 10 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please wait 15 minutes and try again.'
  }
});

function cookieOptions(expiresAt) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
    expires: expiresAt
  };
}

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const adminCount = await repo.countAdminUsers();
    if (adminCount === 0) {
      return res.status(503).json({
        error: 'Admin account is not initialized yet. Run `npm run setup-admin` on the server or configure ADMIN_BOOTSTRAP_PASSWORD.'
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const authResult = await authenticateAdmin({
      email,
      password,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    if (!authResult) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    res.cookie(
      SESSION_COOKIE_NAME,
      authResult.rawToken,
      cookieOptions(authResult.expiresAt)
    );

    return res.json({
      admin: authResult.admin,
      csrfToken: authResult.csrfToken,
      expiresAt: authResult.expiresAt.toISOString()
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', requireAdminAuth, requireCsrf, async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    await revokeSession(rawToken);
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      path: '/'
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAdminAuth, async (req, res, next) => {
  try {
    const emailConfig = getEmailConfigurationStatus();
    res.json({
      admin: {
        id: req.adminSession.adminId,
        email: req.adminSession.email
      },
      csrfToken: req.adminSession.csrfToken,
      expiresAt: req.adminSession.expiresAt,
      system: {
        dbMode: getDbMode(),
        emailConfigured: emailConfig.configured,
        emailProvider: emailConfig.provider,
        nodeEnv: config.nodeEnv
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
