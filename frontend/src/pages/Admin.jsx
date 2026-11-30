import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Admin() {
  const [metrics, setMetrics] = useState(null);
  const [dupes, setDupes] = useState([]);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/admin/metrics').then(setMetrics).catch((err) => setError(err.message));
    api.get('/api/admin/duplicates').then((d) => setDupes(d.groups)).catch(() => {});
  }, []);

  async function merge(primaryId, secondaryId) {
    if (!window.confirm('Merge these duplicate records?')) return;
    try {
      await api.post(`/api/patients/${primaryId}/merge`, { secondaryId });
      setDupes((await api.get('/api/admin/duplicates')).groups);
    } catch (err) { setError(err.message); }
  }

  async function runReport() {
    try {
      const started = await api.post('/api/admin/reports', {});
      setJob({ id: started.jobId, status: started.status });
      const poll = setInterval(async () => {
        const j = await api.get(`/api/admin/jobs/${started.jobId}`);
        setJob(j);
        if (j.status === 'done' || j.status === 'failed') clearInterval(poll);
      }, 500);
    } catch (err) { setError(err.message); }
  }

  if (!metrics && !error) return <p>Loading…</p>;

  return (
    <div>
      <h1>Admin dashboard</h1>
      {error && <p className="error">{error}</p>}
      {metrics && (
        <>
          <div className="stats">
            <div className="stat"><span>Avg length of stay</span><strong>{metrics.alosDays} days</strong></div>
            <div className="stat"><span>Bed occupancy</span><strong>{metrics.occupiedBeds}/{metrics.totalBeds} ({(metrics.occupancyRate * 100).toFixed(1)}%)</strong></div>
            <div className="stat"><span>30-day readmission</span><strong>{(metrics.readmission30Rate * 100).toFixed(1)}% ({metrics.readmitted}/{metrics.indexDischarges})</strong></div>
            <div className="stat"><span>Totals</span><strong>{metrics.totals.patients} patients · {metrics.totals.appointments} appts · {metrics.totals.prescriptions} rx</strong></div>
          </div>
          <div className="card">
            <h2>By hospital</h2>
            <table>
              <thead><tr><th>Hospital</th><th>Admissions</th><th>Occupied</th><th>ALOS (days)</th></tr></thead>
              <tbody>{metrics.hospitals.map((h) => (
                <tr key={h.hospital}><td>{h.hospital}</td><td>{h.admissions}</td><td>{h.occupied}</td><td>{h.alosDays}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="card">
        <h2>Duplicate registrations ({dupes.length} groups)</h2>
        {dupes.length === 0 ? <p>No duplicates found.</p> : dupes.map((g, i) => (
          <div key={i} className="dupe">
            {g.map((p) => <span key={p.id}>{p.name} ({p.patientId}, {p.phone || 'no phone'}) </span>)}
            <button onClick={() => merge(g[0].id, g[1].id)}>Merge into {g[0].patientId}</button>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Background report job</h2>
        <button onClick={runReport}>Generate census report</button>
        {job && <p>Job {job.id}: <strong>{job.status}</strong>{job.result ? ` — ${JSON.stringify(job.result)}` : ''}</p>}
      </div>
    </div>
  );
}
