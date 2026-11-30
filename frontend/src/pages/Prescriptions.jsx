import { useEffect, useState } from 'react';
import { api, assetUrl } from '../api.js';

export default function Prescriptions() {
  const [items, setItems] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ patient: '', doctor: '', drug: '', dose: '', days: 5, notes: '' });
  const [file, setFile] = useState(null);

  async function load() {
    try { setItems((await api.get('/api/prescriptions')).items); }
    catch (err) { setError(err.message); }
  }

  useEffect(() => {
    load();
    api.get('/api/patients?limit=100').then((d) => setPatients(d.items)).catch(() => {});
    api.get('/api/doctors').then((d) => setDoctors(d.items)).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (!form.patient || !form.doctor) { setError('Choose a patient and a doctor.'); return; }
    if (!form.drug.trim()) { setError('Enter at least one drug.'); return; }
    try {
      setError('');
      let attachmentPath;
      if (file) attachmentPath = (await api.upload(file)).path;
      await api.post('/api/prescriptions', {
        patient: form.patient, doctor: form.doctor,
        items: [{ drug: form.drug.trim(), dose: form.dose, days: Number(form.days) || 5 }],
        notes: form.notes, attachmentPath,
      });
      setForm({ patient: '', doctor: '', drug: '', dose: '', days: 5, notes: '' });
      setFile(null);
      await load();
    } catch (err) { setError(err.message); }
  }

  return (
    <div>
      <h1>E-prescriptions</h1>
      {error && <p className="error">{error}</p>}
      <div className="grid">
        <div className="card">
          <h2>List ({items.length})</h2>
          <table>
            <thead><tr><th>Date</th><th>Patient</th><th>Drugs</th><th>Attachment</th></tr></thead>
            <tbody>{items.map((r) => (
              <tr key={r._id}>
                <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                <td>{r.patient?.name}</td>
                <td>{r.items.map((i) => i.drug).join(', ')}</td>
                <td>{r.attachmentPath ? <a href={assetUrl(r.attachmentPath)} target="_blank" rel="noreferrer">view</a> : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="card">
          <h2>New prescription</h2>
          <form onSubmit={submit}>
            <label>Patient
              <select value={form.patient} onChange={(e) => setForm({ ...form, patient: e.target.value })}>
                <option value="">— select —</option>
                {patients.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.patientId})</option>)}
              </select>
            </label>
            <label>Doctor
              <select value={form.doctor} onChange={(e) => setForm({ ...form, doctor: e.target.value })}>
                <option value="">— select —</option>
                {doctors.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </label>
            <label>Drug<input value={form.drug} onChange={(e) => setForm({ ...form, drug: e.target.value })} placeholder="Paracetamol 500mg" /></label>
            <label>Dose<input value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} placeholder="1 tab twice daily" /></label>
            <label>Days<input type="number" min="1" max="365" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></label>
            <label>Notes<input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
            <label>Attachment (image/PDF, 5MB)<input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} /></label>
            <button type="submit">Create</button>
          </form>
        </div>
      </div>
    </div>
  );
}
