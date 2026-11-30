'use strict';
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const config = require('./config');
const logger = require('./logger');

let memoryServer = null;

async function connect(uri) {
  const target = uri || config.mongoUri;
  if (target) {
    await mongoose.connect(target);
    logger.info('mongodb connected', { uri: redact(target) });
    return mongoose.connection;
  }
  if (config.isProd) throw new Error('MONGODB_URI is required in production');
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  logger.info('mongodb connected (in-memory dev database)');
  return mongoose.connection;
}

async function disconnect() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function redact(uri) {
  return String(uri).replace(/:\/\/([^:]+):[^@]+@/, '://$1:***@');
}

module.exports = { connect, disconnect };
