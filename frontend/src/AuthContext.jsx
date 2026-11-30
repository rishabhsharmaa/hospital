import { createContext, useContext, useEffect, useState } from 'react';
import { api, setAccessToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = localStorage.getItem('refreshToken');
    if (!refresh) { setReady(true); return; }
    api.post('/api/auth/refresh', { refreshToken: refresh }, { auth: false })
      .then((d) => {
        setAccessToken(d.accessToken);
        localStorage.setItem('refreshToken', d.refreshToken);
        return api.get('/api/auth/me');
      })
      .then((d) => setUser(d.user))
      .catch(() => localStorage.removeItem('refreshToken'))
      .finally(() => setReady(true));
  }, []);

  async function saveSession(data) {
    setAccessToken(data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    setUser(data.user);
  }

  async function login(email, password) {
    await saveSession(await api.post('/api/auth/login', { email, password }, { auth: false }));
  }

  async function signup(name, email, password) {
    await saveSession(await api.post('/api/auth/signup', { name, email, password }, { auth: false }));
  }

  async function logout() {
    const refresh = localStorage.getItem('refreshToken');
    if (refresh) {
      try { await api.post('/api/auth/logout', { refreshToken: refresh }); } catch { /* ignore */ }
    }
    localStorage.removeItem('refreshToken');
    setAccessToken(null);
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, ready, login, signup, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
