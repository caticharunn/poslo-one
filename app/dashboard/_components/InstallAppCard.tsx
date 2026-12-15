'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { APP_STORE_URL, PLAY_URL } from '../../../components/home/StoreButtons';

// Panel vlasnika na webu: kartica "Instalirajte aplikaciju" dok vlasnik ne instalira aplikaciju
// (ne vidi se kad aplikacija već šalje obavijesti). Može se sakriti na 14 dana.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);
const HIDE_KEY = 'poslo-app-card-hidden-until';

export default function InstallAppCard() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const until = Number(localStorage.getItem(HIDE_KEY) || 0);
        if (until > Date.now()) return;
      } catch { /* bez localStorage karticu ipak pokažemo */ }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/dashboard/app-status', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (alive && res.ok && !json.installed) setShow(true);
    })();
    return () => { alive = false; };
  }, []);

  if (!show) return null;
  const hide = () => {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + 14 * 86400000)); } catch { /* ignoriši */ }
    setShow(false);
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-white">Instalirajte aplikaciju POSLO ONE</p>
        <p className="mt-0.5 text-sm text-slate-300">Obavijest na telefon za svaki novi termin, brzi unos, Moj dan i uposlenici. Web panel ostaje za pregled.</p>
      </div>
      <div className="flex items-center gap-2">
        <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0b1020] hover:bg-blue-50">iPhone: App Store</a>
        <a href={PLAY_URL} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0b1020] hover:bg-blue-50">Android: Google Play</a>
        <button type="button" onClick={hide} aria-label="Sakrij" className="rounded-lg px-2 py-2 text-slate-400 hover:bg-white/5 hover:text-white">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>
    </div>
  );
}
