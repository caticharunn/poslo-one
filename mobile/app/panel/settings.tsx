import React, { useCallback, useEffect, useRef, useState } from 'react';
import { count } from '../../src/plural';
import { HIDE_PRICING } from '../../src/store';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import Icon, { type IconName } from '../../src/Icon';
import { Img, Input, P, T, V } from '../../src/ui';
import { dashFetch, useBusiness } from '../../src/panel/business';
import { DateField, Select } from '../../src/panel/pickers';
import { useCalendars } from '../../src/panel/calendars';
import { Breaks, Chip, PartDayBlocks, SlotStepPicker, WorkWeek } from '../../src/panel/ScheduleEditor';
import { CATALOG_CATEGORIES, categoryOf } from '../../src/shared/catalog';
import { canEditCatalogData, setupEndsAt } from '../../src/shared/plan';
import { normalizeSchedule, type Schedule } from '../../src/shared/schedule';
import { panelModeOf } from '../../src/shared/panelMode';
import { CHECK_OUT_TIME, checkInTime } from '../../src/shared/stay';
import { logoOf } from '../../src/api';
import { useAccent } from '../../src/panel/theme';
import UnsavedBar from '../../src/panel/UnsavedBar';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Podaci o firmi: prepisano iz app/dashboard/settings/page.tsx.

