'use strict';

const DAY_MS = 24 * 60 * 60 * 1000;

// Pure function over plain admission objects:
// { patientKey, hospital, admitDate, dischargeDate|null }
// Used by the admin dashboard and unit-tested in isolation.
function computeMetrics(admissions, { totalBeds = 200 } = {}) {
  const list = (admissions || []).map((a) => ({
    patientKey: String(a.patientKey),
    hospital: a.hospital,
    admit: new Date(a.admitDate).getTime(),
    discharge: a.dischargeDate ? new Date(a.dischargeDate).getTime() : null,
  }));

  const discharged = list.filter((a) => a.discharge !== null && a.discharge >= a.admit);
  const stays = discharged.map((a) => (a.discharge - a.admit) / DAY_MS);
  const alosDays = stays.length ? stays.reduce((s, v) => s + v, 0) / stays.length : 0;
  const occupiedBeds = list.filter((a) => a.discharge === null).length;

  // 30-day readmission: a discharge counts as readmitted when the same
  // patient has another admission starting within (0, 30] days after it.
  const byPatient = new Map();
  for (const a of list) {
    if (!byPatient.has(a.patientKey)) byPatient.set(a.patientKey, []);
    byPatient.get(a.patientKey).push(a);
  }
  let indexDischarges = 0;
  let readmitted = 0;
  for (const staysOf of byPatient.values()) {
    staysOf.sort((x, y) => x.admit - y.admit);
    for (let i = 0; i < staysOf.length; i += 1) {
      if (staysOf[i].discharge === null) continue;
      indexDischarges += 1;
      const next = staysOf[i + 1];
      if (next && next.admit > staysOf[i].discharge && next.admit - staysOf[i].discharge <= 30 * DAY_MS) {
        readmitted += 1;
      }
    }
  }

  const byHospital = {};
  for (const a of list) {
    const h = byHospital[a.hospital] || (byHospital[a.hospital] = { admissions: 0, occupied: 0, stays: [] });
    h.admissions += 1;
    if (a.discharge === null) h.occupied += 1;
    else if (a.discharge >= a.admit) h.stays.push((a.discharge - a.admit) / DAY_MS);
  }
  const hospitals = Object.entries(byHospital).map(([hospital, h]) => ({
    hospital,
    admissions: h.admissions,
    occupied: h.occupied,
    alosDays: h.stays.length ? round2(h.stays.reduce((s, v) => s + v, 0) / h.stays.length) : 0,
  }));

  return {
    alosDays: round2(alosDays),
    occupiedBeds,
    totalBeds,
    occupancyRate: totalBeds ? round2(occupiedBeds / totalBeds) : 0,
    readmission30Rate: indexDischarges ? round2(readmitted / indexDischarges) : 0,
    indexDischarges,
    readmitted,
    totalAdmissions: list.length,
    hospitals,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = { computeMetrics };
