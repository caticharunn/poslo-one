import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

type AuthState = { session: Session | null; user: User | null; ready: boolean };

const AuthContext = createContext<AuthState>({ session: null, user: null, ready: false });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={{ session, user: session?.user ?? null, ready }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

// Kontakt iz profila (isti redoslijed kao na webu: poslo_name, full_name, name).
export function contactOf(user: User | null) {
  const m = (user?.user_metadata || {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return { name: s(m.poslo_name) || s(m.full_name) || s(m.name), phone: s(m.phone), email: s(user?.email) };
}

export function isValidPhone(v: string) {
  if (!/^[+\d][\d\s\-/()]*$/.test(v.trim())) return false;
  const d = v.replace(/\D/g, '');
  return d.length >= 6 && d.length <= 20;
}
