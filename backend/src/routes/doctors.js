'use strict';
const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { Doctor } = require('../models');
const { fail, requireAuth, requireRole } = require('../middleware/http');
const logger = require('../logger');

const router = express.Router();
router.use(requireAuth);

function bad(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return null;
  return fail(res, 400, 'VALIDATION_ERROR', 'Invalid input', errors.array());
}

router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.hospital) filter.hospital = req.query.hospital;
    if (req.query.specialty) filter.specialty = new RegExp(req.query.specialty, 'i');
    if (req.query.search) filter.name = new RegExp(req.query.search, 'i');
    return res.json({ items: await Doctor.find(filter).sort({ name: 1 }) });
  } catch (err) { return next(err); }
});

const checks = [
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('specialty').trim().notEmpty().isLength({ max: 100 }),
  body('hospital').trim().notEmpty(),
];

router.post('/', [requireRole('admin'), ...checks], async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const doctor = await Doctor.create(req.body);
    logger.info('doctor created', { id: String(doctor._id) });
    return res.status(201).json(doctor);
  } catch (err) { return next(err); }
});

router.get('/:id', param('id').isMongoId(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) return fail(res, 404, 'NOT_FOUND', 'Doctor not found');
    return res.json(doctor);
  } catch (err) { return next(err); }
});

router.put('/:id', [requireRole('admin'), param('id').isMongoId(), ...checks], async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const doctor = await Doctor.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doctor) return fail(res, 404, 'NOT_FOUND', 'Doctor not found');
    return res.json(doctor);
  } catch (err) { return next(err); }
});

router.delete('/:id', [requireRole('admin'), param('id').isMongoId()], async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const doctor = await Doctor.findByIdAndDelete(req.params.id);
    if (!doctor) return fail(res, 404, 'NOT_FOUND', 'Doctor not found');
    logger.info('doctor deleted', { id: req.params.id });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

module.exports = router;
