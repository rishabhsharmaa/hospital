import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function onLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="shell">
      <nav className="nav">
        <Link className="brand" to="/">Jaipur Clinic Platform</Link>
        <div className="links">
          {user ? (
            <>
              <Link to="/appointments">Appointments</Link>
              <Link to="/patients">Patients</Link>
              <Link to="/prescriptions">Prescriptions</Link>
              {user.role === 'admin' && <Link to="/admin">Admin</Link>}
              <span className="who">{user.name} ({user.role})</span>
              <button onClick={onLogout}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login">Login</Link>
              <Link to="/signup">Sign up</Link>
            </>
          )}
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
