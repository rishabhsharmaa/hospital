'use strict';
const express = require('express');
const { requireAuth, requireRole } = require('../middleware/http');
const { Admission, Patient, User, Appointment, Prescription } = require('../models');
const { computeMetrics } = require('../utils/metrics');
const { enqueue, getJob } = require('../utils/queue');
const config = require('../config');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/metrics', async (req, res, next) => {
  try {
    const admissions = await Admission.find().lean();
    const metrics = computeMetrics(
      admissions.map((a) => ({
        patientKey: String(a.patient),
        hospital: a.hospital,
        admitDate: a.admitDate,
        dischargeDate: a.dischargeDate,
      })),
      { totalBeds: config.totalBeds }
    );
    const [patients, users, appointments, prescriptions] = await Promise.all([
      Patient.countDocuments({ mergedInto: null }),
      User.countDocuments(),
      Appointment.countDocuments(),
      Prescription.countDocuments(),
    ]);
    return res.json({ ...metrics, totals: { patients, users, appointments, prescriptions } });
  } catch (err) { return next(err); }
});

// Candidate duplicate registrations: same phone on 2+ live records,
// or same name + date of birth on 2+ live records.
router.get('/duplicates', async (req, res, next) => {
  try {
    const patients = await Patient.find({ mergedInto: null }).lean();
    const byPhone = new Map();
    const byNameDob = new Map();
    for (const p of patients) {
      if (p.phone) {
        const k = `phone:${p.phone}`;
        if (!byPhone.has(k)) byPhone.set(k, []);
        byPhone.get(k).push(p);
      }
      const dob = p.dob ? new Date(p.dob).toISOString().slice(0, 10) : 'unknown';
      const k2 = `namedob:${p.name.toLowerCase().trim()}|${dob}`;
      if (!byNameDob.has(k2)) byNameDob.set(k2, []);
      byNameDob.get(k2).push(p);
    }
    const groups = [...byPhone.values(), ...byNameDob.values()]
      .filter((g) => g.length > 1)
      .map((g) => g.map((p) => ({
        id: p._id, patientId: p.patientId, name: p.name,
        phone: p.phone, hospital: p.hospital, externalIds: p.externalIds,
      })));
    return res.json({ groups });
  } catch (err) { return next(err); }
});

router.post('/reports', (req, res) => {
  const job = enqueue('census-report', { scope: req.body.scope || 'all-hospitals', delayMs: 2000 });
  return res.status(202).json({ jobId: job.id, status: job.status });
});

router.get('/jobs/:id', (req, res) => {
  const job = getJob(req.params.id);
  if (!job) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Job not found' } });
  return res.json(job);
});

module.exports = router;
