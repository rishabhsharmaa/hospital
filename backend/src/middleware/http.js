'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');

function fail(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return fail(res, 401, 'UNAUTHENTICATED', 'Missing bearer token');
  try {
    const payload = jwt.verify(token, config.jwtAccessSecret);
    const user = await User.findById(payload.sub);
    if (!user) return fail(res, 401, 'UNAUTHENTICATED', 'User no longer exists');
    req.user = user;
    return next();
  } catch {
    return fail(res, 401, 'UNAUTHENTICATED', 'Invalid or expired token');
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return fail(res, 403, 'FORBIDDEN', `Requires ${role} role`);
    }
    return next();
  };
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  req.app.get('logger').error('request failed', {
    status, message: err.message, path: req.path,
  });
  return fail(res, status, err.code || 'INTERNAL_ERROR', status === 500 ? 'Something went wrong' : err.message);
}

function notFound(req, res) {
  return fail(res, 404, 'NOT_FOUND', `No route ${req.method} ${req.path}`);
}

module.exports = { fail, requireAuth, requireRole, errorHandler, notFound };
