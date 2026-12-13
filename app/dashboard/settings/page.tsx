'use client';

import { useState, useEffect, useCallback, type FormEvent, type ReactNode } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useBusiness } from '../_lib/business-context';
import Icon from '../_components/icons';
import TimeInput24 from '../_components/TimeInput24';
import PartnerLogo from '../../../components/PartnerLogo';
import { CATALOG_CATEGORIES, categoryOf } from '../../../utils/catalog';
import { canEditCatalogData, setupEndsAt } from '../../../utils/plan';
import { normalizeSchedule, type Schedule } from '../../../utils/schedule';
import { Breaks, PartDayBlocks, SlotStepPicker, WorkWeek } from './ScheduleEditor';
import UnsavedBar from '../_components/UnsavedBar';
import { panelModeOf } from '../../../utils/panelMode';
import { CHECK_OUT_TIME, checkInTime } from '../../../utils/stay';
const MONTHS_GEN = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const fmtDay = (t: number) => { const d = new Date(t); return `${d.getDate()}. ${MONTHS_GEN[d.getMonth()]}`; };

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key'
);

const panel =
  'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)] backdrop-blur';
const inputClass =
  'w-full min-h-11 rounded-[calc(var(--po-radius)*0.6)] border border-transparent bg-white/[0.05] px-3.5 py-2.5 text-base text-white outline-none transition sm:text-sm hover:bg-white/[0.07] focus:border-blue-500/60 focus:bg-white/[0.06] focus:ring-2 focus:ring-blue-500/15';

// Polje s jasnim nazivom iznad (naziv se vidi više od upisane vrijednosti, ali ne bode oči).
function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1.5 block text-[13px] font-semibold text-slate-200">{label}</span>
      {children}
    </label>
  );
}

function SectionTitle({ icon, title, text }: { icon: 'palette' | 'building' | 'star' | 'calendar'; title: string; text: ReactNode }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <div>
        <h3 className="text-base font-semibold text-white">{title}</h3>
        <p className="mt-0.5 text-xs text-slate-400">{text}</p>
      </div>
    </div>
  );
}

// Bilo koja slika se u pregledniku smanji (najviše 1200 px) i pretvori u WEBP/PNG,
// pa veličina originala nije bitna. Prozirnost se zadržava.
async function prepareLogo(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    const w = img.naturalWidth || 1200;
    const h = img.naturalHeight || 1200;
    const scale = Math.min(1, 1200 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92));
    if (blob) return blob;
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (png) return png;
    throw new Error('encode');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Raspon datuma (uključivo) kao lista 'YYYY-MM-DD'.
function dateRange(from: string, to: string) {
  const out: string[] = [];
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${(to || from)}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return out;
  for (const d = new Date(start); d <= end && out.length < 120; d.setDate(d.getDate() + 1)) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }
  return out;
}
const prettyDate = (key: string) => {
  const [y, m, d] = key.split('-');
  return `${d}.${m}.${y}.`;
};

// Otisak forme: poredi se s posljednjim sačuvanim stanjem da znamo ima li nesačuvanih promjena.
const snapshotOf = (business: object, schedule: Schedule, ownerName: string) => JSON.stringify([business, normalizeSchedule(schedule), ownerName]);

