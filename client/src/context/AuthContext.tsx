import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Business, User } from '../types';
import { api, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../services/api';

interface AuthContextValue {
  user: User | null;
  business: Business | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    business_name?: string;
    industry?: string;
    timezone?: string;
    currency?: string;
  }) => Promise<void>;
  logout: () => void;
  refreshBusiness: () => Promise<void>;
  setBusiness: (biz: Business) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setBusiness(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api.auth
      .me()
      .then((res) => {
        setUser(res.user);
        setBusiness(res.business);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
        setBusiness(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.auth.login({ email, password });
    setStoredToken(res.token);
    setUser(res.user);
    setBusiness(res.business);
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    password: string;
    business_name?: string;
    industry?: string;
    timezone?: string;
    currency?: string;
  }) => {
    const res = await api.auth.register(payload);
    setStoredToken(res.token);
    setUser(res.user);
    setBusiness(res.business);
  };

  const refreshBusiness = async () => {
    const res = await api.business.get();
    setBusiness(res.business);
  };

  return (
    <AuthContext.Provider
      value={{ user, business, loading, login, register, logout, refreshBusiness, setBusiness }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
