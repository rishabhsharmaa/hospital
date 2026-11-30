'use strict';
const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../logger');

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  if (config.smtpUrl) {
    transporter = nodemailer.createTransport(config.smtpUrl);
  } else {
    // No SMTP configured: buffer the message and log it (safe dev default).
    transporter = nodemailer.createTransport({ streamTransport: true, newline: 'unix', buffer: true });
  }
  return transporter;
}

async function sendEmail({ to, subject, text }) {
  const info = await getTransporter().sendMail({ from: config.fromEmail, to, subject, text });
  logger.info('email queued', { to, subject, messageId: info.messageId || 'stream' });
  return { messageId: info.messageId || 'stream' };
}

module.exports = { sendEmail };
