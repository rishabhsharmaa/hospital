'use strict';
const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { Patient, Appointment, Prescription, Admission } = require('../models');
const { fail, requireAuth, requireRole } = require('../middleware/http');
const logger = require('../logger');

const router = express.Router();
router.use(requireAuth);

function bad(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return null;
  return fail(res, 400, 'VALIDATION_ERROR', 'Invalid input', errors.array());
}

function pageParams(req) {
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

// GET /api/patients?search=&hospital=&gender=&page=&limit=
router.get(
  '/',
  [query('page').optional().isInt({ min: 1 }), query('limit').optional().isInt({ min: 1, max: 100 })],
  async (req, res, next) => {
    try {
      if (bad(req, res)) return;
      const { page, limit, skip } = pageParams(req);
      const filter = { mergedInto: null };
      if (req.query.hospital) filter.hospital = req.query.hospital;
      if (req.query.gender) filter.gender = req.query.gender;
      if (req.query.search) {
        const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ name: rx }, { patientId: rx }, { phone: rx }];
      }
      const [items, total] = await Promise.all([
        Patient.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Patient.countDocuments(filter),
      ]);
      return res.json({ items, total, page, limit });
    } catch (err) { return next(err); }
  }
);

const patientChecks = [
  body('name').trim().notEmpty().withMessage('name is required').isLength({ max: 100 }),
  body('hospital').trim().notEmpty().withMessage('hospital is required'),
  body('gender').optional().isIn(['male', 'female', 'other']),
  body('dob').optional().isISO8601().withMessage('dob must be a date'),
  body('phone').optional().trim().isLength({ max: 20 }),
  body('externalIds').optional().isArray(),
];

router.post('/', patientChecks, async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const count = await Patient.countDocuments();
    const prefix = (req.body.hospital || 'H').replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase() || 'H';
    const patient = await Patient.create({
      ...req.body,
      patientId: req.body.patientId || `${prefix}-P-${String(count + 1).padStart(4, '0')}`,
    });
    logger.info('patient created', { patientId: patient.patientId });
    return res.status(201).json(patient);
  } catch (err) {
    if (err.code === 11000) return fail(res, 409, 'DUPLICATE', 'patientId already exists');
    return next(err);
  }
});

router.get('/:id', param('id').isMongoId(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const patient = await Patient.findById(req.params.id);
    if (!patient) return fail(res, 404, 'NOT_FOUND', 'Patient not found');
    return res.json(patient);
  } catch (err) { return next(err); }
});

router.put('/:id', [param('id').isMongoId(), ...patientChecks], async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const patient = await Patient.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!patient) return fail(res, 404, 'NOT_FOUND', 'Patient not found');
    logger.info('patient updated', { id: req.params.id });
    return res.json(patient);
  } catch (err) { return next(err); }
});

router.delete('/:id', [param('id').isMongoId(), requireRole('admin')], async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const patient = await Patient.findByIdAndDelete(req.params.id);
    if (!patient) return fail(res, 404, 'NOT_FOUND', 'Patient not found');
    logger.info('patient deleted', { id: req.params.id, by: String(req.user._id) });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

// POST /api/patients/:id/merge { secondaryId } — fold a duplicate registration
// (same person, different IDs) into the primary record. Admin only.
router.post(
  '/:id/merge',
  [param('id').isMongoId(), body('secondaryId').isMongoId(), requireRole('admin')],
  async (req, res, next) => {
    try {
      if (bad(req, res)) return;
      const { id } = req.params;
      const { secondaryId } = req.body;
      if (id === secondaryId) return fail(res, 400, 'VALIDATION_ERROR', 'Cannot merge a record into itself');
      const [primary, secondary] = await Promise.all([Patient.findById(id), Patient.findById(secondaryId)]);
      if (!primary || !secondary) return fail(res, 404, 'NOT_FOUND', 'Patient not found');
      await Promise.all([
        Appointment.updateMany({ patient: secondary._id }, { patient: primary._id }),
        Prescription.updateMany({ patient: secondary._id }, { patient: primary._id }),
        Admission.updateMany({ patient: secondary._id }, { patient: primary._id }),
      ]);
      primary.externalIds = [...new Set([...(primary.externalIds || []), secondary.patientId, ...(secondary.externalIds || [])])];
      if (!primary.phone && secondary.phone) primary.phone = secondary.phone;
      await primary.save();
      secondary.mergedInto = primary._id;
      await secondary.save();
      logger.info('patients merged', { primary: id, secondary: secondaryId, by: String(req.user._id) });
      return res.json({ ok: true, primary });
    } catch (err) { return next(err); }
  }
);

module.exports = router;
