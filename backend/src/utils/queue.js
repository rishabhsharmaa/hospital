'use strict';
const crypto = require('crypto');
const logger = require('../logger');
const { sendEmail } = require('./email');

// Tiny in-memory background job queue (stretch requirement).
// Swap for BullMQ + Redis when a single Node process stops being enough.
const jobs = new Map();
const handlers = {
  'welcome-email': (p) => sendEmail({
    to: p.to, subject: 'Welcome to Jaipur Clinic Platform',
    text: `Hi ${p.name}, your account is ready.`,
  }),
  'prescription-email': (p) => sendEmail({
    to: p.to, subject: 'Your e-prescription is ready',
    text: `Hi ${p.name}, your prescription ${p.prescriptionId} from ${p.hospital} is ready.`,
  }),
  'census-report': async (p) => {
    await new Promise((r) => setTimeout(r, Number(p.delayMs || 1500)));
    return { generatedAt: new Date().toISOString(), scope: p.scope || 'all-hospitals' };
  },
};

function enqueue(type, payload) {
  if (!handlers[type]) throw new Error(`Unknown job type: ${type}`);
  const id = crypto.randomUUID();
  const job = { id, type, payload, status: 'queued', result: null, error: null, createdAt: new Date().toISOString() };
  jobs.set(id, job);
  logger.info('job enqueued', { id, type });
  setImmediate(() => run(id));
  return job;
}

async function run(id) {
  const job = jobs.get(id);
  if (!job || job.status !== 'queued') return;
  job.status = 'running';
  try {
    job.result = await handlers[job.type](job.payload || {});
    job.status = 'done';
    logger.info('job done', { id, type: job.type });
  } catch (err) {
    job.status = 'failed';
    job.error = err.message;
    logger.error('job failed', { id, type: job.type, error: err.message });
  }
}

function getJob(id) {
  return jobs.get(id) || null;
}

module.exports = { enqueue, getJob };
