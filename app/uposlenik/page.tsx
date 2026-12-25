'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import { statusKind } from '../../utils/reservationFlow';
import QuickEntry, { type QuickService } from '../../components/QuickEntry';

// "Moj raspored" za uposlenika: samo njegovi termini, zarada i usluge. Podaci dolaze s /api/uposlenik.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Reservation = { id: string; customer_name: string; customer_phone: string | null; service_name: string; reservation_date: string; status: string; price: string | null; duration_minutes: number | null };
type Data = {
  business: { name: string; slug: string | null } | null;
  employee: { name: string; title: string | null } | null;
  can_edit?: boolean;
  own_percent?: number | null;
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
  const [token, setToken] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return setState('login');
      setToken(session.access_token);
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
  }, [reload]);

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
          <p className="text-xs text-slate-400">Promet ovaj mjesec</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-300">{km(data.earnings.thisMonth)}</p>
          <p className="text-[11px] text-slate-500">{data.earnings.completedThisMonth} završenih termina</p>
          {data.own_percent != null && <p className="mt-1 text-xs font-semibold text-emerald-200">Moj dio ({data.own_percent}%): {km(Math.round(data.earnings.thisMonth * data.own_percent) / 100)}</p>}
        </div>
        <div className="rounded-2xl bg-white/[0.04] p-4">
          <p className="text-xs text-slate-400">Promet prošli mjesec</p>
          <p className="mt-1 text-2xl font-extrabold">{km(data.earnings.lastMonth)}</p>
          <p className="text-[11px] text-slate-500">Ukupno naplaćeno (završeni termini)</p>
          {data.own_percent != null && <p className="mt-1 text-xs font-semibold text-slate-300">Moj dio: {km(Math.round(data.earnings.lastMonth * data.own_percent) / 100)}</p>}
        </div>
      </section>
      <PercentField token={token} value={data.own_percent ?? null} onSaved={() => setReload((n) => n + 1)} />
      {token ? <EmployeeQuickEntry token={token} onDone={() => setReload((n) => n + 1)} /> : null}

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
        <p className="text-[11px] text-slate-500">{data.can_edit ? 'Vlasnik vam je dozvolio da sami uređujete usluge i cijene (dobija obavijest o izmjenama). Svoje termine pomjerate i otkazujete u aplikaciji.' : 'Cijene i usluge određuje vlasnik firme. Svoje termine pomjerate i otkazujete u aplikaciji.'}</p>
      </section>
      {data.can_edit && token ? <MyServicesEditor token={token} onSaved={() => setReload((n) => n + 1)} /> : null}
    </>,
  );
}

// Uposlenik s dozvolom: usluge firme koje radi (svoja cijena/trajanje) i vlastite usluge (vide se samo kod njega).
type FirmService = { id: string; name: string; price: number | null; price_on_request?: boolean | null; duration: string | null };
type OwnService = FirmService & { description?: string | null };
type Row = { on: boolean; price: string; duration: string };
const allRows = (list: { id: string }[], r: Record<string, { on: boolean; price: string; duration: string }>) => list.every((x) => r[x.id]?.on && !r[x.id].price.trim() && !r[x.id].duration.trim());

const inputCls = 'rounded-md border border-transparent bg-white/[0.05] px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-40';

