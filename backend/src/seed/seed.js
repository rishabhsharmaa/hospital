'use strict';
/* Seed the database with anonymised records derived from 4 hospitals' OPD
 * visits, admissions, lab tests and billing — including the messy realities:
 * free-text diagnoses instead of codes, missing discharge dates, and
 * patients registered twice under different IDs.
 *
 * Usage: npm run seed [-- --uri mongodb://...]
 */
const bcrypt = require('bcryptjs');
const { connect, disconnect } = require('../db');
const logger = require('../logger');
const {
  User, Patient, Doctor, Appointment, Prescription, Admission, LabTest, Bill,
} = require('../models');

const HOSPITALS = [
  'Jaipur City Hospital',
  'Pink City Care Centre',
  'Aravali Multispecialty',
  'Johari Bazaar Clinic',
];

// Deterministic PRNG so seeded dashboards are stable across environments.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Priya', 'Arjun', 'Kavya', 'Vikram', 'Anaya', 'Riya', 'Aditya', 'Sneha', 'Karan', 'Pooja', 'Nikhil'];
const LAST = ['Sharma', 'Gupta', 'Meena', 'Jain', 'Agarwal', 'Khandelwal', 'Singh', 'Choudhary', 'Saini', 'Kumawat'];
const SPECIALTIES = ['General Medicine', 'Pediatrics', 'Orthopedics', 'Cardiology', 'Dermatology', 'Gynecology'];
const FREE_TEXT_DX = [
  'fever with cough since 3 days', 'BP high, needs review', 'fracture left arm - fall',
  'diabetes followup, sugar high', 'chest pain, ecg advised', 'skin allergy both hands',
  'pregnancy 32 weeks routine check', 'typhoid suspected, test done', 'back pain chronic',
  'dengue positive, platelets low',
];
const DX_CODES = ['J06.9', 'I10', 'S42.3', 'E11.65', 'R07.9', 'L30.9', 'Z34.0', 'A01.0', 'M54.5', 'A90'];
const LABS = ['CBC', 'Blood Sugar (F)', 'Lipid Profile', 'ECG', 'X-Ray Chest', 'Urine Routine', 'Thyroid (TSH)', 'Dengue NS1'];
const DRUGS = [
  ['Paracetamol 500mg', '1 tab twice daily'], ['Azithromycin 500mg', '1 tab daily'],
  ['Metformin 500mg', '1 tab twice daily'], ['Amlodipine 5mg', '1 tab daily'],
  ['Cetirizine 10mg', '1 tab at night'], ['ORS powder', 'as directed'],
];

