import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(api.USER_KEY)) || null;
    } catch {
      return null;
    }
  });
  const [checking, setChecking] = useState(() => !!localStorage.getItem(api.TOKEN_KEY));

  const logout = useCallback(() => {
    localStorage.removeItem(api.TOKEN_KEY);
    localStorage.removeItem(api.USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(api.TOKEN_KEY)) return;
    api.getMe()
      .then(({ data }) => {
        setUser(data);
        localStorage.setItem(api.USER_KEY, JSON.stringify(data));
      })
      .catch((err) => {
        if (err.response?.status === 401) logout();
      })
      .finally(() => setChecking(false));
  }, [logout]);

  const login = useCallback(async (username, password) => {
    const { data } = await api.login(username, password);
    localStorage.setItem(api.TOKEN_KEY, data.token);
    localStorage.setItem(api.USER_KEY, JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(() => ({
    user, checking, login, logout, isAuthenticated: !!user && !!localStorage.getItem(api.TOKEN_KEY),
  }), [user, checking, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus di dalam AuthProvider');
  return ctx;
}
