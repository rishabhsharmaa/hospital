import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const HOSPITALS = ['', 'Jaipur City Hospital', 'Pink City Care Centre', 'Aravali Multispecialty', 'Johari Bazaar Clinic'];

export default function Patients() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [hospital, setHospital] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', hospital: HOSPITALS[1], gender: 'female', phone: '', dob: '' });
  const [editing, setEditing] = useState(null);

  async function load() {
    try {
      const q = new URLSearchParams({ search, hospital, limit: '50' });
      setItems((await api.get(`/api/patients?${q}`)).items);
    } catch (err) { setError(err.message); }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e) {
    e.preventDefault();
    if (form.name.trim().length < 2) { setError('Patient name is required.'); return; }
    if (!form.hospital) { setError('Hospital is required.'); return; }
    try {
      setError('');
      if (editing) {
        await api.put(`/api/patients/${editing}`, { ...form, dob: form.dob || undefined });
      } else {
        await api.post('/api/patients', { ...form, dob: form.dob || undefined });
      }
      setEditing(null);
      setForm({ name: '', hospital: HOSPITALS[1], gender: 'female', phone: '', dob: '' });
      await load();
    } catch (err) { setError(err.message); }
  }

  async function remove(id) {
    if (!window.confirm('Delete this patient?')) return;
    try { await api.del(`/api/patients/${id}`); await load(); }
    catch (err) { setError(err.message); }
  }

  function edit(p) {
    setEditing(p._id);
    setForm({ name: p.name, hospital: p.hospital, gender: p.gender || 'female', phone: p.phone || '', dob: p.dob ? p.dob.slice(0, 10) : '' });
  }

  return (
    <div>
      <h1>Patients</h1>
      <div className="toolbar">
        <input placeholder="Search name, ID, phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={hospital} onChange={(e) => setHospital(e.target.value)}>
          {HOSPITALS.map((h) => <option key={h} value={h}>{h || 'All hospitals'}</option>)}
        </select>
        <button onClick={load}>Search</button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="grid">
        <div className="card">
          <h2>Records ({items.length})</h2>
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>Hospital</th><th>Phone</th><th></th></tr></thead>
            <tbody>{items.map((p) => (
              <tr key={p._id}>
                <td>{p.patientId}</td><td>{p.name}</td><td>{p.hospital}</td><td>{p.phone || '—'}</td>
                <td><button onClick={() => edit(p)}>Edit</button>{' '}
                  {user?.role === 'admin' && <button onClick={() => remove(p._id)}>Delete</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="card">
          <h2>{editing ? 'Edit patient' : 'New patient'}</h2>
          <form onSubmit={submit}>
            <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label>Hospital
              <select value={form.hospital} onChange={(e) => setForm({ ...form, hospital: e.target.value })}>
                {HOSPITALS.slice(1).map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <label>Gender
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="female">female</option><option value="male">male</option><option value="other">other</option>
              </select>
            </label>
            <label>Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label>DOB<input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} /></label>
            <button type="submit">{editing ? 'Save' : 'Create'}</button>
            {editing && <button type="button" onClick={() => { setEditing(null); setForm({ name: '', hospital: HOSPITALS[1], gender: 'female', phone: '', dob: '' }); }}>Cancel</button>}
          </form>
        </div>
      </div>
    </div>
  );
}
