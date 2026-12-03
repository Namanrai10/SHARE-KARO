import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('sharekaro_token'));
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sharekaro_user') || 'null'); }
    catch { return null; }
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const logout = () => { setToken(null); setUser(null); };
    window.addEventListener('sharekaro:logout', logout);
    if (token) {
      api.get('/auth/me').then(({ data }) => {
        setUser(data.user);
        localStorage.setItem('sharekaro_user', JSON.stringify(data.user));
      }).catch(() => logout()).finally(() => setReady(true));
    } else setReady(true);
    return () => window.removeEventListener('sharekaro:logout', logout);
  }, []);

  const value = useMemo(() => ({
    user, token, ready,
    signIn(session) {
      localStorage.setItem('sharekaro_token', session.token);
      localStorage.setItem('sharekaro_user', JSON.stringify(session.user));
      setToken(session.token);
      setUser(session.user);
    },
    updateUser(nextUser) {
      localStorage.setItem('sharekaro_user', JSON.stringify(nextUser));
      setUser(nextUser);
    },
    signOut() {
      localStorage.removeItem('sharekaro_token');
      localStorage.removeItem('sharekaro_user');
      setToken(null);
      setUser(null);
    },
  }), [user, token, ready]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
