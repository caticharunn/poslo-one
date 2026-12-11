'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import Icon from '../_components/icons';
import { formatServicePrice } from '../../../utils/servicePrice';
import { useBusiness } from '../_lib/business-context';
import ServicePhotos, { type ServicePhoto } from '../_components/ServicePhotos';
import CoverManager from '../_components/CoverManager';
import { canEditCatalogData, setupEndsAt } from '../../../utils/plan';
const MONTHS_GEN = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const fmtDay = (t: number) => { const d = new Date(t); return `${d.getDate()}. ${MONTHS_GEN[d.getMonth()]}`; };

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Service = { id: string; name: string; description: string | null; duration: string | null; price: number | null; price_on_request?: boolean | null; group_name?: string | null; employee_name?: string | null };
type Draft = { id: string; name: string; description: string; duration: string; price: string; priceOnRequest: boolean; group: string };

const EMPTY: Draft = { id: '', name: '', description: '', duration: '', price: '', priceOnRequest: false, group: '' };
const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)] backdrop-blur';
const input =
  'mt-2 w-full rounded-[calc(var(--po-radius)*0.6)] border border-transparent bg-white/[0.05] px-3 py-2.5 text-base text-white outline-none transition sm:text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';

async function bearer() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  return `Bearer ${session.access_token}`;
}

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` };
}

export default function ServicesPage() {
  const { business } = useBusiness();
  const locked = !canEditCatalogData(business.plan, business.created_at);
  const setupUntil = business.plan === 'starter' && !locked ? setupEndsAt(business.created_at) : 0;
  const [services, setServices] = useState<Service[]>([]);
  const groups = Array.from(new Set(services.map((x) => (x.group_name || '').trim()).filter(Boolean)));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<Record<string, ServicePhoto[]>>({});
  const [photoMax, setPhotoMax] = useState(50);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/dashboard/services', { headers: await authHeaders(), cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Usluge nije moguće učitati.');
      setServices(Array.isArray(result.services) ? result.services : []);
      const photoRes = await fetch('/api/dashboard/service-photos', { headers: { Authorization: await bearer() }, cache: 'no-store' }).catch(() => null);
      const photoJson = photoRes?.ok ? await photoRes.json().catch(() => null) : null;
      if (photoJson?.photos) setPhotos(photoJson.photos);
      if (photoJson?.max) setPhotoMax(photoJson.max);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Usluge nije moguće učitati.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || saving) return;
    setError('');
    setMessage('');
    const price = Number(draft.price.replace(',', '.'));
    if (!draft.name.trim()) return setError('Unesite naziv usluge.');
    if (!draft.priceOnRequest && (!draft.price.trim() || !Number.isFinite(price) || price < 0)) return setError('Unesite ispravnu cijenu.');
    setSaving(true);
    try {
      const response = await fetch('/api/dashboard/services', {
        method: draft.id ? 'PATCH' : 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          ...(draft.id ? { id: draft.id } : {}),
          name: draft.name.trim(),
          description: draft.description.trim(),
          duration: draft.duration.trim() || null,
          group_name: draft.group.trim() || null,
          ...(draft.priceOnRequest ? { price_on_request: true } : { price, price_on_request: false }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uslugu nije moguće sačuvati.');
      setMessage('Usluga je sačuvana.');
      setDraft(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uslugu nije moguće sačuvati.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (service: Service) => {
    if (!window.confirm(`Obrisati uslugu "${service.name}"?`)) return;
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/dashboard/services', {
        method: 'DELETE',
        headers: await authHeaders(),
        body: JSON.stringify({ id: service.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Uslugu nije moguće obrisati.');
      setMessage('Usluga je obrisana.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Uslugu nije moguće obrisati.');
    }
  };

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-5 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Usluge i cijene</h2>
          <p className="mt-1 text-sm text-slate-400">
            Usluge se prikazuju na javnom profilu{business.slug ? ` /katalog/${business.slug}` : ''}. Svakoj usluzi možete dodati slike.
          </p>
        </div>
        {!draft && !locked && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setMessage('');
              setDraft(EMPTY);
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-[calc(var(--po-radius)*0.7)] bg-blue-500 px-4 text-sm font-semibold text-white transition hover:bg-blue-400"
          >
            <Icon name="plus" className="h-4 w-4" />
            Dodaj uslugu
          </button>
        )}
      </div>

      <CoverManager token={bearer} name={business.name} slug={business.slug} />

      {locked && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          Vaš paket je Starter: usluge i cijene su zaključane. Slike možete mijenjati. <a href="/dashboard/paket" className="font-semibold underline">Pređite na Pro</a> da usluge i cijene mijenjate sami.
        </p>
      )}
      {setupUntil > 0 && (
        <p className="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100">
          Starter paket: usluge i cijene možete uređivati do {fmtDay(setupUntil)}. Poslije se zaključaju, a mijenjati ih možete na Pro paketu.
        </p>
      )}

      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
      {message && <p role="status" className="rounded-lg border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-200">{message}</p>}

      {draft && (
        <form onSubmit={save} className={`${panel} grid gap-4 sm:grid-cols-2`}>
          <label className="block text-xs font-medium text-slate-300 sm:col-span-2">
            Naziv usluge
            <input className={input} maxLength={150} required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="block text-xs font-medium text-slate-300 sm:col-span-2">
            Grupa (neobavezno)
            <input className={input} maxLength={40} list="service-groups" placeholder="npr. Šišanje, Brada, Bojanje" value={draft.group} onChange={(e) => setDraft({ ...draft, group: e.target.value })} />
            <datalist id="service-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            <span className="mt-1 block font-normal text-slate-500">Kad usluge imaju bar dvije grupe, kupci ih vide razvrstane, bez dugog listanja.</span>
          </label>
          <label className="block text-xs font-medium text-slate-300 sm:col-span-2">
            Opis
            <textarea className={input} rows={4} maxLength={1000} placeholder={"Kratak opis usluge\n- Prva stavka\n- Druga stavka"} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            <span className="mt-1 block font-normal text-slate-500">Svaku stavku napišite u novom redu (npr. „- Usisavanje”). Kupci je vide kao listu s kvačicama.</span>
          </label>
          <div className="block text-xs font-medium text-slate-300">
            Cijena
            <div className="mt-2 flex gap-4 text-sm text-white">
              <label className="flex items-center gap-2">
                <input type="radio" name="price-mode" checked={!draft.priceOnRequest} onChange={() => setDraft({ ...draft, priceOnRequest: false })} />
                Fiksna cijena (KM)
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="price-mode" checked={draft.priceOnRequest} onChange={() => setDraft({ ...draft, priceOnRequest: true })} />
                Na upit
              </label>
            </div>
            {!draft.priceOnRequest && (
              <input className={input} inputMode="decimal" required aria-label="Cijena (KM)" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
            )}
          </div>
          <label className="block text-xs font-medium text-slate-300">
            Trajanje (npr. 2h ili 90 min)
            <input className={input} maxLength={40} value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="rounded-[calc(var(--po-radius)*0.7)] bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:opacity-50">
              {saving ? 'Čuvanje…' : 'Sačuvaj'}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-[calc(var(--po-radius)*0.7)] border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/5">
              Odustani
            </button>
          </div>
        </form>
      )}

      <section className={panel} aria-label="Lista usluga">
        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-white/5" />
        ) : services.length === 0 ? (
          <p className="text-sm text-slate-400">Još nema usluga. Dodajte prvu uslugu da bi se prikazala klijentima.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {services.map((service) => (
              <li key={service.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="break-words font-semibold text-white">{service.name}</p>
                  {service.group_name && <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{service.group_name}</p>}
                  {service.employee_name && <p className="mt-0.5 text-[11px] font-semibold text-violet-300">Usluga uposlenika: {service.employee_name} (vidi se samo kod njega)</p>}
                  {service.description && <p className="mt-1 break-words text-xs text-slate-400">{service.description}</p>}
                  <p className="mt-1 text-xs text-blue-300">
                    {formatServicePrice(service)}
                    {formatServicePrice(service) && service.duration ? ' · ' : ''}
                    {service.duration || ''}
                  </p>
                  <ServicePhotos
                    serviceId={service.id}
                    photos={photos[service.id] || []}
                    max={photoMax}
                    token={bearer}
                    onChange={(list) => setPhotos((prev) => ({ ...prev, [service.id]: list }))}
                  />
                </div>
                {!locked && <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setMessage('');
                      setDraft({
                        id: service.id,
                        name: service.name,
                        description: service.description || '',
                        duration: service.duration || '',
                        price: service.price != null ? String(service.price) : '',
                        priceOnRequest: !!service.price_on_request,
                        group: service.group_name || '',
                      });
                    }}
                    className="min-h-10 rounded-lg border border-white/10 px-3 text-xs font-semibold text-slate-200 hover:bg-white/5"
                  >
                    Uredi
                  </button>
                  <button type="button" onClick={() => remove(service)} className="min-h-10 rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-300 hover:bg-red-500/10">
                    Obriši
                  </button>
                </div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
