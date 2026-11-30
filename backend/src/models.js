'use strict';
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
  },
  { timestamps: true }
);

const patientSchema = new mongoose.Schema(
  {
    patientId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    dob: { type: Date },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    phone: { type: String, trim: true, index: true },
    hospital: { type: String, required: true, index: true },
    externalIds: { type: [String], default: [] },
    mergedInto: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', default: null },
  },
  { timestamps: true }
);

const doctorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    hospital: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

const appointmentSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    hospital: { type: String, required: true, index: true },
    date: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    reason: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

const prescriptionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    items: {
      type: [{ drug: { type: String, required: true }, dose: String, days: Number }],
      validate: (v) => v.length > 0,
    },
    notes: { type: String, maxlength: 2000 },
    attachmentPath: { type: String },
  },
  { timestamps: true }
);

const admissionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    hospital: { type: String, required: true, index: true },
    admitDate: { type: Date, required: true },
    dischargeDate: { type: Date, default: null }, // missing = still admitted (messy source data)
    diagnosisText: { type: String }, // free text from source registers
    diagnosisCode: { type: String, default: null }, // null = never coded (messy source data)
    bedId: { type: String },
  },
  { timestamps: true }
);

const labTestSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    hospital: { type: String, required: true },
    testName: { type: String, required: true },
    result: { type: String },
    date: { type: Date, required: true },
  },
  { timestamps: true }
);

const billSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    hospital: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['pending', 'paid', 'claimed'], default: 'pending' },
    date: { type: Date, required: true },
  },
  { timestamps: true }
);

const refreshTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    revoked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = {
  User: mongoose.model('User', userSchema),
  Patient: mongoose.model('Patient', patientSchema),
  Doctor: mongoose.model('Doctor', doctorSchema),
  Appointment: mongoose.model('Appointment', appointmentSchema),
  Prescription: mongoose.model('Prescription', prescriptionSchema),
  Admission: mongoose.model('Admission', admissionSchema),
  LabTest: mongoose.model('LabTest', labTestSchema),
  Bill: mongoose.model('Bill', billSchema),
  RefreshToken: mongoose.model('RefreshToken', refreshTokenSchema),
};
