const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { config, normalizeOrigin } = require('./config/env');
const { initDb } = require('./db');
const { ensureBootstrapAdminIfRequested } = require('./services/auth');
const publicRoutes = require('./routes/public');
const adminAuthRoutes = require('./routes/adminAuth');
const adminQueryRoutes = require('./routes/adminQueries');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

// Explicit allowlist of public static files so server code, .env, and SQLite DB can NEVER be served.
const PUBLIC_STATIC_FILES = new Map([
  ['/', { file: 'index.html', root: PUBLIC_DIR }],
  ['/index.html', { file: 'index.html', root: PUBLIC_DIR }],
  ['/project.html', { file: 'project.html', root: PUBLIC_DIR }],
  ['/projects.js', { file: 'projects.js', root: PUBLIC_DIR }],
  ['/script.js', { file: 'script.js', root: PUBLIC_DIR }],
  ['/styles.css', { file: 'styles.css', root: PUBLIC_DIR }],
  ['/admin', { file: 'admin.html', root: PUBLIC_DIR }],
  ['/admin.html', { file: 'admin.html', root: PUBLIC_DIR }],
  ['/admin.js', { file: 'admin.js', root: PUBLIC_DIR }],
  ['/admin.css', { file: 'admin.css', root: PUBLIC_DIR }]
]);

function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"]
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use((req, res, next) => {
    const rawOrigin = req.get('Origin');
    if (!rawOrigin) {
      return cors({ origin: false, credentials: true })(req, res, next);
    }

    const origin = normalizeOrigin(rawOrigin, { requireHttps: config.isProduction });
    const requestOrigin = normalizeOrigin(`${req.protocol}://${req.get('host')}`, {
      requireHttps: config.isProduction
    });
    const isAllowed =
      origin &&
      (config.allowedOrigins.includes(origin) ||
        origin === config.siteUrl ||
        origin === requestOrigin);

    if (!isAllowed) {
      return next(new Error('Origin not allowed by CORS policy.'));
    }

    res.vary('Origin');
    return cors({ origin, credentials: true })(req, res, next);
  });

  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(cookieParser());

  // Keep static portfolio pages available when the database is unavailable.
  app.use(
    '/api',
    async (req, res, next) => {
      try {
        if (
          config.isProduction &&
          (!config.hasExplicitSessionSecret || config.sessionSecret.length < 32)
        ) {
          const err = new Error('SESSION_SECRET must be configured with at least 32 characters in production.');
          err.status = 503;
          throw err;
        }
        await initDb();
        await ensureBootstrapAdminIfRequested();
        next();
      } catch (err) {
        next(err);
      }
    }
  );

  // Static media assets only
  app.use(
    '/assets',
    express.static(path.join(PUBLIC_DIR, 'assets'), {
      maxAge: config.isProduction ? '7d' : 0,
      fallthrough: true
    })
  );

  // API Routes
  app.use('/api', publicRoutes);
  app.use('/api/admin', adminAuthRoutes);
  app.use('/api/admin', adminQueryRoutes);

  // Explicit frontend routes
  for (const [routePath, { file, root }] of PUBLIC_STATIC_FILES.entries()) {
    app.get(routePath, (req, res) => {
      if (routePath.startsWith('/admin')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
      res.sendFile(file, { root });
    });
  }

  // Friendly project case-study route (/projects/sathi -> project.html)
  app.get('/projects/:id', (req, res) => {
    res.sendFile('project.html', { root: PUBLIC_DIR });
  });

  // API 404 fallback
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // General 404 fallback
  app.use((req, res) => {
    res.status(404).sendFile('index.html', { root: PUBLIC_DIR });
  });

  // Centralized safe error handler
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    const isCors = err.message && err.message.includes('CORS');
    if (isCors) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    if (status >= 500) {
      const code =
        typeof err.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(err.code)
          ? err.code
          : 'INTERNAL_ERROR';
      console.error('[Server Error]', {
        method: req.method,
        path: req.path,
        status,
        code
      });
    }
    const safeMessage =
      status >= 500
        ? 'An internal server error occurred. Please try again later.'
        : err.message || 'Request failed.';
    return res.status(status).json({ error: safeMessage });
  });

  return app;
}

const app = createApp();
module.exports = app;
module.exports.createApp = createApp;
