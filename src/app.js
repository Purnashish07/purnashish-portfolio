const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { config } = require('./config/env');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

// Explicit allowlist of public static files so server code, .env, and SQLite DB can NEVER be served.
const PUBLIC_STATIC_FILES = new Map([
  ['/', { file: 'index.html', root: PUBLIC_DIR }],
  ['/index.html', { file: 'index.html', root: PUBLIC_DIR }],
  ['/project.html', { file: 'project.html', root: PUBLIC_DIR }],
  ['/projects.js', { file: 'projects.js', root: PUBLIC_DIR }],
  ['/script.js', { file: 'script.js', root: PUBLIC_DIR }],
  ['/scroll.js', { file: 'scroll.js', root: PUBLIC_DIR }],
  ['/styles.css', { file: 'styles.css', root: PUBLIC_DIR }]
]);

function createApp() {
  const app = express();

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

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (config.allowedOrigins.includes(origin) || origin === config.siteUrl) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy.'));
      }
    })
  );

  // Static media assets only
  app.use(
    '/assets',
    express.static(path.join(PUBLIC_DIR, 'assets'), {
      maxAge: config.isProduction ? '7d' : 0,
      fallthrough: true
    })
  );

  app.get('/api/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  // Explicit frontend routes
  for (const [routePath, { file, root }] of PUBLIC_STATIC_FILES.entries()) {
    app.get(routePath, (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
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
      console.error('[Server Error]', err);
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
