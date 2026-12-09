const { config } = require('./src/config/env');
const { initDb, getDbMode } = require('./src/db');
const { ensureBootstrapAdminIfRequested } = require('./src/services/auth');
const { getEmailConfigurationStatus } = require('./src/services/email');
const { createApp } = require('./src/app');

async function start() {
  if (config.isProduction && !config.hasExplicitSessionSecret) {
    throw new Error('SESSION_SECRET environment variable must be set in production.');
  }
  if (config.isProduction && getDbMode() !== 'postgres') {
    console.warn('[Warning] Production mode detected without DATABASE_URL. Configure PostgreSQL DATABASE_URL for persistent cloud storage.');
  }

  await initDb();
  const adminBootstrap = await ensureBootstrapAdminIfRequested();
  const emailStatus = getEmailConfigurationStatus();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Portfolio server running at http://localhost:${config.port}`);
    console.log(`Database mode: ${getDbMode()}`);
    console.log(`Admin account status: ${adminBootstrap.status}`);
    console.log(
      `Query notifications: ${
        emailStatus.queryNotificationsConfigured
          ? `configured (${emailStatus.provider})`
          : 'not configured; saved queries are unaffected'
      }`
    );
  });
}

if (require.main === module) {
  start().catch((err) => {
    const code =
      typeof err?.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(err.code)
        ? err.code
        : 'STARTUP_FAILED';
    console.error('[Server Startup Failed]', { code });
    process.exitCode = 1;
  });
}

module.exports = { start };
