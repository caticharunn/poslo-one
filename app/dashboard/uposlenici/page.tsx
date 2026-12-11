'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import Icon from '../_components/icons';
import { useBusiness } from '../_lib/business-context';
import { employeeColor, employeeInitials } from '../../../utils/employees';

// Uposlenici (faza 1): vlasnik dodaje osobe koje rade u firmi. Klijent ih vidi kao "Kod koga?" pri rezervaciji.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Offer = { service_id: string; price: number | null; duration: string | null };
type Employee = { id: string; name: string; title: string | null; active: boolean; sort: number; services?: Offer[]; email?: string | null; has_login?: boolean; can_edit_services?: boolean };
type Service = { id: string; name: string; price: number | null; duration: string | null; price_on_request?: boolean | null; employee_id?: string | null };
type OfferRow = { on: boolean; price: string; duration: string };
type Draft = { id: string; name: string; title: string };
const EMPTY: Draft = { id: '', name: '', title: '' };
const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)] backdrop-blur';
const input =
  'mt-2 w-full rounded-[calc(var(--po-radius)*0.6)] border border-transparent bg-white/[0.05] px-3 py-2.5 text-base text-white outline-none transition sm:text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` };
}

export default function EmployeesPage() {
  const { business } = useBusiness();
  const [list, setList] = useState<Employee[]>([]);
  const [max, setMax] = useState(20);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [services, setServices] = useState<Service[]>([]);
  const [offerFor, setOfferFor] = useState<string>('');
  const [allServices, setAllServices] = useState(true);
  const [rows, setRows] = useState<Record<string, OfferRow>>({});
  const [inviteFor, setInviteFor] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/dashboard/employees', { headers: await authHeaders(), cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uposlenike nije moguće učitati.');
      setList(Array.isArray(result.employees) ? result.employees : []);
      if (result.max) setMax(result.max);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uposlenike nije moguće učitati.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    (async () => {
      try {
        const response = await fetch('/api/dashboard/services', { headers: await authHeaders(), cache: 'no-store' });
        const result = await response.json();
        if (response.ok && Array.isArray(result.services)) setServices(result.services.filter((s: Service) => !s.employee_id));
      } catch { /* usluge se samo prikazuju u uređivanju ponude */ }
    })();
  }, []);

  // Usluge i cijene jednog uposlenika: "Radi sve usluge" ili označene usluge s njegovom cijenom/trajanjem.
  const openOffers = (e: Employee) => {
    const list = e.services || [];
    setAllServices(list.length === 0);
    const next: Record<string, OfferRow> = {};
    for (const svc of services) {
      const o = list.find((x) => x.service_id === svc.id);
      next[svc.id] = { on: list.length === 0 || !!o, price: o?.price != null ? String(o.price) : '', duration: o?.duration || '' };
    }
    setRows(next);
    setError(''); setMessage('');
    setOfferFor(e.id);
  };
  // Pristup uposlenika: pozivnica na e-mail (ili povezivanje postojećeg naloga) i ukidanje pristupa.
  const access = async (method: 'POST' | 'DELETE', body: Record<string, unknown>) => {
    setError(''); setMessage(''); setSaving(true);
    try {
      const response = await fetch('/api/dashboard/employees/invite', { method, headers: await authHeaders(), body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setMessage(method === 'DELETE' ? 'Pristup je ukinut.' : result.invited ? 'Pozivnica je poslana na e-mail. Uposlenik postavi lozinku i odmah vidi svoj raspored.' : 'Nalog je povezan. Uposlenik se prijavi kao i inače i vidi svoj raspored.');
      setInviteFor('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.');
    } finally {
      setSaving(false);
    }
  };

  const saveOffers = async () => {
    const items = services.filter((svc) => rows[svc.id]?.on).map((svc) => ({ service_id: svc.id, price: rows[svc.id].price.trim() || null, duration: rows[svc.id].duration.trim() || null }));
    const ok = await call('PUT', allServices ? { employee_id: offerFor, all: true } : { employee_id: offerFor, items }, 'Usluge i cijene su sačuvane.');
    if (ok) setOfferFor('');
  };

  const call = async (method: string, body: Record<string, unknown>, done: string) => {
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/employees', { method, headers: await authHeaders(), body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setMessage(done);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || saving) return;
    if (!draft.name.trim()) return setError('Unesite ime uposlenika.');
    const ok = await call(draft.id ? 'PATCH' : 'POST', { ...(draft.id ? { id: draft.id } : {}), name: draft.name, title: draft.title }, 'Uposlenik je sačuvan.');
    if (ok) setDraft(null);
  };
  const remove = async (e: Employee) => {
    if (!window.confirm(`Obrisati uposlenika ${e.name}? Njegovi stari termini ostaju, samo bez imena uposlenika.`)) return;
    await call('DELETE', { id: e.id }, 'Uposlenik je obrisan.');
  };
  // Redoslijed: nova lista se numeriše 0, 1, 2... i šalju se samo izmijenjeni.
  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    setList(next);
    for (let i = 0; i < next.length; i++) {
      if (next[i].sort !== i && !(await call('PATCH', { id: next[i].id, sort: i }, 'Redoslijed je sačuvan.'))) break;
    }
  };

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-5 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Uposlenici</h2>
          <p className="mt-1 text-sm text-slate-400">
            Dodajte osobe koje rade u firmi. Kod rezervacije klijent bira &quot;Kod koga?&quot; ili &quot;Bilo ko&quot;, a vi u terminu vidite kod koga je.
          </p>
        </div>
        {!draft && list.length < max && (
          <button type="button" onClick={() => { setError(''); setMessage(''); setDraft(EMPTY); }}
            className="inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--po-radius)*0.7)] bg-blue-500 px-4 text-sm font-semibold text-white transition hover:bg-blue-400">
            <Icon name="plus" className="h-4 w-4" />
            Dodaj uposlenika
          </button>
        )}
      </div>

      <p className="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100">
        Uposlenik s pristupom se prijavljuje u aplikaciju ili na poslo.one/uposlenik i vidi samo svoje termine, zaradu i usluge. Termini se za sada ne preklapaju: u jednom terminu radi jedna osoba.
      </p>

      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
      {message && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">{message}</p>}

      {draft && (
        <form onSubmit={save} className={`${panel} grid gap-4 sm:grid-cols-2`}>
          <label className="block text-xs font-medium text-slate-300">
            Ime i prezime
            <input className={input} maxLength={60} required autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="npr. Amar Hodžić" />
          </label>
          <label className="block text-xs font-medium text-slate-300">
            Zvanje (neobavezno)
            <input className={input} maxLength={60} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="npr. Frizer, Fizioterapeut" />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="min-h-10 rounded-[calc(var(--po-radius)*0.7)] bg-blue-500 px-4 text-sm font-semibold text-white hover:bg-blue-400 disabled:opacity-60">
              {saving ? 'Spremanje...' : 'Sačuvaj'}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="min-h-10 rounded-[calc(var(--po-radius)*0.7)] border border-white/10 px-4 text-sm font-semibold text-slate-200 hover:bg-white/5">
              Odustani
            </button>
          </div>
        </form>
      )}

      <section className={panel}>
        {loading ? <div className="h-24 animate-pulse rounded-xl bg-white/5" /> : list.length === 0 ? (
          <p className="text-sm text-slate-400">Još nema uposlenika. Ako radite sami, ne morate ništa dodavati: rezervacije rade kao i do sada.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {list.map((e, i) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: employeeColor(e.id), opacity: e.active ? 1 : 0.4 }}>
                  {employeeInitials(e.name)}
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="break-words font-semibold text-white">{e.name}{!e.active && <span className="ml-2 text-xs font-medium text-amber-300">skriven</span>}</p>
                  {e.title && <p className="text-xs text-slate-400">{e.title}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-label="Pomjeri gore" disabled={i === 0 || saving} onClick={() => move(i, -1)} className="min-h-9 rounded-lg border border-white/10 px-2.5 text-xs text-slate-300 disabled:opacity-30">↑</button>
                  <button type="button" aria-label="Pomjeri dole" disabled={i === list.length - 1 || saving} onClick={() => move(i, 1)} className="min-h-9 rounded-lg border border-white/10 px-2.5 text-xs text-slate-300 disabled:opacity-30">↓</button>
                  <button type="button" onClick={() => { setError(''); setMessage(''); setDraft({ id: e.id, name: e.name, title: e.title || '' }); }} className="min-h-9 rounded-lg border border-white/10 px-3 text-xs font-semibold text-slate-200">Uredi</button>
                  <button type="button" onClick={() => (offerFor === e.id ? setOfferFor('') : openOffers(e))} className="min-h-9 rounded-lg border border-blue-500/40 px-3 text-xs font-semibold text-blue-200">Usluge i cijene</button>
                  <button type="button" disabled={saving} onClick={() => call('PATCH', { id: e.id, active: !e.active }, e.active ? 'Uposlenik je skriven.' : 'Uposlenik je ponovo vidljiv.')} className="min-h-9 rounded-lg border border-white/10 px-3 text-xs font-semibold text-slate-200">{e.active ? 'Sakrij' : 'Prikaži'}</button>
                  <button type="button" disabled={saving} onClick={() => remove(e)} className="min-h-9 rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-300">Obriši</button>
                </div>
                <div className="basis-full flex flex-wrap items-center gap-2 text-[11px]">
                  {e.has_login ? (
                    <>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-200">Ima pristup: {e.email}</span>
                      <button type="button" disabled={saving} onClick={() => { if (window.confirm(`Ukinuti pristup za ${e.name}? Više neće vidjeti svoj raspored.`)) void access('DELETE', { id: e.id }); }} className="font-semibold text-red-300 hover:underline">Ukini pristup</button>
                    </>
                  ) : inviteFor === e.id ? (
                    <form className="flex flex-wrap items-center gap-2" onSubmit={(ev) => { ev.preventDefault(); void access('POST', { id: e.id, email: inviteEmail }); }}>
                      <input type="email" required autoFocus value={inviteEmail} onChange={(ev) => setInviteEmail(ev.target.value)} placeholder="e-mail uposlenika" aria-label={`E-mail za ${e.name}`} className="min-w-48 rounded-md border border-transparent bg-white/[0.05] px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500" />
                      <button type="submit" disabled={saving} className="rounded-md bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">Pošalji pozivnicu</button>
                      <button type="button" onClick={() => setInviteFor('')} className="text-xs text-slate-400">Odustani</button>
                    </form>
                  ) : (
                    <button type="button" onClick={() => { setInviteFor(e.id); setInviteEmail(e.email || ''); }} className="rounded-full border border-blue-500/40 px-2.5 py-1 font-semibold text-blue-200">Daj pristup (pozivnica na e-mail)</button>
                  )}
                </div>
                <label className="basis-full flex items-center gap-2 text-[12px] text-slate-300">
                  <input type="checkbox" checked={!!e.can_edit_services} disabled={saving} onChange={(ev) => call('PATCH', { id: e.id, can_edit_services: ev.target.checked }, ev.target.checked ? `${e.name} sada sam uređuje svoje usluge i cijene. Dobićete obavijest o svakoj izmjeni.` : `${e.name} više ne može sam uređivati usluge.`)} className="h-4 w-4 accent-blue-500" />
                  Smije sam uređivati svoje usluge i cijene (i dodavati svoje usluge)
                </label>
                <p className="basis-full text-[11px] text-slate-500">{(e.services || []).length ? `Radi ${(e.services || []).length} od ${services.length || (e.services || []).length} usluga` : 'Radi sve usluge po osnovnoj cijeni'}</p>
                {offerFor === e.id && (
                  <div className="basis-full space-y-3 rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
                    <label className="flex items-center gap-2 text-sm text-slate-200">
                      <input type="checkbox" checked={allServices} onChange={(ev) => setAllServices(ev.target.checked)} className="h-4 w-4 accent-blue-500" />
                      Radi sve usluge po osnovnoj cijeni
                    </label>
                    {!allServices && (
                      <div className="space-y-2">
                        <p className="text-[11px] text-slate-500">Označite šta radi. Cijenu i trajanje upišite samo ako su drugačiji od osnovnih.</p>
                        {services.map((svc) => {
                          const row = rows[svc.id] || { on: false, price: '', duration: '' };
                          const set = (patch: Partial<OfferRow>) => setRows((r) => ({ ...r, [svc.id]: { ...row, ...patch } }));
                          return (
                            <div key={svc.id} className="grid grid-cols-[1fr_88px_88px] items-center gap-2">
                              <label className="flex min-w-0 items-center gap-2 text-sm text-slate-200">
                                <input type="checkbox" checked={row.on} onChange={(ev) => set({ on: ev.target.checked })} className="h-4 w-4 shrink-0 accent-blue-500" />
                                <span className="truncate">{svc.name}</span>
                              </label>
                              <input aria-label={`Cijena za ${svc.name}`} disabled={!row.on || !!svc.price_on_request} inputMode="decimal" value={row.price} onChange={(ev) => set({ price: ev.target.value })}
                                placeholder={svc.price_on_request ? 'na upit' : `${svc.price ?? ''} KM`} className="rounded-md border border-transparent bg-white/[0.05] px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-40" />
                              <input aria-label={`Trajanje za ${svc.name}`} disabled={!row.on} value={row.duration} onChange={(ev) => set({ duration: ev.target.value })}
                                placeholder={svc.duration || '30 min'} className="rounded-md border border-transparent bg-white/[0.05] px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-40" />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button type="button" disabled={saving} onClick={saveOffers} className="min-h-9 rounded-lg bg-blue-500 px-4 text-xs font-semibold text-white disabled:opacity-60">{saving ? 'Spremanje...' : 'Sačuvaj'}</button>
                      <button type="button" onClick={() => setOfferFor('')} className="min-h-9 rounded-lg border border-white/10 px-4 text-xs font-semibold text-slate-200">Odustani</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {business.slug ? <p className="text-xs text-slate-500">Klijenti biraju uposlenika na stranici /katalog/{business.slug}.</p> : null}
    </div>
  );
}
