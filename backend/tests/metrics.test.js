'use strict';
const { computeMetrics } = require('../src/utils/metrics');

const A = (patientKey, admitDate, dischargeDate, hospital = 'H1') => ({
  patientKey, hospital, admitDate, dischargeDate,
});

describe('computeMetrics', () => {
  test('average length of stay over discharged admissions only', () => {
    const m = computeMetrics([
      A('p1', '2026-01-01', '2026-01-05'), // 4 days
      A('p2', '2026-01-01', '2026-01-03'), // 2 days
      A('p3', '2026-02-01', null), // still admitted: excluded from ALOS
    ]);
    expect(m.alosDays).toBe(3);
    expect(m.occupiedBeds).toBe(1);
    expect(m.totalAdmissions).toBe(3);
  });

  test('bed occupancy rate against configured bed pool', () => {
    const m = computeMetrics([A('p1', '2026-01-01', null), A('p2', '2026-01-01', '2026-01-04')], { totalBeds: 50 });
    expect(m.occupancyRate).toBe(0.02);
  });

  test('30-day readmission counts a return within (0, 30] days', () => {
    const m = computeMetrics([
      A('p1', '2026-01-01', '2026-01-05'),
      A('p1', '2026-01-20', '2026-01-22'), // 15 days later -> readmitted
      A('p2', '2026-01-01', '2026-01-05'),
      A('p2', '2026-03-01', '2026-03-02'), // 55 days later -> not readmitted
    ]);
    expect(m.indexDischarges).toBe(4);
    expect(m.readmitted).toBe(1);
    expect(m.readmission30Rate).toBe(0.25);
  });

  test('exactly 30 days counts, 31 does not', () => {
    const on = computeMetrics([A('p1', '2026-01-01', '2026-01-05'), A('p1', '2026-02-04', '2026-02-05')]);
    expect(on.readmitted).toBe(1);
    const off = computeMetrics([A('p1', '2026-01-01', '2026-01-05'), A('p1', '2026-02-05', '2026-02-06')]);
    expect(off.readmitted).toBe(0);
  });

  test('empty input yields zeros, not NaN', () => {
    const m = computeMetrics([]);
    expect(m).toMatchObject({ alosDays: 0, occupiedBeds: 0, occupancyRate: 0, readmission30Rate: 0 });
  });

  test('per-hospital breakdown', () => {
    const m = computeMetrics([
      A('p1', '2026-01-01', '2026-01-03', 'H1'),
      A('p2', '2026-01-01', null, 'H2'),
    ]);
    const h1 = m.hospitals.find((h) => h.hospital === 'H1');
    const h2 = m.hospitals.find((h) => h.hospital === 'H2');
    expect(h1.alosDays).toBe(2);
    expect(h2.occupied).toBe(1);
  });
});
