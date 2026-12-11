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

type Employee = { id: string; name: string; title: string | null; active: boolean; sort: number };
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
        Za sada se termini i dalje ne preklapaju: u jednom terminu radi jedna osoba. Uskoro i istovremeni termini po uposleniku te prijava uposlenika sa svojim rasporedom.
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
                  <button type="button" disabled={saving} onClick={() => call('PATCH', { id: e.id, active: !e.active }, e.active ? 'Uposlenik je skriven.' : 'Uposlenik je ponovo vidljiv.')} className="min-h-9 rounded-lg border border-white/10 px-3 text-xs font-semibold text-slate-200">{e.active ? 'Sakrij' : 'Prikaži'}</button>
                  <button type="button" disabled={saving} onClick={() => remove(e)} className="min-h-9 rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-300">Obriši</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {business.slug ? <p className="text-xs text-slate-500">Klijenti biraju uposlenika na stranici /katalog/{business.slug}.</p> : null}
    </div>
  );
}