async function main() {
  const uriFlag = process.argv.indexOf('--uri');
  const uri = uriFlag >= 0 ? process.argv[uriFlag + 1] : '';
  await connect(uri || undefined);

  await Promise.all([User, Patient, Doctor, Appointment, Prescription, Admission, LabTest, Bill]
    .map((m) => m.deleteMany({})));
  const rand = mulberry32(20261130);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const dayMs = 24 * 60 * 60 * 1000;
  const now = Date.now();

  await User.create([
    { name: 'Clinic Admin', email: 'admin@example.com', passwordHash: await bcrypt.hash('Admin123!', 10), role: 'admin' },
    { name: 'Demo User', email: 'user@example.com', passwordHash: await bcrypt.hash('User12345!', 10), role: 'user' },
  ]);

  const doctors = [];
  for (const h of HOSPITALS) {
    for (let i = 0; i < 3; i += 1) {
      doctors.push(await Doctor.create({ name: `Dr. ${pick(FIRST)} ${pick(LAST)}`, specialty: SPECIALTIES[(HOSPITALS.indexOf(h) * 3 + i) % SPECIALTIES.length], hospital: h }));
    }
  }

  // Patients — 15 per hospital, plus 6 deliberate duplicate registrations.
  const patients = [];
  let seq = 1;
  for (const h of HOSPITALS) {
    for (let i = 0; i < 15; i += 1) {
      const name = `${pick(FIRST)} ${pick(LAST)}`;
      const dob = new Date(1960 + Math.floor(rand() * 50), Math.floor(rand() * 12), 1 + Math.floor(rand() * 28));
      patients.push(await Patient.create({
        patientId: `H${HOSPITALS.indexOf(h) + 1}-P-${String(seq).padStart(4, '0')}`,
        name, dob, gender: pick(['male', 'female', 'female', 'male']),
        phone: `98${String(10000000 + Math.floor(rand() * 89999999))}`,
        hospital: h,
      }));
      seq += 1;
    }
  }
  // Messy case: same person registered twice with a different ID (shared phone).
  for (let d = 0; d < 6; d += 1) {
    const orig = patients[d * 7];
    patients.push(await Patient.create({
      patientId: `H${(d % 4) + 1}-P-${String(seq).padStart(4, '0')}`,
      name: orig.name, dob: orig.dob, gender: orig.gender,
      phone: orig.phone, hospital: HOSPITALS[(d + 1) % 4], externalIds: [],
    }));
    seq += 1;
  }

  // Admissions — some with free-text-only diagnosis, ~15% missing discharge.
  for (const p of patients) {
    const n = 1 + Math.floor(rand() * 2);
    for (let k = 0; k < n; k += 1) {
      const admitAgo = Math.floor(rand() * 120);
      const admit = new Date(now - admitAgo * dayMs);
      const missing = rand() < 0.15;
      const stay = 1 + Math.floor(rand() * 9);
      const coded = rand() < 0.6;
      const dxIdx = Math.floor(rand() * FREE_TEXT_DX.length);
      await Admission.create({
        patient: p._id, hospital: p.hospital, admitDate: admit,
        dischargeDate: missing ? null : new Date(admit.getTime() + stay * dayMs),
        diagnosisText: FREE_TEXT_DX[dxIdx],
        diagnosisCode: coded ? DX_CODES[dxIdx] : null,
        bedId: `B-${Math.floor(rand() * 50) + 1}`,
      });
    }
    // One deliberate 30-day readmission pair for the dashboard metric.
    if (patients.indexOf(p) % 20 === 0) {
      const base = new Date(now - 60 * dayMs);
      await Admission.create({
        patient: p._id, hospital: p.hospital, admitDate: base,
        dischargeDate: new Date(base.getTime() + 4 * dayMs),
        diagnosisText: 'dengue positive, platelets low', diagnosisCode: 'A90', bedId: 'B-7',
      });
      const readmit = new Date(base.getTime() + 18 * dayMs);
      await Admission.create({
        patient: p._id, hospital: p.hospital, admitDate: readmit,
        dischargeDate: new Date(readmit.getTime() + 3 * dayMs),
        diagnosisText: 'fever with cough since 3 days', diagnosisCode: null, bedId: 'B-12',
      });
    }
  }

  for (const p of patients.slice(0, 50)) {
    await LabTest.create({
      patient: p._id, hospital: p.hospital, testName: pick(LABS),
      result: pick(['Normal', 'Normal', 'Abnormal — review', 'Borderline']),
      date: new Date(now - Math.floor(rand() * 90) * dayMs),
    });
    await Bill.create({
      patient: p._id, hospital: p.hospital,
      amount: 500 + Math.floor(rand() * 45000),
      status: pick(['paid', 'paid', 'pending', 'claimed']),
      date: new Date(now - Math.floor(rand() * 90) * dayMs),
    });
  }

  const live = patients.slice(0, 40);
  for (const p of live) {
    const doc = doctors.find((d) => d.hospital === p.hospital) || doctors[0];
    const appt = await Appointment.create({
      patient: p._id, doctor: doc._id, hospital: p.hospital,
      date: new Date(now + (1 + Math.floor(rand() * 14)) * dayMs),
      status: 'scheduled', reason: pick(FREE_TEXT_DX),
    });
    if (rand() < 0.6) {
      await Prescription.create({
        patient: p._id, doctor: doc._id, appointment: appt._id,
        items: [0, 1].map(() => {
          const [drug, dose] = pick(DRUGS);
          return { drug, dose, days: 3 + Math.floor(rand() * 10) };
        }),
        notes: 'Take after food. Review after 5 days.',
      });
    }
  }

  const counts = await Promise.all(
    [Patient, Doctor, Appointment, Prescription, Admission, LabTest, Bill].map((m) => m.countDocuments())
  );
  logger.info('seed complete', {
    patients: counts[0], doctors: counts[1], appointments: counts[2],
    prescriptions: counts[3], admissions: counts[4], labTests: counts[5], bills: counts[6],
  });
  await disconnect();
}

main().catch((err) => {
  logger.error('seed failed', { error: err.message });
  process.exit(1);
});
