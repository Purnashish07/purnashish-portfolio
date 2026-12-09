const { config } = require('./src/config/env');
const { createApp } = require('./src/app');

function start() {
  const server = createApp().listen(config.port, () => {
    console.log(`Portfolio server running at http://localhost:${config.port}`);
  });
  return server;
}

if (require.main === module) {
  const server = start();
  server.once('error', (err) => {
    console.error('Failed to start server:', err);
    process.exitCode = 1;
  });
}

module.exports = { start };
