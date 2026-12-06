'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { StayRes } from '../../../utils/stayStats';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

// Boravci (rezervacije) i nazivi smještajnih jedinica (usluge) za panel smještaja.
export function useStayData(slug: string) {
  const [rows, setRows] = useState<StayRes[] | null>(null);
  const [units, setUnits] = useState<string[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Prijavite se ponovo.');
      const [dash, prof] = await Promise.all([
        fetch('/api/dashboard', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' }),
        slug ? fetch(`/api/business-profile?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' }).catch(() => null) : Promise.resolve(null),
      ]);
      const json = await dash.json().catch(() => ({}));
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
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  const res = await fetch('/api/dashboard', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ name, closed_dates: closed, require_pro_fields: true }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Promjena nije sačuvana.');
}
