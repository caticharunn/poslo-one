import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { SITE } from '../theme';
import { normalizeSchedule, type Schedule } from '../shared/schedule';

// Podaci firme za panel: prepisano iz app/dashboard/_lib/business-context.tsx i layout.tsx (loadBusiness).
export type DashboardBusiness = {
  id: string; slug: string; name: string; category: string; city: string; address: string; phone: string; owner_email: string;
  work_start: string; work_end: string; work_days: string[]; google_review_url: string; rebook_weeks: number | null;
  closed_dates: string[]; schedule: Schedule | null; logo_url: string; plan: 'starter' | 'pro'; auto_confirm: boolean; cancel_notice_hours: number;
  jobs_mode: 'on' | 'off' | null; jobs_enabled: boolean; created_at: string;
};

export function normalizeBusiness(b: Record<string, any> | null | undefined): DashboardBusiness {
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    id: str(b?.id), slug: str(b?.slug), name: str(b?.name), category: str(b?.category), city: str(b?.city), address: str(b?.address),
    phone: str(b?.phone), owner_email: str(b?.owner_email), work_start: str(b?.work_start), work_end: str(b?.work_end),
    work_days: Array.isArray(b?.work_days) ? b!.work_days.filter((d: unknown): d is string => typeof d === 'string') : [],
    google_review_url: str(b?.google_review_url), rebook_weeks: typeof b?.rebook_weeks === 'number' ? b.rebook_weeks : null,
    closed_dates: Array.isArray(b?.closed_dates) ? b!.closed_dates.filter((d: unknown): d is string => typeof d === 'string') : [],
    schedule: normalizeSchedule(b?.schedule), logo_url: str(b?.logo_url), plan: b?.plan === 'starter' ? 'starter' : 'pro',
    auto_confirm: b?.auto_confirm !== false, cancel_notice_hours: typeof b?.cancel_notice_hours === 'number' ? b.cancel_notice_hours : 2, jobs_mode: b?.jobs_mode === 'on' || b?.jobs_mode === 'off' ? b.jobs_mode : null,
    jobs_enabled: b?.jobs_enabled === true, created_at: str(b?.created_at),
  };
}

type Status = 'loading' | 'active' | 'unauthenticated' | 'pending' | 'suspended' | 'expired' | 'no-business' | 'error';
type Ctx = { business: DashboardBusiness; ownerName: string; status: Status; refresh: () => Promise<void> };
const BusinessCtx = createContext<Ctx | null>(null);
export const useBusiness = () => {
  const v = useContext(BusinessCtx);
  if (!v) throw new Error('useBusiness mora biti unutar panela.');
  return v;
};

export async function token() {
  return (await supabase.auth.getSession()).data.session?.access_token ?? null;
}

// Poziv API-ja panela s prijavom (isti /api/dashboard... kao na webu).
export async function dashFetch(path: string, init: RequestInit = {}) {
  const t = await token();
  return fetch(`${SITE}${path}`, { ...init, headers: { ...(init.headers || {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) } });
}

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const [business, setBusiness] = useState(normalizeBusiness(null));
  const [ownerName, setOwnerName] = useState('');
  const [status, setStatus] = useState<Status>('loading');

  const refresh = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setStatus('unauthenticated'); return; }
      const key = `dash:${session.user.id}`;
      const cached = await AsyncStorage.getItem(key).catch(() => null);
      if (cached) {
        try { const c = JSON.parse(cached); setBusiness(normalizeBusiness(c.business)); setOwnerName(c.ownerName || ''); setStatus('active'); } catch {}
      }
      const res = await fetch(`${SITE}/api/dashboard?scope=business`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      const result = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) await AsyncStorage.removeItem(key).catch(() => {});
      if (res.status === 401) setStatus('unauthenticated');
      else if (res.status === 403) setStatus(['pending', 'suspended', 'expired'].includes(result.code) ? result.code : 'no-business');
      else if (!res.ok) throw new Error(result.error || 'Podatke nije moguće učitati.');
      else {
        const name = typeof result.ownerName === 'string' ? result.ownerName.trim() : '';
        setBusiness(normalizeBusiness(result.business));
        setOwnerName(name);
        AsyncStorage.setItem(key, JSON.stringify({ business: result.business, ownerName: name })).catch(() => {});
        setStatus('active');
      }
    } catch {
      setStatus((s) => (s === 'active' ? s : 'error'));
    }
  }, []);
  useEffect(() => { void refresh(); void import('./prefs').then((m) => m.pullPrefs()); }, [refresh]);

  return <BusinessCtx.Provider value={{ business, ownerName, status, refresh }}>{children}</BusinessCtx.Provider>;
}
