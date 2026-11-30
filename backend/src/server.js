'use strict';
const { createApp } = require('./app');
const { connect } = require('./db');
const config = require('./config');
const logger = require('./logger');

async function main() {
  await connect();
  const app = createApp();
  app.listen(config.port, () => logger.info(`API listening on :${config.port}`));
}

main().catch((err) => {
  logger.error('startup failed', { error: err.message });
  process.exit(1);
});