export default function SettingsPage() {
  const { business: ctxBusiness, ownerName: ctxOwnerName, refresh } = useBusiness();
  const [business, setBusiness] = useState({ id: '', name: '', city: '', category: '', phone: '', owner_email: '', address: '', work_start: '', work_end: '', work_days: [] as string[], google_review_url: '', rebook_weeks: null as number | null, closed_dates: [] as string[] });
  const [schedule, setScheduleState] = useState<Schedule>({});
  const setSchedule = (fn: (s: Schedule) => Schedule) => setScheduleState((s) => fn(s));
  const [newClosed, setNewClosed] = useState('');
  const [closedTo, setClosedTo] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMessage, setLogoMessage] = useState('');
  const locked = !canEditCatalogData(ctxBusiness.plan, ctxBusiness.created_at);
  // Građevina i solari rade na upite, vile i apartmani na noćenja: drugačiji dio za vrijeme.
  const mode = panelModeOf(categoryOf(ctxBusiness.category), ctxBusiness.jobs_enabled);
  const setupUntil = ctxBusiness.plan === 'starter' && !locked ? setupEndsAt(ctxBusiness.created_at) : 0;

  const changeLogo = async (file: File | null) => {
    setLogoMessage('');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setLogoMessage('Prijavite se ponovo.');
      return;
    }
    setLogoBusy(true);
    try {
      let response: Response;
      if (file) {
        let upload: Blob;
        try {
          upload = await prepareLogo(file);
        } catch {
          setLogoMessage('Ovu sliku nije moguće otvoriti. Pokušajte s drugom slikom (npr. PNG ili JPG).');
          return;
        }
        const form = new FormData();
        form.append('logo', upload, 'logo');
        response = await fetch('/api/dashboard/logo', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` }, body: form });
      } else {
        response = await fetch('/api/dashboard/logo', { method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` } });
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) setLogoMessage(result.error || 'Logo nije sačuvan.');
      else {
        setLogoMessage(file ? 'Logo je sačuvan.' : 'Logo je uklonjen.');
        await refresh();
      }
    } finally {
      setLogoBusy(false);
    }
  };
  const [ownerName, setOwnerName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Podaci dolaze iz zajedničkog konteksta layouta (bez ponovnog dohvaćanja).
  const [baseline, setBaseline] = useState('');
  const loadFromContext = useCallback(() => {
    const next = {
      id: ctxBusiness.id,
      name: ctxBusiness.name,
      city: ctxBusiness.city,
      category: ctxBusiness.category,
      phone: ctxBusiness.phone,
      owner_email: ctxBusiness.owner_email,
      address: ctxBusiness.address,
      work_start: ctxBusiness.work_start,
      work_end: ctxBusiness.work_end,
      work_days: ctxBusiness.work_days,
      google_review_url: ctxBusiness.google_review_url,
      rebook_weeks: ctxBusiness.rebook_weeks,
      closed_dates: ctxBusiness.closed_dates,
    };
    const nextSchedule = ctxBusiness.schedule || {};
    setBusiness(next);
    setScheduleState(nextSchedule);
    setOwnerName(ctxOwnerName);
    setBaseline(snapshotOf(next, nextSchedule, ctxOwnerName));
    setLoading(false);
  }, [ctxBusiness, ctxOwnerName]);
  useEffect(() => { loadFromContext(); }, [loadFromContext]);
  // Ima li promjena koje nisu sačuvane (traka na dnu ekrana).
  const dirty = !loading && !!baseline && snapshotOf(business, schedule, ownerName) !== baseline;

  const saveBusiness = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveMessage('');
    setErrorMessage('');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setErrorMessage('Prijavite se ponovo da biste sačuvali izmjene.');
      setSaving(false);
      return;
    }
    const response = await fetch('/api/dashboard', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({
        name: business.name.trim(),
        owner_name: ownerName.trim() || undefined,
        city: business.city.trim() || null,
        category: categoryOf(business.category),
        phone: business.phone.trim() || null,
        owner_email: business.owner_email.trim() || null,
        address: business.address.trim() || null,
        work_start: business.work_start || null,
        work_end: business.work_end || null,
        work_days: business.work_days,
        google_review_url: business.google_review_url.trim() || null,
        rebook_weeks: business.rebook_weeks,
        closed_dates: business.closed_dates,
        schedule: normalizeSchedule(schedule),
      }),
    });
    const result = await response.json();
    if (!response.ok) setErrorMessage(result.error || 'Promjene nije moguće sačuvati.');
    else {
      setSaveMessage('Podaci biznisa su sačuvani.');
      setBaseline(snapshotOf(business, schedule, ownerName));
      await refresh();
    }
    setSaving(false);
  };

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-5 pb-28">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white">Podaci o firmi</h2>
        <p className="mt-1 text-sm text-slate-400">Naziv, kontakt i radno vrijeme koje klijenti vide na vašoj stranici.</p>
      </div>

      {errorMessage && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{errorMessage}</p>}
      {locked && (
        <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          Vaš paket je Starter: radno vrijeme, radni dani i zaključani dani su zaključani. <a href="/dashboard/paket" className="font-semibold underline">Pređite na Pro</a> da ih uređujete sami.
        </p>
      )}
      {setupUntil > 0 && (
        <p className="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100">
          Starter paket: radno vrijeme i radne dane možete uređivati do {fmtDay(setupUntil)}. Poslije se zaključaju, a mijenjati ih možete na Pro paketu.
        </p>
      )}

      <form onSubmit={saveBusiness} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* PROFIL FIRME */}
          <section className={panel} aria-label="Profil firme">
            <SectionTitle icon="building" title="Profil firme" text="Ovo klijenti vide na vašoj stranici." />
            <div className="mb-5 flex items-center gap-4">
              <PartnerLogo slug={ctxBusiness.slug} name={business.name || 'Firma'} src={ctxBusiness.logo_url} className="h-16 w-16 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-slate-200">Logo firme</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <label className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg bg-blue-500 px-3.5 text-xs font-semibold text-white transition hover:bg-blue-400 ${logoBusy ? 'pointer-events-none opacity-50' : ''}`}>
                    {logoBusy ? 'Čuvanje...' : ctxBusiness.logo_url ? 'Promijeni' : 'Dodaj logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        if (f) void changeLogo(f);
                      }}
                    />
                  </label>
                  {ctxBusiness.logo_url && (
                    <button type="button" disabled={logoBusy} onClick={() => void changeLogo(null)} className="min-h-9 rounded-lg bg-white/[0.05] px-3 text-xs font-semibold text-slate-300 transition hover:text-red-300 disabled:opacity-50">
                      Ukloni
                    </button>
                  )}
                </div>
                {logoMessage && <p role="status" className="mt-1.5 text-xs text-blue-300">{logoMessage}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Naziv biznisa" wide>
                <input required type="text" value={business.name} onChange={(e) => setBusiness((c) => ({ ...c, name: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Djelatnost" wide>
                <select
                  value={CATALOG_CATEGORIES.some((c) => c.slug === business.category) ? business.category : categoryOf(business.category)}
                  onChange={(e) => setBusiness((c) => ({ ...c, category: e.target.value }))}
                  className={inputClass}
                >
                  {CATALOG_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.short}</option>)}
                </select>
              </Field>
              <Field label="Grad">
                <input type="text" value={business.city} onChange={(e) => setBusiness((c) => ({ ...c, city: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Telefon">
                <input type="tel" value={business.phone} onChange={(e) => setBusiness((c) => ({ ...c, phone: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Adresa" wide>
                <input type="text" value={business.address} onChange={(e) => setBusiness((c) => ({ ...c, address: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="E-mail biznisa" wide>
                <input type="email" value={business.owner_email} onChange={(e) => setBusiness((c) => ({ ...c, owner_email: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Ime i prezime vlasnika" wide>
                <input type="text" maxLength={100} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} disabled={loading} className={inputClass} />
              </Field>
            </div>
          </section>

          {/* RADNO VRIJEME */}
          {mode === 'smjestaj' ? (
          <section className={panel} aria-label="Prijava i odjava">
            <SectionTitle icon="calendar" title="Prijava i odjava" text="Kada gosti mogu doći i do kada moraju napustiti smještaj." />
            <fieldset disabled={locked} className={`space-y-3 ${locked ? 'opacity-60' : ''}`}>
              <Field label="Prijava od">
                <select
                  value={checkInTime(business.work_start)}
                  onChange={(e) => setBusiness((c) => ({ ...c, work_start: e.target.value }))}
                  className={inputClass}
                >
                  {Array.from({ length: 23 }, (_, i) => `${String(11 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-3 text-sm">
                <span className="font-semibold text-slate-200">Odjava do</span>
                <span className="font-semibold text-white">{CHECK_OUT_TIME}</span>
              </div>
              <p className="text-[11px] text-slate-500">Gosti rezervišu od datuma do datuma. Zauzete noći vidite u "Kalendar zauzetosti".</p>
            </fieldset>
          </section>
          ) : (
          <section className={panel} aria-label="Radno vrijeme">
            <SectionTitle icon="calendar" title="Radno vrijeme" text={mode === 'poslovi' ? 'Kada se javljate klijentima. Vidi se na vašoj stranici.' : 'Prekidač pali dan. Sati u redu važe samo za taj dan.'} />
            <fieldset disabled={locked} className={`space-y-6 ${locked ? 'opacity-60' : ''}`}>
              <WorkWeek
                workDays={business.work_days}
                setWorkDays={(days) => setBusiness((c) => ({ ...c, work_days: days }))}
                workStart={business.work_start}
                workEnd={business.work_end}
                setWorkHours={(start, end) => setBusiness((c) => ({ ...c, work_start: start, work_end: end }))}
                schedule={schedule}
                setSchedule={setSchedule}
              />
              {mode === 'termini' && <Breaks schedule={schedule} setSchedule={setSchedule} workDays={business.work_days} />}
              {mode === 'termini' && <SlotStepPicker schedule={schedule} setSchedule={setSchedule} category={categoryOf(business.category)} workStart={business.work_start} workEnd={business.work_end} workDays={business.work_days} />}
            </fieldset>
          </section>
          )}
        </div>

        {/* ZAKLJUČANI DANI I SATI (ne treba firmama koje rade na upite) */}
        {mode !== 'poslovi' && (
        <section className={panel} aria-label="Zaključani dani i sati">
          <SectionTitle icon="calendar" title="Zaključani dani i sati" text="Godišnji odmor, slobodan dan ili samo par sati: klijenti to vrijeme ne mogu zakazati." />
          <fieldset disabled={locked} className={`grid grid-cols-1 gap-6 lg:grid-cols-2 ${locked ? 'opacity-60' : ''}`}>
            <div className="space-y-3">
              <p className="text-[13px] font-semibold text-slate-200">Zaključaj cijele dane</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Od">
                  <DateField value={newClosed} onChange={setNewClosed} className={inputClass} />
                </Field>
                <Field label="Do (nije obavezno)">
                  <DateField value={closedTo} min={newClosed || undefined} onChange={setClosedTo} className={inputClass} />
                </Field>
              </div>
              <button
                type="button"
                disabled={!newClosed}
                onClick={() => {
                  const add = dateRange(newClosed, closedTo);
                  setBusiness((current) => ({ ...current, closed_dates: [...new Set([...current.closed_dates, ...add])].sort() }));
                  setNewClosed('');
                  setClosedTo('');
                }}
                className="min-h-11 w-full rounded-[calc(var(--po-radius)*0.6)] border border-blue-500/40 px-4 text-sm font-semibold text-blue-300 transition hover:bg-blue-500/10 disabled:opacity-40"
              >
                Zaključaj dane
              </button>
              {business.closed_dates.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {business.closed_dates.map((day) => (
                    <span key={day} className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 py-1 pl-3 pr-1 text-xs font-medium text-amber-200">
                      {prettyDate(day)}
                      <button
                        type="button"
                        aria-label={`Otključaj ${prettyDate(day)}`}
                        onClick={() => setBusiness((current) => ({ ...current, closed_dates: current.closed_dates.filter((d) => d !== day) }))}
                        className="flex h-5 w-5 items-center justify-center rounded-full text-amber-300 hover:bg-amber-500/20"
                      >
                        <Icon name="close" className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500/70">Nema zaključanih dana.</p>
              )}
            </div>
            {mode === 'termini' && <PartDayBlocks schedule={schedule} setSchedule={setSchedule} DateField={DateField} inputClass={inputClass} />}
          </fieldset>
        </section>
        )}

        {/* VIŠE KLIJENATA */}
        <section className={panel} aria-label="Više klijenata i recenzija">
          <SectionTitle icon="star" title="Više klijenata i recenzija" text="Automatski e-mailovi koji vam vraćaju klijente i donose recenzije." />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Field label="Link za Google recenzije" wide>
              <input
                type="url"
                inputMode="url"
                placeholder="https://g.page/r/..."
                maxLength={500}
                value={business.google_review_url}
                onChange={(e) => setBusiness((c) => ({ ...c, google_review_url: e.target.value }))}
                className={inputClass}
              />
              <span className="mt-1.5 block text-[11px] font-normal leading-relaxed text-slate-500">
                Kad termin prođe (ili kliknete „Završi”), klijent jednom dobije molbu za recenziju na POSLO ONE. Ako upišete link, u e-mailu je i dugme za Google recenziju.
              </span>
            </Field>
            <Field label="Poziv klijentu da ponovo zakaže" wide>
              <select
                value={business.rebook_weeks ?? ''}
                onChange={(e) => setBusiness((c) => ({ ...c, rebook_weeks: e.target.value ? Number(e.target.value) : null }))}
                className={inputClass}
              >
                <option value="">Isključeno</option>
                {[2, 3, 4, 5, 6, 8, 10, 12, 26].map((w) => <option key={w} value={w}>{`${w} sedmica nakon posjete`}</option>)}
              </select>
              <span className="mt-1.5 block text-[11px] font-normal leading-relaxed text-slate-500">
                Ako klijent od tada nije ništa zakazao, dobije e-mail „Vrijeme je za novi termin?”.
              </span>
            </Field>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || loading || !business.id}
            className="min-h-12 rounded-[calc(var(--po-radius)*0.7)] bg-blue-500 px-6 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:opacity-50"
          >
            {saving ? 'Čuvanje...' : 'Sačuvaj promjene'}
          </button>
          {saveMessage && <p role="status" className="text-sm text-emerald-400">{saveMessage}</p>}
        </div>
      </form>

      {mode !== 'poslovi' && <BookingConfirmCard />}
      <UnsavedBar dirty={dirty} saving={saving} onSave={() => void saveBusiness()} onDiscard={() => { loadFromContext(); setSaveMessage(''); setErrorMessage(''); }} />
    </div>
  );
}

