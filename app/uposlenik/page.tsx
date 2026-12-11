'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { statusKind } from '../../utils/reservationFlow';

// "Moj raspored" za uposlenika: samo njegovi termini, zarada i usluge. Podaci dolaze s /api/uposlenik.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Reservation = { id: string; customer_name: string; customer_phone: string | null; service_name: string; reservation_date: string; status: string; price: string | null; duration_minutes: number | null };
type Data = {
  business: { name: string; slug: string | null } | null;
  employee: { name: string; title: string | null } | null;
  reservations: Reservation[];
  earnings: { thisMonth: number; lastMonth: number; completedThisMonth: number };
  services: { name: string; price: number | null; duration: string }[];
};

const KIND_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Na čekanju', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-200' },
  confirmed: { text: 'Potvrđeno', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' },
  rescheduling: { text: 'Dogovor termina', cls: 'border-violet-500/30 bg-violet-500/10 text-violet-200' },
  completed: { text: 'Završeno', cls: 'border-slate-500/30 bg-slate-500/10 text-slate-300' },
  cancelled: { text: 'Otkazano', cls: 'border-red-500/30 bg-red-500/10 text-red-300' },
  expired: { text: 'Isteklo', cls: 'border-slate-500/30 bg-slate-500/10 text-slate-400' },
};
const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const dayKey = (iso: string) => String(iso).slice(0, 10);
function dayLabel(key: string) {
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (key === iso(today)) return 'Danas';
  if (key === iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1))) return 'Sutra';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('bs-BA', { weekday: 'long', day: 'numeric', month: 'long' });
}

export default function EmployeeSchedulePage() {
  const [state, setState] = useState<'loading' | 'login' | 'not-employee' | 'error' | 'ok'>('loading');
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return setState('login');
      try {
        const response = await fetch('/api/uposlenik', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (response.status === 401) return setState('login');
        if (response.status === 403) return setState('not-employee');
        if (!response.ok) return setState('error');
        setData(result);
        setState('ok');
      } catch {
        setState('error');
      }
    })();
  }, []);

  const shell = (children: ReactNode) => (
    <main className="min-h-screen bg-[#030712] px-4 py-10 text-white">
      <div className="mx-auto max-w-2xl space-y-6">{children}</div>
    </main>
  );

  if (state === 'loading') return shell(<div className="h-40 animate-pulse rounded-3xl bg-white/5" />);
  if (state === 'login') return shell(
    <div className="space-y-4 rounded-3xl border border-white/10 bg-[#0b0f19] p-8 text-center">
      <h1 className="text-2xl font-extrabold">Moj raspored</h1>
      <p className="text-sm text-slate-400">Prijavite se e-mailom na koji vam je stigla pozivnica od firme.</p>
      <Link href="/prijava?next=/uposlenik" className="inline-block rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold hover:bg-blue-500">Prijava</Link>
    </div>,
  );
  if (state === 'not-employee') return shell(
    <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0b0f19] p-8 text-center">
      <h1 className="text-2xl font-extrabold">Moj raspored</h1>
      <p className="text-sm text-slate-400">Ovaj nalog nije povezan ni s jednom firmom kao uposlenik. Zamolite vlasnika da vam pošalje pozivnicu na ovaj e-mail.</p>
    </div>,
  );
  if (state === 'error' || !data) return shell(<p role="alert" className="rounded-xl border border-red-800 bg-red-950/50 p-4 text-sm text-red-200">Raspored nije moguće učitati. Pokušajte ponovo.</p>);

  const now = Date.now();
  const upcoming = data.reservations.filter((r) => new Date(r.reservation_date).getTime() >= now - 3600000 && !['cancelled', 'expired', 'completed'].includes(statusKind(r.status)));
  const days = Array.from(new Set(upcoming.map((r) => dayKey(r.reservation_date))));
  const recent = data.reservations.filter((r) => statusKind(r.status) === 'completed').slice(-10).reverse();

  return shell(
    <>
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-blue-400">{data.business?.name}</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Moj raspored</h1>
        <p className="text-sm text-slate-400">{data.employee?.name}{data.employee?.title ? ` · ${data.employee.title}` : ''}</p>
      </div>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white/[0.04] p-4">
          <p className="text-xs text-slate-400">Zarada ovaj mjesec</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-300">{km(data.earnings.thisMonth)}</p>
          <p className="text-[11px] text-slate-500">{data.earnings.completedThisMonth} završenih termina</p>
        </div>
        <div className="rounded-2xl bg-white/[0.04] p-4">
          <p className="text-xs text-slate-400">Prošli mjesec</p>
          <p className="mt-1 text-2xl font-extrabold">{km(data.earnings.lastMonth)}</p>
          <p className="text-[11px] text-slate-500">Zbir cijena završenih termina</p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Moji termini</h2>
        {days.length === 0 && <p className="rounded-2xl border border-white/10 bg-[#0b0f19] p-5 text-sm text-slate-400">Nemate zakazanih termina.</p>}
        {days.map((d) => (
          <div key={d} className="space-y-2">
            <p className="text-xs font-semibold capitalize text-slate-400">{dayLabel(d)}</p>
            {upcoming.filter((r) => dayKey(r.reservation_date) === d).map((r) => {
              const k = KIND_LABEL[statusKind(r.status)] || KIND_LABEL.pending;
              return (
                <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0f19] p-4">
                  <p className="w-14 shrink-0 text-base font-extrabold text-violet-300">{String(r.reservation_date).slice(11, 16)}</p>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{r.customer_name}</p>
                    <p className="truncate text-xs text-slate-400">{r.service_name}{r.price ? ` · ${r.price}` : ''}</p>
                    {r.customer_phone && <a href={`tel:${r.customer_phone}`} className="text-xs font-semibold text-blue-300">{r.customer_phone}</a>}
                  </div>
                  <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${k.cls}`}>{k.text}</span>
                </div>
              );
            })}
          </div>
        ))}
      </section>

      {recent.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Zadnji završeni</h2>
          {recent.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
              <span className="truncate">{new Date(r.reservation_date).toLocaleDateString('bs-BA')} · {r.customer_name}</span>
              <span className="shrink-0 font-semibold text-emerald-300">{r.price || ''}</span>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Moje usluge</h2>
        <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-[#0b0f19]">
          {data.services.map((s) => (
            <div key={s.name} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>{s.name}<span className="text-slate-500"> · {s.duration}</span></span>
              <span className="font-bold text-blue-300">{s.price == null ? 'Na upit' : km(s.price)}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Cijene i usluge određuje vlasnik firme. Termine potvrđuje i mijenja vlasnik.</p>
      </section>
    </>,
  );
}