function MyServicesEditor({ token, onSaved }: { token: string; onSaved: () => void }) {
  const [firm, setFirm] = useState<FirmService[]>([]);
  const [own, setOwn] = useState<OwnService[]>([]);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [draft, setDraft] = useState({ name: '', price: '', duration: '' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    const response = await fetch('/api/uposlenik/usluge', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return setNote({ ok: false, text: result.error || 'Usluge nije moguće učitati.' });
    const offers: { service_id: string; price: number | null; duration: string | null }[] = result.offers || [];
    setFirm(result.services || []);
    setOwn(result.own || []);
    const next: Record<string, Row> = {};
    for (const s of (result.services || []) as FirmService[]) {
      const o = offers.find((x) => x.service_id === s.id);
      next[s.id] = { on: offers.length === 0 || !!o, price: o?.price != null ? String(o.price) : '', duration: o?.duration || '' };
    }
    setRows(next);
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (method: string, body: unknown, done: string) => {
    setBusy(true); setNote(null);
    try {
      const response = await fetch('/api/uposlenik/usluge', { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setNote({ ok: true, text: done });
      await load();
      onSaved();
      return true;
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-blue-500/25 bg-blue-500/5 p-4">
      <h2 className="text-lg font-bold">Uredi moje usluge</h2>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg border p-3 text-sm ${note.ok ? 'border-emerald-800 bg-emerald-950/40 text-emerald-200' : 'border-red-800 bg-red-950/50 text-red-200'}`}>{note.text}</p>}
      {true && (
        <div className="space-y-2">
          <p className="text-[11px] text-slate-500">Označite šta radite i upišite svoju cijenu i trajanje. Prazno polje znači osnovna cijena i trajanje firme.</p>
          {firm.map((s) => {
            const row = rows[s.id] || { on: false, price: '', duration: '' };
            const set = (patch: Partial<Row>) => setRows((r) => ({ ...r, [s.id]: { ...row, ...patch } }));
            return (
              <div key={s.id} className="grid grid-cols-[1fr_80px_80px] items-center gap-2">
                <label className="flex min-w-0 items-center gap-2 text-sm"><input type="checkbox" checked={row.on} onChange={(e) => set({ on: e.target.checked })} className="h-4 w-4 shrink-0 accent-blue-500" /><span className="truncate">{s.name}</span></label>
                <input aria-label={`Cijena za ${s.name}`} disabled={!row.on || !!s.price_on_request} inputMode="decimal" value={row.price} onChange={(e) => set({ price: e.target.value })} placeholder={s.price_on_request ? 'na upit' : `${s.price ?? ''} KM`} className={inputCls} />
                <input aria-label={`Trajanje za ${s.name}`} disabled={!row.on} value={row.duration} onChange={(e) => set({ duration: e.target.value })} placeholder={s.duration || '30 min'} className={inputCls} />
              </div>
            );
          })}
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => send('PUT', allRows(firm, rows) ? { all: true } : { items: firm.filter((s) => rows[s.id]?.on).map((s) => ({ service_id: s.id, price: rows[s.id].price.trim() || null, duration: rows[s.id].duration.trim() || null })) }, 'Vaše usluge su sačuvane. Vlasnik je obaviješten.')}
        className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? 'Spremanje...' : 'Sačuvaj usluge'}</button>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <h3 className="font-bold">Moje posebne usluge</h3>
        <p className="text-[11px] text-slate-500">Usluge koje firma nema, a vi ih radite. Klijenti ih vide samo kad izaberu vas.</p>
        {own.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-sm">
            <span className="min-w-0 truncate">{s.name}<span className="text-slate-500"> · {s.duration || '30 min'} · {s.price_on_request ? 'na upit' : `${s.price} KM`}</span></span>
            <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Obrisati uslugu ${s.name}?`)) void send('DELETE', { id: s.id }, 'Usluga je obrisana.'); }} className="shrink-0 text-xs font-semibold text-red-300">Obriši</button>
          </div>
        ))}
        <form className="grid grid-cols-[1fr_80px_80px] gap-2" onSubmit={async (e) => { e.preventDefault(); if (await send('POST', draft, 'Usluga je dodana. Vlasnik je obaviješten.')) setDraft({ name: '', price: '', duration: '' }); }}>
          <input required maxLength={150} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Naziv, npr. Poliranje farova" aria-label="Naziv nove usluge" className={inputCls} />
          <input inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} placeholder="KM" aria-label="Cijena nove usluge" className={inputCls} />
          <input value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} placeholder="30 min" aria-label="Trajanje nove usluge" className={inputCls} />
          <button type="submit" disabled={busy} className="col-span-3 rounded-lg border border-blue-500/40 py-2 text-sm font-semibold text-blue-200 disabled:opacity-60">Dodaj uslugu</button>
        </form>
      </div>
    </section>
  );
}

// "Moj procenat": uposlenik ga upisuje sam, samo za svoj pregled (dogovor s vlasnikom je van aplikacije).
function PercentField({ token, value, onSaved }: { token: string; value: number | null; onSaved: () => void }) {
  const [v, setV] = useState(value == null ? '' : String(value));
  const [msg, setMsg] = useState('');
  const save = async () => {
    setMsg('');
    const response = await fetch('/api/uposlenik', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ own_percent: v.trim() === '' ? null : v }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return setMsg(result.error || 'Nije sačuvano.');
    setMsg('Sačuvano.');
    onSaved();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
      <span>Moj procenat:</span>
      <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))} placeholder="npr. 60" aria-label="Moj procenat" className="w-20 rounded-md border border-transparent bg-white/[0.05] px-2 py-1.5 text-white outline-none focus:border-blue-500" />
      <span>%</span>
      <button type="button" onClick={save} className="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold">Sačuvaj</button>
      {msg && <span className="text-xs text-slate-400">{msg}</span>}
      <span className="basis-full text-[11px] text-slate-500">Samo za vaš pregled: koliko od prometa pripada vama. Vlasnik ovo ne vidi niti se po tome išta naplaćuje.</span>
    </div>
  );
}

// Brzi unos uposlenika: usluge koje radi (usluge firme po dogovoru + vlastite).
function EmployeeQuickEntry({ token, onDone }: { token: string; onDone: () => void }) {
  const [services, setServices] = useState<QuickService[]>([]);
  useEffect(() => {
    (async () => {
      const response = await fetch('/api/uposlenik/usluge', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) return;
      const offers: { service_id: string }[] = result.offers || [];
      const firm: QuickService[] = (result.services || []).filter((s: QuickService) => !offers.length || offers.some((o) => o.service_id === s.id));
      setServices([...firm, ...(result.own || [])]);
    })();
  }, [token]);
  return <QuickEntry endpoint="/api/uposlenik/unos" headers={async () => ({ Authorization: `Bearer ${token}` })} services={services} stay={false} onDone={onDone} />;
}
