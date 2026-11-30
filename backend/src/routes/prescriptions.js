'use strict';
const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { Prescription, Patient, Doctor } = require('../models');
const { fail, requireAuth } = require('../middleware/http');
const logger = require('../logger');
const { enqueue } = require('../utils/queue');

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
    if (req.query.patient) filter.patient = req.query.patient;
    if (req.query.doctor) filter.doctor = req.query.doctor;
    const items = await Prescription.find(filter)
      .populate('patient', 'name patientId')
      .populate('doctor', 'name specialty')
      .sort({ createdAt: -1 })
      .limit(200);
    return res.json({ items, total: items.length });
  } catch (err) { return next(err); }
});

const checks = [
  body('patient').isMongoId(),
  body('doctor').isMongoId(),
  body('appointment').optional().isMongoId(),
  body('items').isArray({ min: 1 }).withMessage('items must list at least one drug'),
  body('items.*.drug').trim().notEmpty().withMessage('each item needs a drug name'),
  body('items.*.days').optional().custom((v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 365) throw new Error('days must be an integer 1-365');
    return true;
  }),
  body('notes').optional().isLength({ max: 2000 }),
  body('attachmentPath').optional().isLength({ max: 300 }),
];

router.post('/', checks, async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const [patient, doctor] = await Promise.all([
      Patient.findById(req.body.patient), Doctor.findById(req.body.doctor),
    ]);
    if (!patient) return fail(res, 422, 'UNKNOWN_PATIENT', 'Patient does not exist');
    if (!doctor) return fail(res, 422, 'UNKNOWN_DOCTOR', 'Doctor does not exist');
    const rx = await Prescription.create(req.body);
    logger.info('prescription created', { id: String(rx._id) });
    if (patient.phone && req.user.email) {
      enqueue('prescription-email', {
        to: req.user.email, name: patient.name,
        prescriptionId: String(rx._id), hospital: doctor.hospital,
      });
    }
    return res.status(201).json(await rx.populate('patient doctor'));
  } catch (err) { return next(err); }
});

router.get('/:id', param('id').isMongoId(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const rx = await Prescription.findById(req.params.id).populate('patient doctor');
    if (!rx) return fail(res, 404, 'NOT_FOUND', 'Prescription not found');
    return res.json(rx);
  } catch (err) { return next(err); }
});

router.delete('/:id', param('id').isMongoId(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const rx = await Prescription.findByIdAndDelete(req.params.id);
    if (!rx) return fail(res, 404, 'NOT_FOUND', 'Prescription not found');
    logger.info('prescription deleted', { id: req.params.id });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

module.exports = router;
