'use strict';
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const config = require('../config');
const logger = require('../logger');
const { User, RefreshToken } = require('../models');
const { fail, requireAuth } = require('../middleware/http');
const { enqueue } = require('../utils/queue');

const router = express.Router();

const signupChecks = [
  body('name').trim().notEmpty().withMessage('name is required').isLength({ max: 100 }),
  body('email').trim().isEmail().withMessage('valid email is required').normalizeEmail(),
  body('password').isLength({ min: 8, max: 128 }).withMessage('password must be 8+ characters'),
];
const loginChecks = [
  body('email').trim().isEmail().withMessage('valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('password is required'),
];

function bad(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return null;
  return fail(res, 400, 'VALIDATION_ERROR', 'Invalid input', errors.array());
}

function signAccess(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, config.jwtAccessSecret, { expiresIn: config.accessTtl });
}

async function issueRefresh(user) {
  const raw = crypto.randomBytes(48).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  await RefreshToken.create({
    user: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + config.refreshTtlMs),
  });
  return raw;
}

router.post('/signup', signupChecks, async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const { name, email, password } = req.body;
    if (await User.findOne({ email })) {
      return fail(res, 409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: 'user' });
    logger.info('user signed up', { userId: String(user._id), email });
    enqueue('welcome-email', { to: email, name });
    const accessToken = signAccess(user);
    const refreshToken = await issueRefresh(user);
    return res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      accessToken, refreshToken,
    });
  } catch (err) { return next(err); }
});

router.post('/login', loginChecks, async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    logger.info('user logged in', { userId: String(user._id) });
    const accessToken = signAccess(user);
    const refreshToken = await issueRefresh(user);
    return res.json({
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      accessToken, refreshToken,
    });
  } catch (err) { return next(err); }
});

router.post('/refresh', body('refreshToken').notEmpty(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const tokenHash = crypto.createHash('sha256').update(req.body.refreshToken).digest('hex');
    const stored = await RefreshToken.findOne({ tokenHash, revoked: false }).populate('user');
    if (!stored || stored.expiresAt < new Date() || !stored.user) {
      return fail(res, 401, 'INVALID_REFRESH', 'Refresh token is invalid or expired');
    }
    stored.revoked = true; // rotation: single use
    await stored.save();
    const accessToken = signAccess(stored.user);
    const refreshToken = await issueRefresh(stored.user);
    return res.json({ accessToken, refreshToken });
  } catch (err) { return next(err); }
});

router.post('/logout', body('refreshToken').notEmpty(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const tokenHash = crypto.createHash('sha256').update(req.body.refreshToken).digest('hex');
    await RefreshToken.updateOne({ tokenHash }, { revoked: true });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

router.get('/me', requireAuth, (req, res) => {
  const u = req.user;
  return res.json({ user: { id: u._id, name: u.name, email: u.email, role: u.role } });
});

module.exports = router;
