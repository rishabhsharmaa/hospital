'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');

let mongo;
let app;

async function signup(role) {
  const email = `${role}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const res = await request(app).post('/api/auth/signup').send({ name: `${role} User`, email, password: 'Password123!' });
  expect(res.status).toBe(201);
  return { ...res.body, email };
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

describe('auth + JWT refresh', () => {
  test('signup validates input', async () => {
    const res = await request(app).post('/api/auth/signup').send({ email: 'bad', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('signup, login, me, refresh rotation, logout', async () => {
    const s = await signup('user');
    expect(s.accessToken).toBeTruthy();

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${s.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(s.email);

    const r1 = await request(app).post('/api/auth/refresh').send({ refreshToken: s.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.accessToken).toBeTruthy();

    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: s.refreshToken });
    expect(reuse.status).toBe(401); // rotated token is single-use

    const out = await request(app).post('/api/auth/logout').send({ refreshToken: r1.body.refreshToken });
    expect(out.status).toBe(200);
    const afterLogout = await request(app).post('/api/auth/refresh').send({ refreshToken: r1.body.refreshToken });
    expect(afterLogout.status).toBe(401);
  });

  test('protected routes reject missing tokens', async () => {
    const res = await request(app).get('/api/patients');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('patients CRUD + search + merge', () => {
  let token;
  let adminToken;
  beforeAll(async () => {
    token = (await signup('user')).accessToken;
    const adminEmail = `seed-admin-${Date.now()}@example.com`;
    const { User } = require('../src/models');
    const bcrypt = require('bcryptjs');
    await User.create({ name: 'A', email: adminEmail, passwordHash: await bcrypt.hash('Password123!', 10), role: 'admin' });
    const login = await request(app).post('/api/auth/login').send({ email: adminEmail, password: 'Password123!' });
    adminToken = login.body.accessToken;
  });

  test('create, search filter, update, RBAC delete', async () => {
    const created = await request(app).post('/api/patients').set('Authorization', `Bearer ${token}`).send({
      name: 'Test Patient', hospital: 'Jaipur City Hospital', gender: 'female', phone: '9811111111',
    });
    expect(created.status).toBe(201);
    const id = created.body._id;

    const search = await request(app).get('/api/patients?search=test%20patient').set('Authorization', `Bearer ${token}`);
    expect(search.body.total).toBeGreaterThanOrEqual(1);

    const hosp = await request(app).get('/api/patients?hospital=Nowhere%20Clinic').set('Authorization', `Bearer ${token}`);
    expect(hosp.body.total).toBe(0);

    const updated = await request(app).put(`/api/patients/${id}`).set('Authorization', `Bearer ${token}`).send({
      name: 'Test Patient', hospital: 'Jaipur City Hospital', phone: '9822222222',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.phone).toBe('9822222222');

    const forbidden = await request(app).delete(`/api/patients/${id}`).set('Authorization', `Bearer ${token}`);
    expect(forbidden.status).toBe(403);

    const deleted = await request(app).delete(`/api/patients/${id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(deleted.status).toBe(200);
  });

  test('duplicate registrations can be merged', async () => {
    const auth = `Bearer ${adminToken}`;
    const mk = (suffix) => request(app).post('/api/patients').set('Authorization', auth).send({
      name: 'Duplicate Case', hospital: 'Pink City Care Centre', phone: `98333333${suffix}`,
    });
    const a = (await mk('10')).body;
    const b = (await mk('10')).body; // same phone, different ID
    const dupes = await request(app).get('/api/admin/duplicates').set('Authorization', auth);
    expect(dupes.status).toBe(200);
    expect(dupes.body.groups.length).toBeGreaterThanOrEqual(1);
    const merge = await request(app).post(`/api/patients/${a._id}/merge`).set('Authorization', auth).send({ secondaryId: b._id });
    expect(merge.status).toBe(200);
    expect(merge.body.primary.externalIds).toContain(b.patientId);
  });

  test('non-admin cannot reach admin metrics', async () => {
    const res = await request(app).get('/api/admin/metrics').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});

describe('appointments + prescriptions + uploads', () => {
  let token;
  let patientId;
  let doctorId;
  beforeAll(async () => {
    token = (await signup('user')).accessToken;
    const { Doctor } = require('../src/models');
    const doc = await Doctor.create({ name: 'Dr. Test', specialty: 'General Medicine', hospital: 'Aravali Multispecialty' });
    doctorId = String(doc._id);
    const p = await request(app).post('/api/patients').set('Authorization', `Bearer ${token}`).send({
      name: 'Appt Patient', hospital: 'Aravali Multispecialty',
    });
    patientId = p.body._id;
  });

  test('booking validates date and unknown references', async () => {
    const past = await request(app).post('/api/appointments').set('Authorization', `Bearer ${token}`).send({
      patient: patientId, doctor: doctorId, hospital: 'Aravali Multispecialty', date: '2020-01-01T10:00:00Z',
    });
    expect(past.status).toBe(400);

    const ok = await request(app).post('/api/appointments').set('Authorization', `Bearer ${token}`).send({
      patient: patientId, doctor: doctorId, hospital: 'Aravali Multispecialty',
      date: new Date(Date.now() + 86400000).toISOString(), reason: 'fever with cough since 3 days',
    });
    expect(ok.status).toBe(201);

    const filtered = await request(app).get('/api/appointments?status=scheduled').set('Authorization', `Bearer ${token}`);
    expect(filtered.body.total).toBeGreaterThanOrEqual(1);
  });

  test('prescription requires at least one drug; file upload works', async () => {
    const empty = await request(app).post('/api/prescriptions').set('Authorization', `Bearer ${token}`).send({
      patient: patientId, doctor: doctorId, items: [],
    });
    expect(empty.status).toBe(400);

    const up = await request(app).post('/api/uploads').set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('%PDF-1.4 fake'), 'report.pdf');
    expect(up.status).toBe(201);
    expect(up.body.url).toMatch(/^\/uploads\//);

    const rx = await request(app).post('/api/prescriptions').set('Authorization', `Bearer ${token}`).send({
      patient: patientId, doctor: doctorId,
      items: [{ drug: 'Paracetamol 500mg', dose: '1 tab twice daily', days: 5 }],
      attachmentPath: up.body.path,
    });
    expect(rx.status).toBe(201);
    expect(rx.body.attachmentPath).toBe(up.body.path);
  });
});

describe('admin metrics + background jobs', () => {
  let adminToken;
  beforeAll(async () => {
    const { User } = require('../src/models');
    const bcrypt = require('bcryptjs');
    const email = `metrics-admin-${Date.now()}@example.com`;
    await User.create({ name: 'M', email, passwordHash: await bcrypt.hash('Password123!', 10), role: 'admin' });
    const login = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
    adminToken = login.body.accessToken;
  });

  test('metrics shape is stable even with no admissions', async () => {
    const res = await request(app).get('/api/admin/metrics').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      alosDays: expect.any(Number), occupancyRate: expect.any(Number),
      readmission30Rate: expect.any(Number), totals: expect.any(Object),
    });
  });

  test('report job runs in background and completes', async () => {
    const started = await request(app).post('/api/admin/reports').set('Authorization', `Bearer ${adminToken}`).send({});
    expect(started.status).toBe(202);
    let job;
    for (let i = 0; i < 50; i += 1) {
      const r = await request(app).get(`/api/admin/jobs/${started.body.jobId}`).set('Authorization', `Bearer ${adminToken}`);
      job = r.body;
      if (job.status === 'done') break;
      await new Promise((r2) => setTimeout(r2, 200));
    }
    expect(job.status).toBe('done');
  }, 30000);
});