const MONTHS_GEN = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const fmtDay = (t: number) => { const d = new Date(t); return `${d.getDate()}. ${MONTHS_GEN[d.getMonth()]}`; };
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const INPUT = 'w-full min-h-11 rounded-[8px] bg-white/[0.05] px-3.5 py-2.5 text-base text-white';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <V><T cls="mb-1.5 text-[13px] font-semibold text-slate-200">{label}</T>{children}</V>;
}
function SectionTitle({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const A = useAccent();
  return (
    <V cls="mb-5 flex flex-row items-start gap-3">
      <V cls="h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10"><Icon name={icon} size={18} color={A.b400} /></V>
      <V cls="flex-1"><T cls="text-base font-semibold text-white">{title}</T><T cls="mt-0.5 text-xs text-slate-400">{text}</T></V>
    </V>
  );
}
function dateRange(from: string, to: string) {
  const out: string[] = [];
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to || from}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return out;
  for (const d = new Date(start); d <= end && out.length < 120; d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  return out;
}
const prettyDate = (key: string) => { const [y, m, d] = key.split('-'); return `${d}.${m}.${y}.`; };

// Otisak forme: poredi se s posljednjim sačuvanim stanjem da znamo ima li nesačuvanih promjena.
const snapshotOf = (business: object, schedule: Schedule, ownerName: string) => JSON.stringify([business, normalizeSchedule(schedule), ownerName]);

export default function SettingsPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business: ctx, ownerName: ctxOwnerName, refresh } = useBusiness();
  const { perPerson } = useCalendars();
  // Forma odmah iz podataka firme (bez praznog okvira pri otvaranju).
  const [business, setBusiness] = useState({ id: ctx.id, name: ctx.name, city: ctx.city, category: ctx.category, phone: ctx.phone, owner_email: ctx.owner_email, address: ctx.address, work_start: ctx.work_start, work_end: ctx.work_end, work_days: ctx.work_days as string[], google_review_url: ctx.google_review_url, rebook_weeks: ctx.rebook_weeks as number | null, closed_dates: ctx.closed_dates as string[] });
  const [schedule, setScheduleState] = useState<Schedule>(ctx.schedule || {});
  const setSchedule = (fn: (s: Schedule) => Schedule) => setScheduleState((s) => fn(s));
  const [newClosed, setNewClosed] = useState('');
  const [closedTo, setClosedTo] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMessage, setLogoMessage] = useState('');
  const [ownerName, setOwnerName] = useState(ctxOwnerName);
  const [loading, setLoading] = useState(!ctx.id);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const locked = !canEditCatalogData(ctx.plan, ctx.created_at);
  const mode = panelModeOf(categoryOf(ctx.category), ctx.jobs_enabled);
  const setupUntil = ctx.plan === 'starter' && !locked ? setupEndsAt(ctx.created_at) : 0;
  const set = (k: keyof typeof business) => (v: string) => setBusiness((c) => ({ ...c, [k]: v }));

  const [baseline, setBaseline] = useState('');
  const loadFromContext = useCallback(() => {
    const next = { id: ctx.id, name: ctx.name, city: ctx.city, category: ctx.category, phone: ctx.phone, owner_email: ctx.owner_email, address: ctx.address, work_start: ctx.work_start, work_end: ctx.work_end, work_days: ctx.work_days, google_review_url: ctx.google_review_url, rebook_weeks: ctx.rebook_weeks, closed_dates: ctx.closed_dates };
    const nextSchedule = ctx.schedule || {};
    setBusiness(next);
    setScheduleState(nextSchedule);
    setOwnerName(ctxOwnerName);
    setBaseline(snapshotOf(next, nextSchedule, ctxOwnerName));
    setLoading(false);
  }, [ctx, ctxOwnerName]);
  // Ima li promjena koje nisu sačuvane (traka na dnu ekrana).
  const dirty = !loading && !!baseline && snapshotOf(business, schedule, ownerName) !== baseline;
  // Podaci firme se osvježe i dok vlasnik kuca (npr. poslije promjene loga): nesačuvan unos se tada ne dira.
  const dirtyRef = useRef(false);
  const loadedId = useRef('');
  dirtyRef.current = dirty;
  useEffect(() => {
    if (dirtyRef.current && loadedId.current === ctx.id) return;
    loadedId.current = ctx.id;
    loadFromContext();
  }, [loadFromContext, ctx.id]);

  const changeLogo = async (pickNew: boolean) => {
    setLogoMessage('');
    let file: { uri: string; name: string; type: string } | null = null;
    if (pickNew) {
      const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (pick.canceled || !pick.assets?.[0]) return;
      try {
        const a = pick.assets[0];
        const w = a.width || 1200; const h = a.height || 1200;
        const scale = Math.min(1, 1200 / Math.max(w, h));
        const out = await ImageManipulator.manipulateAsync(a.uri, scale < 1 ? [{ resize: w >= h ? { width: Math.round(w * scale) } : { height: Math.round(h * scale) } }] : [], { format: ImageManipulator.SaveFormat.PNG });
        file = { uri: out.uri, name: 'logo.png', type: 'image/png' };
      } catch {
        setLogoMessage('Ovu sliku nije moguće otvoriti. Pokušajte s drugom slikom (npr. PNG ili JPG).');
        return;
      }
    }
    setLogoBusy(true);
    try {
      let response: Response;
      if (file) {
        const form = new FormData();
        form.append('logo', file as any);
        response = await dashFetch('/api/dashboard/logo', { method: 'POST', body: form });
      } else response = await dashFetch('/api/dashboard/logo', { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) setLogoMessage(result.error || 'Logo nije sačuvan.');
      else { setLogoMessage(file ? 'Logo je sačuvan.' : 'Logo je uklonjen.'); await refresh(); }
    } catch {
      setLogoMessage('Logo nije sačuvan. Provjerite internet i pokušajte ponovo.');
    } finally {
      setLogoBusy(false);
    }
  };

  const saveBusiness = async () => {
    if (saving) return;
    setSaving(true); setSaveMessage(''); setErrorMessage('');
    try {
      const response = await dashFetch('/api/dashboard', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: business.name.trim(), owner_name: ownerName.trim() || undefined, city: business.city.trim() || null, category: categoryOf(business.category),
          phone: business.phone.trim() || null, owner_email: business.owner_email.trim() || null, address: business.address.trim() || null,
          work_start: business.work_start || null, work_end: business.work_end || null, work_days: business.work_days, google_review_url: business.google_review_url.trim() || null,
          rebook_weeks: business.rebook_weeks, closed_dates: business.closed_dates, schedule: normalizeSchedule(schedule),
        }),
      });
      const result = await response.json();
      if (response.status === 401) setErrorMessage('Prijavite se ponovo da biste sačuvali izmjene.');
      else if (!response.ok) setErrorMessage(result.error || 'Promjene nije moguće sačuvati.');
      else { setSaveMessage('Podaci biznisa su sačuvani.'); setBaseline(snapshotOf(business, schedule, ownerName)); await refresh(); }
    } catch {
      setErrorMessage('Promjene nije moguće sačuvati.');
    } finally {
      setSaving(false);
    }
  };

  const logo = logoOf(ctx.logo_url, ctx.slug);
  const checkInOptions = Array.from({ length: 23 }, (_, i) => `${String(11 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

  return (
    <V cls="flex-1">
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + (dirty ? 86 : 24), gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Podaci o firmi</T>
        <T cls="mt-1 text-sm text-slate-400">Naziv, kontakt i radno vrijeme koje klijenti vide na vašoj stranici.</T>
      </V>
      {errorMessage ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-3"><T cls="text-sm text-red-200">{errorMessage}</T></V> : null}
      {locked ? <V cls="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3"><T cls="text-xs leading-relaxed text-amber-200">Vaš paket je Starter: radno vrijeme, radni dani i zaključani dani su zaključani.{HIDE_PRICING ? ' Uređivanje je dostupno na Pro paketu.' : <> <T cls="font-semibold underline" onPress={() => router.replace('/panel/paket')}>Pređite na Pro</T> da ih uređujete sami.</>}</T></V> : null}
      {setupUntil > 0 ? <V cls="rounded-lg border border-blue-500/25 bg-blue-500/10 p-3"><T cls="text-xs leading-relaxed text-blue-100">Starter paket: radno vrijeme i radne dane možete uređivati do {fmtDay(setupUntil)}. Poslije se zaključaju, a mijenjati ih možete na Pro paketu.</T></V> : null}

      {/* Profil firme */}
      <V cls={PANEL}>
        <SectionTitle icon="building" title="Profil firme" text="Ovo klijenti vide na vašoj stranici." />
        <V cls="mb-5 flex flex-row items-center gap-4">
          <V cls="h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white">
            {logo ? <Img uri={logo} cls="h-full w-full object-contain" /> : <T cls="text-lg font-bold text-gray-900">{(business.name || 'Firma').slice(0, 2).toUpperCase()}</T>}
          </V>
          <V cls="min-w-0 flex-1">
            <T cls="text-[13px] font-semibold text-slate-200">Logo firme</T>
            <V cls="mt-1.5 flex flex-row flex-wrap gap-2">
              <P disabled={logoBusy} onPress={() => changeLogo(true)} cls={`min-h-9 justify-center rounded-lg bg-blue-500 px-3.5 ${logoBusy ? 'opacity-50' : ''}`}><T cls="text-xs font-semibold text-white">{logoBusy ? 'Čuvanje...' : ctx.logo_url ? 'Promijeni' : 'Dodaj logo'}</T></P>
              {ctx.logo_url ? <P disabled={logoBusy} onPress={() => changeLogo(false)} cls="min-h-9 justify-center rounded-lg bg-white/[0.05] px-3"><T cls="text-xs font-semibold text-slate-300">Ukloni</T></P> : null}
            </V>
            {logoMessage ? <T cls="mt-1.5 text-xs text-blue-300">{logoMessage}</T> : null}
          </V>
        </V>
        <V cls="gap-4">
          <Field label="Naziv biznisa"><Input cls={INPUT} value={business.name} onChangeText={set('name')} /></Field>
          <Field label="Djelatnost">
            <Select label="Djelatnost" cls={INPUT} textCls="text-base text-white" value={CATALOG_CATEGORIES.some((c) => c.slug === business.category) ? business.category : categoryOf(business.category)} onChange={set('category')} options={CATALOG_CATEGORIES.map((c) => ({ value: c.slug, label: c.short }))} />
          </Field>
          <Field label="Grad"><Input cls={INPUT} value={business.city} onChangeText={set('city')} /></Field>
          <Field label="Telefon"><Input cls={INPUT} keyboardType="phone-pad" value={business.phone} onChangeText={set('phone')} /></Field>
          <Field label="Adresa"><Input cls={INPUT} value={business.address} onChangeText={set('address')} /></Field>
          <Field label="E-mail biznisa"><Input cls={INPUT} keyboardType="email-address" autoCapitalize="none" value={business.owner_email} onChangeText={set('owner_email')} /></Field>
          <Field label="Ime i prezime vlasnika"><Input cls={INPUT} maxLength={100} value={ownerName} onChangeText={setOwnerName} editable={!loading} /></Field>
        </V>
      </V>

      {/* Radno vrijeme */}
      {mode === 'smjestaj' ? (
        <V cls={PANEL}>
          <SectionTitle icon="calendar" title="Prijava i odjava" text="Kada gosti mogu doći i do kada moraju napustiti smještaj." />
          <V cls={`gap-3 ${locked ? 'opacity-60' : ''}`}>
            <Field label="Prijava od"><Select label="Prijava od" disabled={locked} cls={INPUT} textCls="text-base text-white" value={checkInTime(business.work_start)} onChange={set('work_start')} options={checkInOptions.map((t) => ({ value: t, label: t }))} /></Field>
            <V cls="flex flex-row items-center justify-between rounded-xl bg-white/[0.03] px-3.5 py-3">
              <T cls="text-sm font-semibold text-slate-200">Odjava do</T><T cls="text-sm font-semibold text-white">{CHECK_OUT_TIME}</T>
            </V>
            <T cls="text-[11px] text-slate-500">Gosti rezervišu od datuma do datuma. Zauzete noći vidite u "Kalendar zauzetosti".</T>
          </V>
        </V>
      ) : (
        <V cls={PANEL}>
          <SectionTitle icon="calendar" title="Radno vrijeme" text={mode === 'poslovi' ? 'Kada se javljate klijentima. Vidi se na vašoj stranici.' : `Prekidač pali dan. Sati u redu važe samo za taj dan.${perPerson ? ' Važi za sve koji nemaju svoje radno vrijeme.' : ''}`} />
          <V cls={`gap-6 ${locked ? 'opacity-60' : ''}`}>
            <WorkWeek disabled={locked} workDays={business.work_days} setWorkDays={(days) => setBusiness((c) => ({ ...c, work_days: days }))} workStart={business.work_start} workEnd={business.work_end}
              setWorkHours={(start, end) => setBusiness((c) => ({ ...c, work_start: start, work_end: end }))} schedule={schedule} setSchedule={setSchedule} />
            {mode === 'termini' ? <Breaks disabled={locked} schedule={schedule} setSchedule={setSchedule} workDays={business.work_days} /> : null}
            {mode === 'termini' ? <SlotStepPicker disabled={locked} schedule={schedule} setSchedule={setSchedule} category={categoryOf(business.category)} workStart={business.work_start} workEnd={business.work_end} workDays={business.work_days} /> : null}
          </V>
        </V>
      )}

      {/* Zaključani dani i sati */}
      {mode !== 'poslovi' ? (
        <V cls={PANEL}>
          <SectionTitle icon="calendar" title="Zaključani dani i sati" text={perPerson ? 'Važi za cijelu firmu. Za jednu osobu (vas ili uposlenika) idite u Termini, izaberite osobu, pa Odmor.' : 'Godišnji odmor, slobodan dan ili samo par sati: klijenti to vrijeme ne mogu zakazati.'} />
          <V cls={`gap-6 ${locked ? 'opacity-60' : ''}`} pointerEvents={locked ? 'none' : 'auto'}>
            <V cls="gap-3">
              <T cls="text-[13px] font-semibold text-slate-200">Zaključaj cijele dane</T>
              <V cls="flex flex-row justify-between">
                <V cls="w-[48.5%]"><Field label="Od"><DateField value={newClosed} onChange={setNewClosed} cls={`${INPUT} px-3`} /></Field></V>
                <V cls="w-[48.5%]"><Field label="Do (nije obavezno)"><DateField value={closedTo} min={newClosed || undefined} onChange={setClosedTo} cls={`${INPUT} px-3`} /></Field></V>
              </V>
              <P disabled={!newClosed} onPress={() => { const add = dateRange(newClosed, closedTo); setBusiness((c) => ({ ...c, closed_dates: [...new Set([...c.closed_dates, ...add])].sort() })); setNewClosed(''); setClosedTo(''); }}
                cls={`min-h-11 w-full items-center justify-center rounded-[8px] border border-blue-500/40 px-4 ${newClosed ? '' : 'opacity-40'}`}>
                <T cls="text-sm font-semibold text-blue-300">Zaključaj dane</T>
              </P>
              {business.closed_dates.length > 0 ? (
                <V cls="flex flex-row flex-wrap gap-2">
                  {business.closed_dates.map((day) => <Chip key={day} text={prettyDate(day)} tone="border-amber-500/30 bg-amber-500/10" textTone="text-amber-200" x="#fcd34d" label={`Otključaj ${prettyDate(day)}`} onRemove={() => setBusiness((c) => ({ ...c, closed_dates: c.closed_dates.filter((d) => d !== day) }))} />)}
                </V>
              ) : <T cls="text-xs text-slate-500/70">Nema zaključanih dana.</T>}
            </V>
            {mode === 'termini' ? <PartDayBlocks disabled={locked} schedule={schedule} setSchedule={setSchedule} inputCls={`${INPUT} px-3`} /> : null}
          </V>
        </V>
      ) : null}

      {/* Više klijenata */}
      <V cls={PANEL}>
        <SectionTitle icon="star" title="Više klijenata i recenzija" text={mode === 'poslovi' ? 'Molba za recenziju poslije završenog posla.' : 'Automatski e-mailovi koji vam vraćaju klijente i donose recenzije.'} />
        <V cls="gap-5">
          <Field label="Link za Google recenzije">
            <Input cls={INPUT} keyboardType="url" autoCapitalize="none" placeholder="https://g.page/r/..." maxLength={500} value={business.google_review_url} onChangeText={set('google_review_url')} />
            <T cls="mt-1.5 text-[11px] leading-relaxed text-slate-500">{mode === 'poslovi' ? 'Kad završite posao, jednim dodirom možete klijentu poslati e-mail s molbom za recenziju i ovim linkom.' : `Kad ${mode === 'smjestaj' ? 'boravak' : 'termin'} prođe (ili dodirnete „Završi”), klijent jednom dobije molbu za recenziju na POSLO ONE. Ako upišete link, u e-mailu je i dugme za Google recenziju.`}</T>
          </Field>
          {mode !== 'poslovi' ? <Field label="Poziv klijentu da ponovo zakaže">
            <Select label="Poziv klijentu da ponovo zakaže" cls={INPUT} textCls="text-base text-white" value={business.rebook_weeks ?? 0} onChange={(v) => setBusiness((c) => ({ ...c, rebook_weeks: v ? Number(v) : null }))}
              options={[{ value: 0, label: 'Isključeno' }, ...[2, 3, 4, 5, 6, 8, 10, 12, 26].map((w) => ({ value: w, label: `${count(w, 'sedmicu', 'sedmice', 'sedmica')} nakon posjete` }))]} />
            <T cls="mt-1.5 text-[11px] leading-relaxed text-slate-500">Ako klijent od tada nije ništa zakazao, dobije e-mail „Vrijeme je za novi termin?”.</T>
          </Field> : null}
        </V>
      </V>

      <V cls="flex flex-row flex-wrap items-center gap-3">
        <P disabled={saving || loading || !business.id} onPress={saveBusiness} cls={`min-h-12 justify-center rounded-[10px] bg-blue-500 px-6 ${saving || loading || !business.id ? 'opacity-50' : ''}`}>
          <T cls="text-sm font-semibold text-white">{saving ? 'Čuvanje...' : 'Sačuvaj promjene'}</T>
        </P>
        {saveMessage ? <T cls="text-sm text-emerald-400">{saveMessage}</T> : null}
        {errorMessage ? <T cls="text-sm text-red-300">{errorMessage}</T> : null}
      </V>

      {mode !== 'poslovi' ? <BookingConfirmCard /> : null}
      {mode !== 'poslovi' ? <CancelNoticeCard /> : null}
    </ScrollView>
    <UnsavedBar dirty={dirty} saving={saving} onSave={() => void saveBusiness()} onDiscard={() => { loadFromContext(); setSaveMessage(''); setErrorMessage(''); }} />
    </V>
  );
}

function BookingConfirmCard() {
  const { business, refresh } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const choose = async (auto: boolean) => {
    if (auto === business.auto_confirm || busy) return;
    setBusy(true); setMsg(''); setBad(false);
    try {
      const res = await dashFetch('/api/dashboard', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auto_confirm: auto }) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Prijavite se ponovo.');
      if (!res.ok) throw new Error(json.error || 'Postavka nije sačuvana.');
      await refresh();
      setMsg(auto ? 'Novi termini se sad potvrđuju automatski.' : 'Novi termini sad čekaju vašu potvrdu.');
    } catch (e) {
      setBad(true);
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
    <V cls="rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
      <T cls="text-base font-semibold text-white">Potvrda termina</T>
      <T cls="mt-1 text-sm text-slate-400">Šta se dešava kad klijent zakaže termin.</T>
      <V cls="mt-4 gap-3">
        {options.map((o) => {
          const active = business.auto_confirm === o.auto;
          return (
            <P key={o.title} disabled={busy} onPress={() => void choose(o.auto)} cls={`rounded-[11px] border p-4 ${active ? 'border-blue-500/70 bg-blue-500/10' : 'border-white/[0.08]'} ${busy ? 'opacity-60' : ''}`}>
              <V cls="flex flex-row items-center gap-2">
                <V cls={`h-4 w-4 items-center justify-center rounded-full border ${active ? 'border-blue-400' : 'border-slate-500'}`}>{active ? <V cls="h-2 w-2 rounded-full bg-blue-400" /> : null}</V>
                <T cls="text-sm font-semibold text-white">{o.title}</T>
              </V>
              <T cls="mt-1.5 text-xs leading-relaxed text-slate-400">{o.text}</T>
            </P>
          );
        })}
      </V>
      {msg ? <T cls={`mt-3 text-sm ${bad ? 'text-red-300' : 'text-emerald-400'}`}>{msg}</T> : null}
    </V>
  );
}

function CancelNoticeCard() {
  const { business, refresh } = useBusiness();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const choose = async (h: number) => {
    if (h === business.cancel_notice_hours || busy) return;
    setBusy(true); setMsg(''); setBad(false);
    try {
      const res = await dashFetch('/api/dashboard', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cancel_notice_hours: h }) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) throw new Error('Prijavite se ponovo.');
      if (!res.ok) throw new Error(json.error || 'Postavka nije sačuvana.');
      await refresh();
      setMsg('Sačuvano.');
    } catch (e) {
      setBad(true);
      setMsg(e instanceof Error ? e.message : 'Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };
  const options = [0, 1, 2, 3, 6, 12, 24, 48];
  return (
    <V cls="rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
      <T cls="text-base font-semibold text-white">Otkazivanje termina</T>
      <T cls="mt-1 text-sm text-slate-400">Klijent može sam otkazati termin najkasnije ovoliko sati prije početka.</T>
      <V cls="mt-4 flex flex-row flex-wrap gap-2">
        {options.map((h) => {
          const active = business.cancel_notice_hours === h;
          return (
            <P key={h} disabled={busy} onPress={() => void choose(h)} cls={`rounded-[10px] border px-3.5 py-2 ${active ? 'border-blue-500/70 bg-blue-500/10' : 'border-white/[0.08]'} ${busy ? 'opacity-60' : ''}`}>
              <T cls={`text-sm font-semibold ${active ? 'text-blue-300' : 'text-white'}`}>{h === 0 ? 'Bilo kad' : `${h} h`}</T>
            </P>
          );
        })}
      </V>
      {msg ? <T cls={`mt-3 text-sm ${bad ? 'text-red-300' : 'text-emerald-400'}`}>{msg}</T> : null}
    </V>
  );
}
