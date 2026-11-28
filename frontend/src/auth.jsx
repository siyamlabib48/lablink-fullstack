import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api.get('/api/auth/me');
        if (!cancelled) setUser(me.user || me);
      } catch {
        setToken(null);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function login(email, password) {
    const data = await api.post('/api/auth/login', { email, password });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function register(payload) {
    const data = await api.post('/api/auth/register', payload);
    return data.user || data;
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  async function refresh() {
    try {
      const me = await api.get('/api/auth/me');
      setUser(me.user || me);
    } catch {
      /* keep current user */
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const STAFF_ROLES = ['owner', 'coordinator', 'dedicated_teacher', 'teacher'];
export const NOTICE_ROLES = [...STAFF_ROLES, 'cr', 'acr'];

export function isStaff(user) {
  return !!user && STAFF_ROLES.includes(user.staff_role);
}

export function roleLabel(role) {
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'coordinator':
      return 'Coordinator';
    case 'dedicated_teacher':
      return 'Dedicated Teacher';
    case 'teacher':
      return 'Teacher';
    case 'cr':
      return 'CR';
    case 'acr':
      return 'ACR';
    default:
      return 'Student';
  }
}
