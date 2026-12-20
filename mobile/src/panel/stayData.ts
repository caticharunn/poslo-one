import { useCallback, useEffect, useState } from 'react';
import { SITE } from '../theme';
import { cachedJson, dashFetch } from './business';
import type { StayRes } from '../shared/stayStats';

// Boravci i nazivi smještajnih jedinica: prepisano iz app/dashboard/_lib/useStayData.ts.
export function useStayData(slug: string) {
  // Odmah iz keša (bez praznog ekrana pa iskakanja); svježe stiže u pozadini.
  const [rows, setRows] = useState<StayRes[] | null>(() => {
    const c = cachedJson('/api/dashboard');
    return Array.isArray(c?.reservations) ? c.reservations : null;
  });
  const [units, setUnits] = useState<string[]>(() => {
    const c = cachedJson('/api/dashboard/services');
    return Array.isArray(c?.services) ? [...new Set<string>(c.services.map((s: { name?: string }) => String(s.name || '').trim()).filter(Boolean))] : [];
  });
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const [dash, prof] = await Promise.all([
        dashFetch('/api/dashboard'),
        slug ? fetch(`${SITE}/api/business-profile?slug=${encodeURIComponent(slug)}`).catch(() => null) : Promise.resolve(null),
      ]);
      const json = await dash.json().catch(() => ({}));
      if (dash.status === 401) throw new Error('Prijavite se ponovo.');
      if (!dash.ok) throw new Error(json.error || 'Podatke nije moguće učitati.');
      setRows(Array.isArray(json.reservations) ? json.reservations : []);
      const p = prof && prof.ok ? await prof.json().catch(() => null) : null;
      const names = Array.isArray(p?.services) ? p.services.map((s: { name?: string }) => String(s.name || '').trim()).filter(Boolean) : [];
      setUnits([...new Set<string>(names)]);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Greška');
      setRows((r) => r || []);
    }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);
  return { rows, units, error, reload: load };
}

export async function saveClosedDates(name: string, closed: string[]) {
  const res = await dashFetch('/api/dashboard', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, closed_dates: closed, require_pro_fields: true }) });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Prijavite se ponovo.');
  if (!res.ok) throw new Error(json.error || 'Promjena nije sačuvana.');
}
