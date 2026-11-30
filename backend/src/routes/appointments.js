'use strict';
const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { Appointment, Patient, Doctor } = require('../models');
const { fail, requireAuth } = require('../middleware/http');
const logger = require('../logger');

const router = express.Router();
router.use(requireAuth);

function bad(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return null;
  return fail(res, 400, 'VALIDATION_ERROR', 'Invalid input', errors.array());
}

// GET /api/appointments?status=&doctor=&patient=&hospital=&from=&to=
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.doctor) filter.doctor = req.query.doctor;
    if (req.query.patient) filter.patient = req.query.patient;
    if (req.query.hospital) filter.hospital = req.query.hospital;
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = new Date(req.query.from);
      if (req.query.to) filter.date.$lte = new Date(req.query.to);
    }
    const items = await Appointment.find(filter)
      .populate('patient', 'name patientId phone')
      .populate('doctor', 'name specialty')
      .sort({ date: 1 })
      .limit(200);
    return res.json({ items, total: items.length });
  } catch (err) { return next(err); }
});

router.post(
  '/',
  [
    body('patient').isMongoId().withMessage('patient must be a valid id'),
    body('doctor').isMongoId().withMessage('doctor must be a valid id'),
    body('hospital').trim().notEmpty(),
    body('date').isISO8601().withMessage('date must be ISO-8601').custom((v) => {
      if (new Date(v).getTime() < Date.now() - 60 * 1000) throw new Error('date must be in the future');
      return true;
    }),
    body('reason').optional().isLength({ max: 500 }),
  ],
  async (req, res, next) => {
    try {
      if (bad(req, res)) return;
      const [patient, doctor] = await Promise.all([
        Patient.findById(req.body.patient), Doctor.findById(req.body.doctor),
      ]);
      if (!patient) return fail(res, 422, 'UNKNOWN_PATIENT', 'Patient does not exist');
      if (!doctor) return fail(res, 422, 'UNKNOWN_DOCTOR', 'Doctor does not exist');
      const appt = await Appointment.create(req.body);
      logger.info('appointment booked', { id: String(appt._id) });
      return res.status(201).json(await appt.populate('patient doctor'));
    } catch (err) { return next(err); }
  }
);

router.put(
  '/:id',
  [
    param('id').isMongoId(),
    body('status').optional().isIn(['scheduled', 'completed', 'cancelled']),
    body('date').optional().isISO8601(),
    body('reason').optional().isLength({ max: 500 }),
  ],
  async (req, res, next) => {
    try {
      if (bad(req, res)) return;
      const appt = await Appointment.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
        .populate('patient doctor');
      if (!appt) return fail(res, 404, 'NOT_FOUND', 'Appointment not found');
      return res.json(appt);
    } catch (err) { return next(err); }
  }
);

router.delete('/:id', param('id').isMongoId(), async (req, res, next) => {
  try {
    if (bad(req, res)) return;
    const appt = await Appointment.findByIdAndDelete(req.params.id);
    if (!appt) return fail(res, 404, 'NOT_FOUND', 'Appointment not found');
    logger.info('appointment deleted', { id: req.params.id });
    return res.json({ ok: true });
  } catch (err) { return next(err); }
});

module.exports = router;