// Potvrda termina: zasebna postavka koja se čuva odmah (važi samo za ovu firmu).
function BookingConfirmCard() {
  const { business, refresh } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const choose = async (auto: boolean) => {
    if (auto === business.auto_confirm || busy) return;
    setBusy(true);
    setMsg('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Prijavite se ponovo.');
      const res = await fetch('/api/dashboard', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ auto_confirm: auto }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Postavka nije sačuvana.');
      await refresh();
      setMsg(auto ? 'Novi termini se sad potvrđuju automatski.' : 'Novi termini sad čekaju vašu potvrdu.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };
  const options = [
    { auto: true, title: 'Automatski (preporučeno)', text: 'Klijent zakaže slobodan termin i odmah dobije potvrdu. Vi samo otkažete ili pomjerite ako treba.' },
    { auto: false, title: 'Ručno', text: 'Svaki novi termin čeka vašu potvrdu. Ako ga ne potvrdite u 24 sata, ističe.' },
  ];
  return (
    <section className="rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]">
      <h3 className="text-base font-semibold text-white">Potvrda termina</h3>
      <p className="mt-1 text-sm text-slate-400">Šta se dešava kad klijent zakaže termin preko vašeg linka.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options.map((o) => {
          const active = business.auto_confirm === o.auto;
          return (
            <button
              key={o.title}
              type="button"
              onClick={() => void choose(o.auto)}
              disabled={busy}
              aria-pressed={active}
              className={`rounded-[calc(var(--po-radius)*0.8)] border p-4 text-left transition disabled:opacity-60 ${active ? 'border-blue-500/70 bg-blue-500/10 ring-1 ring-blue-500/30' : 'border-white/[0.08] hover:border-white/20'}`}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${active ? 'border-blue-400' : 'border-slate-500'}`}>
                  {active && <span className="h-2 w-2 rounded-full bg-blue-400" />}
                </span>
                {o.title}
              </span>
              <span className="mt-1.5 block text-xs leading-relaxed text-slate-400">{o.text}</span>
            </button>
          );
        })}
      </div>
      {msg && <p role="status" className="mt-3 text-sm text-emerald-400">{msg}</p>}
    </section>
  );
}
// Polje za datum koje i na iPhoneu izgleda kako treba: ne izlazi iz kartice i prazno pokazuje uputu.
function DateField({ value, onChange, min, className }: { value: string; onChange: (v: string) => void; min?: string; className: string }) {
  const shown = value ? value.split('-').reverse().join('.') + '.' : '';
  return (
    <div className="relative">
      <div className={`${className} !mt-0 pointer-events-none flex min-h-11 items-center justify-between`} aria-hidden="true">
        <span className={value ? 'text-white' : 'text-slate-500'}>{shown || 'Izaberite datum'}</span>
        <Icon name="calendar" className="h-4 w-4 text-slate-400" />
      </div>
      <input
        type="date"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        aria-label={shown || 'Izaberite datum'}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer appearance-none opacity-0"
      />
    </div>
  );
}
