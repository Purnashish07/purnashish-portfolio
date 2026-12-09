const crypto = require('node:crypto');
const { SESSION_COOKIE_NAME, getSessionFromToken } = require('../services/auth');

function noCache(req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

async function requireAdminAuth(req, res, next) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const session = await getSessionFromToken(rawToken);
    if (!session) {
      return res.status(401).json({ error: 'Session expired or invalid.' });
    }
    req.adminSession = session;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireCsrf(req, res, next) {
  const session = req.adminSession;
  if (!session) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const headerToken = req.get('x-csrf-token') || '';
  if (!headerToken || headerToken.length !== session.csrfToken.length) {
    return res.status(403).json({ error: 'Invalid or missing CSRF token.' });
  }
  const a = Buffer.from(headerToken, 'utf8');
  const b = Buffer.from(session.csrfToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'CSRF token mismatch.' });
  }
  return next();
}

module.exports = {
  noCache,
  requireAdminAuth,
  requireCsrf
};
