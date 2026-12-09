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
      `Email delivery: ${
        emailStatus.configured ? `configured (${emailStatus.provider})` : 'not configured (replies saved to DB only)'
      }`
    );
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { start };
