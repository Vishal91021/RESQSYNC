import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/authApi';
import { getStoredToken, setStoredToken } from '../api/client';

const AuthContext = createContext(null);

const LEGACY_SESSION_KEY = 'resqsync_active_session';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      const token = getStoredToken();
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await authApi.me();
        if (active) {
          setUser(res.user || null);
        }
      } catch {
        setStoredToken(null);
        localStorage.removeItem(LEGACY_SESSION_KEY);
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = async ({ email, password }) => {
    const res = await authApi.login({
      email: (email || '').trim().toLowerCase(),
      password,
    });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async ({ name, email, password, role }) => {
    const res = await authApi.register({
      name: (name || '').trim(),
      email: (email || '').trim().toLowerCase(),
      password,
      role,
    });
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    authApi.logout().catch(() => {});
    setStoredToken(null);
    localStorage.removeItem(LEGACY_SESSION_KEY);
    setUser(null);
  };

  const canDispatch = user && ['Coordinator', 'admin', 'dispatcher'].includes(user.role);
  const canOperate =
    user &&
    ['Coordinator', 'Organization / Resource Manager', 'admin', 'dispatcher', 'responder'].includes(
      user.role
    );

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, canDispatch, canOperate }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
