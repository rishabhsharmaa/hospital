import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const [upcoming, setUpcoming] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/appointments?status=scheduled')
      .then((d) => setUpcoming(d.items.slice(0, 5)))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div>
      <h1>Welcome, {user?.name}</h1>
      {error && <p className="error">{error}</p>}
      <div className="grid">
        <div className="card">
          <h2>Upcoming appointments</h2>
          {upcoming.length === 0 ? <p>None scheduled. <Link to="/appointments">Book one</Link>.</p> : (
            <ul>{upcoming.map((a) => (
              <li key={a._id}>{new Date(a.date).toLocaleString()} — {a.patient?.name} with {a.doctor?.name} ({a.hospital})</li>
            ))}</ul>
          )}
        </div>
        <div className="card">
          <h2>Quick actions</h2>
          <p><Link to="/appointments">Book appointment</Link></p>
          <p><Link to="/patients">Manage patients</Link></p>
          <p><Link to="/prescriptions">E-prescriptions</Link></p>
          {user?.role === 'admin' && <p><Link to="/admin">Admin dashboard</Link></p>}
        </div>
      </div>
    </div>
  );
}
