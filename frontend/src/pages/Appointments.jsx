import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Appointments() {
  const [items, setItems] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ patient: '', doctor: '', hospital: 'Jaipur City Hospital', date: '', reason: '' });

  async function load() {
    try {
      const q = new URLSearchParams({ limit: '200' });
      if (status) q.set('status', status);
      setItems((await api.get(`/api/appointments?${q}`)).items);
    } catch (err) { setError(err.message); }
  }

  useEffect(() => {
    load();
    api.get('/api/patients?limit=100').then((d) => setPatients(d.items)).catch(() => {});
    api.get('/api/doctors').then((d) => setDoctors(d.items)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e) {
    e.preventDefault();
    if (!form.patient || !form.doctor) { setError('Choose a patient and a doctor.'); return; }
    if (!form.date || new Date(form.date).getTime() < Date.now()) { setError('Pick a future date and time.'); return; }
    try {
      setError('');
      await api.post('/api/appointments', form);
      setForm({ patient: '', doctor: '', hospital: form.hospital, date: '', reason: '' });
      await load();
    } catch (err) { setError(err.message); }
  }

  async function setApptStatus(id, next) {
    try { await api.put(`/api/appointments/${id}`, { status: next }); await load(); }
    catch (err) { setError(err.message); }
  }

  return (
    <div>
      <h1>Appointments</h1>
      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="scheduled">scheduled</option>
          <option value="completed">completed</option>
          <option value="cancelled">cancelled</option>
        </select>
        <button onClick={load}>Filter</button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="grid">
        <div className="card">
          <h2>List ({items.length})</h2>
          <table>
            <thead><tr><th>When</th><th>Patient</th><th>Doctor</th><th>Status</th><th></th></tr></thead>
            <tbody>{items.map((a) => (
              <tr key={a._id}>
                <td>{new Date(a.date).toLocaleString()}</td>
                <td>{a.patient?.name}</td><td>{a.doctor?.name}</td><td>{a.status}</td>
                <td>
                  {a.status === 'scheduled' && <>
                    <button onClick={() => setApptStatus(a._id, 'completed')}>Complete</button>{' '}
                    <button onClick={() => setApptStatus(a._id, 'cancelled')}>Cancel</button>
                  </>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="card">
          <h2>Book appointment</h2>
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
                {doctors.map((d) => <option key={d._id} value={d._id}>{d.name} — {d.specialty}</option>)}
              </select>
            </label>
            <label>Date & time<input type="datetime-local" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label>Reason<input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
            <button type="submit">Book</button>
          </form>
        </div>
      </div>
    </div>
  );
}
