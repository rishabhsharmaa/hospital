'use strict';
require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  accessTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTtlMs: 7 * 24 * 60 * 60 * 1000,
  totalBeds: Number(process.env.TOTAL_BEDS || 200),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  smtpUrl: process.env.SMTP_URL || '',
  fromEmail: process.env.FROM_EMAIL || 'no-reply@jaipur-tpa.example',
  isProd: process.env.NODE_ENV === 'production',
};
