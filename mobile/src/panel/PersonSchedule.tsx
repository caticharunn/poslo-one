import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { P, T, V } from '../ui';
import { SheetModal } from '../motion';
import { plural } from '../plural';
import { DateField, TimeSelect } from './pickers';
import { Breaks, Chip, WorkWeek } from './ScheduleEditor';
import { WEEK_ORDER, toMin, type DayBlock, type Schedule } from '../shared/schedule';
import { OWNER, addDays, bookingsInside, dateRanges, rulesFor, wallNow, type CalendarChange, type FirmHours, type PersonCalendar, type TakenRow } from '../shared/people';
import type { ReservationAction } from '../shared/reservationFlow';

// Radno vrijeme i odmor jedne osobe. Isti ekrani su u "Moj raspored" (uposlenik) i u Terminima (vlasnik).
export type Save = (person: string, change: CalendarChange) => Promise<string>;
export type ScheduleBooking = TakenRow & { id: string; customer_name: string | null; customer_phone: string | null; service_name: string | null; reservation_date: string | null };

const CARD = 'rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const FIELD = 'rounded-[8px] bg-white/[0.05] px-3';
const DAYS = ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'];
const dm = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
const rangeText = (r: { from: string; to: string }) => (r.from === r.to ? dm(r.from) : `${dm(r.from)} – ${dm(r.to)}`);
const dayText = (d: string) => `${DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]}, ${dm(d)}`;

export function Tabs<K extends string>({ value, options, onChange }: { value: K; options: readonly (readonly [K, string])[]; onChange: (k: K) => void }) {
  return (
    <V cls="flex flex-row rounded-xl border border-white/10 bg-gray-900 p-1">
      {options.map(([id, label]) => (
        <P key={id} onPress={() => onChange(id)} accessibilityRole="tab" accessibilityState={{ selected: value === id }} cls={`min-h-10 flex-1 items-center justify-center rounded-lg px-1 ${value === id ? 'bg-blue-500' : ''}`}>
          <T cls={`text-[13px] font-semibold ${value === id ? 'text-white' : 'text-slate-400'}`} numberOfLines={1}>{label}</T>
        </P>
      ))}
    </V>
  );
}

function Note({ note }: { note: { ok: boolean; text: string } | null }) {
  if (!note) return null;
  return <V cls={`rounded-lg border p-3 ${note.ok ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-red-500/30 bg-red-500/10'}`}><T cls={`text-sm ${note.ok ? 'text-emerald-200' : 'text-red-200'}`}>{note.text}</T></V>;
}

type Week = { days: string[]; start: string; end: string; schedule: Schedule };
function weekOf(firm: FirmHours, calendar: PersonCalendar | null): Week {
  const r = rulesFor(firm, calendar);
  return {
    days: r.work_days.length ? r.work_days : WEEK_ORDER.slice(0, 6).map((d) => d.charAt(0).toUpperCase() + d.slice(1)),
    start: String(r.work_start || '08:00').slice(0, 5), end: String(r.work_end || '17:00').slice(0, 5),
    schedule: { hours: r.schedule?.hours, breaks: r.schedule?.breaks },
  };
}

export function WorkHours({ person, who, firm, calendar, takes, save }: { person: string; who: string; firm: FirmHours; calendar: PersonCalendar | null; takes?: boolean; save: Save }) {
  const source = JSON.stringify([person, weekOf(firm, calendar), !!calendar?.week]);
  const [w, setW] = useState<Week>(() => weekOf(firm, calendar));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Svježi podaci sa servera ili druga osoba: forma kreće od njih.
  useEffect(() => { setW(weekOf(firm, calendar)); }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setNote(null); }, [person]);
  const setSchedule = (fn: (s: Schedule) => Schedule) => setW((x) => ({ ...x, schedule: fn(x.schedule) }));
  const mine = person === OWNER || who === '';
  const send = async (change: CalendarChange, done: string) => {
    setBusy(true); setNote(null);
    const error = await save(person, change);
    setBusy(false);
    setNote(error ? { ok: false, text: error } : { ok: true, text: done });
  };
  const store = () => {
    const bad = (a: string, b: string) => (toMin(b) ?? 0) <= (toMin(a) ?? 0);
    if (bad(w.start, w.end) || Object.values(w.schedule.hours || {}).some((h) => h && bad(h.start, h.end))) return setNote({ ok: false, text: 'Kraj radnog vremena mora biti poslije početka.' });
    void send({ action: 'week', week: { work_start: w.start, work_end: w.end, work_days: w.days, hours: w.schedule.hours, breaks: w.schedule.breaks } }, 'Radno vrijeme je sačuvano. Klijenti odmah vide nova slobodna vremena.');
  };
  return (
    <V cls="gap-3">
      {takes !== undefined ? (
        <P disabled={busy} onPress={() => void send({ action: 'takes', takes: !takes }, !takes ? 'Klijenti sada mogu zakazati i kod vas.' : 'Klijenti više ne mogu birati vas. Vaši postojeći termini ostaju.')} accessibilityRole="switch" accessibilityState={{ checked: takes }} cls={`${CARD} flex-row items-center gap-3`}>
          <V cls="flex-1"><T cls="text-sm font-semibold text-white">Primam termine</T><T cls="mt-0.5 text-[11px] text-slate-500">Isključite ako samo vodite firmu, a klijente primaju uposlenici.</T></V>
          <V cls={`h-6 w-10 rounded-full ${takes ? 'bg-blue-500' : 'bg-white/[0.12]'}`}><V cls="absolute top-0.5 h-5 w-5 rounded-full bg-white" style={{ left: takes ? 18 : 2 }} /></V>
        </P>
      ) : null}
      <V cls={CARD}>
        <T cls="mb-1 text-base font-bold text-white">{mine ? 'Moji radni dani' : `Radni dani: ${who}`}</T>
        <T cls="mb-3 text-[11px] text-slate-500">{calendar?.week ? (mine ? 'Važi samo za vas.' : 'Važi samo za ovu osobu.') : 'Sada važi radno vrijeme firme. Promijenite ga i sačuvajte ako je drugačije.'}</T>
        <WorkWeek workDays={w.days} setWorkDays={(days) => setW((x) => ({ ...x, days }))} workStart={w.start} workEnd={w.end} setWorkHours={(start, end) => setW((x) => ({ ...x, start, end }))} schedule={w.schedule} setSchedule={setSchedule} />
      </V>
      <V cls={CARD}><Breaks schedule={w.schedule} setSchedule={setSchedule} workDays={w.days} /></V>
      <Note note={note} />
      <P disabled={busy} onPress={store} cls={`min-h-12 items-center justify-center rounded-xl bg-blue-500 ${busy ? 'opacity-60' : ''}`}><T cls="text-sm font-bold text-white">{busy ? 'Spremanje...' : 'Sačuvaj'}</T></P>
      {calendar?.week ? <P disabled={busy} onPress={() => void send({ action: 'week', week: null }, 'Vraćeno je radno vrijeme firme.')} cls="items-center py-2"><T cls="text-sm font-semibold text-blue-300">Vrati radno vrijeme firme</T></P> : null}
    </V>
  );
}

// Na koga se odnosi zaključavanje. 'firm' = cijela firma (samo vlasnik).
export type Target = { id: string; name: string; calendar: PersonCalendar | null };
const FIRM = 'firm';

export function TimeOff({ person, targets, calendar, firm, rows, save, onAction }: {
  person: string; // osoba čiji je ekran otvoren; '' = svi (vlasnik)
  targets?: Target[]; // samo vlasnik na svom ekranu ili na "Svi": može birati i firmu i uposlenika
  calendar?: PersonCalendar | null; // uposlenik: njegov kalendar (rows su tada već samo njegovi termini)
  firm: FirmHours; rows: ScheduleBooking[]; save: Save;
  onAction?: (id: string, action: ReservationAction, date?: string) => Promise<void> | void;
}) {
  const insets = useSafeAreaInsets();
  const today = wallNow().date;
  const choose = !!targets && (person === '' || person === OWNER);
  const staff = (targets || []).filter((x) => x.id !== OWNER);
  const [scope, setScope] = useState<'me' | 'firm' | 'one'>('me');
  const [one, setOne] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('12:00');
  const [end, setEnd] = useState('14:00');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<{ who: string; change: CalendarChange; label: string } | null>(null);
  const [moving, setMoving] = useState('');
  const [mDate, setMDate] = useState('');
  const [mTime, setMTime] = useState('');
  useEffect(() => { setNote(null); }, [person]);

  const who = !choose ? person : scope === 'me' ? OWNER : scope === 'firm' ? FIRM : one;
  const nameOf = (id: string) => (id === FIRM ? 'cijela firma' : id === OWNER ? 'samo vi' : targets?.find((x) => x.id === id)?.name || '');
  const canDays = !!from && (!to || to >= from) && !!who;
  const canHours = !!date && (toMin(end) ?? 0) > (toMin(start) ?? 0) && !!who;

  const send = async (id: string, change: CalendarChange, done: string) => {
    setBusy(true); setNote(null);
    const error = await save(id, change);
    setBusy(false);
    setNote(error ? { ok: false, text: error } : { ok: true, text: done });
    if (!error && change.action === 'close') { setFrom(''); setTo(''); }
    if (!error && change.action === 'block') setDate('');
    return !error;
  };
  // Postojeći termini u tom vremenu se prvo pokažu; ništa se ne otkazuje samo.
  const inside = (id: string, change: CalendarChange) => bookingsInside(rows, change, id === FIRM || !targets ? null : id);
  const lock = (change: CalendarChange, label: string) => {
    if (inside(who, change).length) setAsk({ who, change, label });
    else void send(who, change, `Zaključano: ${label.replace(/\.$/, '')}.`);
  };
  const lockDays = () => {
    const last = to || from;
    const dates: string[] = [];
    for (let d = from; d <= last && dates.length < 366; d = addDays(d, 1)) dates.push(d);
    lock({ action: 'close', dates }, rangeText({ from, to: last }));
  };
  const found = ask ? inside(ask.who, ask.change) : [];

  const lists = useMemo(() => {
    const firmBlocks = ((firm.schedule as Schedule | null)?.blocks || []) as DayBlock[];
    const all = [
      ...(targets ? [{ id: FIRM, name: 'Cijela firma', closed: firm.closed_dates || [], blocks: firmBlocks }] : []),
      ...(targets || []).filter((x) => person === '' || x.id === person).map((x) => ({ id: x.id, name: x.id === OWNER ? 'Ja' : x.name, closed: x.calendar?.closed || [], blocks: x.calendar?.blocks || [] })),
      ...(!targets ? [{ id: person, name: '', closed: calendar?.closed || [], blocks: calendar?.blocks || [] }] : []),
    ];
    return all.map((x) => ({ ...x, ranges: dateRanges(x.closed).filter((r) => r.to >= today), blocks: x.blocks.filter((b) => b.date >= today) }));
  }, [targets, calendar, firm, person, today]);
  const shown = lists.filter((x) => x.ranges.length || x.blocks.length);

  const radio = (id: 'me' | 'firm' | 'one', title: string, sub: string) => {
    const on = scope === id;
    return (
      <P key={id} onPress={() => setScope(id)} accessibilityRole="radio" accessibilityState={{ selected: on }} cls={`flex-row items-center gap-3 rounded-xl border p-3 ${on ? 'border-blue-500 bg-blue-500/10' : 'border-white/10'}`}>
        <V cls={`h-5 w-5 rounded-full ${on ? 'border-blue-500' : 'border-white/30'}`} style={{ borderWidth: on ? 6 : 2 }} />
        <V cls="flex-1"><T cls="text-sm font-semibold text-white">{title}</T><T cls="mt-0.5 text-[11px] text-slate-500">{sub}</T></V>
      </P>
    );
  };

  return (
    <V cls="gap-3">
      {choose ? (
        <V cls={`${CARD} gap-2`}>
          <T cls="mb-1 text-base font-bold text-white">Na koga se odnosi?</T>
          {radio('me', 'Samo ja', 'Uposlenici rade i kod njih se normalno zakazuje.')}
          {radio('firm', 'Cijela firma', 'Niko ne radi, zakazivanje je zatvoreno.')}
          {radio('one', 'Određeni uposlenik', 'Izaberite osobu.')}
          {scope === 'one' ? (
            <V cls="flex-row flex-wrap gap-2 pt-1">
              {staff.map((s) => <P key={s.id} onPress={() => setOne(s.id)} cls={`min-h-9 justify-center rounded-full px-4 ${one === s.id ? 'bg-blue-500' : 'bg-white/[0.06]'}`}><T cls={`text-xs font-semibold ${one === s.id ? 'text-white' : 'text-slate-300'}`}>{s.name}</T></P>)}
            </V>
          ) : null}
        </V>
      ) : null}
      <Note note={note} />
      <V cls={`${CARD} gap-3`}>
        <T cls="text-base font-bold text-white">Zaključaj dane</T>
        <V cls="flex-row gap-2">
          <V cls="flex-1"><T cls="mb-1 text-xs font-medium text-slate-300">Od</T><DateField value={from} min={today} onChange={(v) => { setFrom(v); if (to && to < v) setTo(''); }} cls={FIELD} /></V>
          <V cls="flex-1"><T cls="mb-1 text-xs font-medium text-slate-300">Do</T><DateField value={to} min={from || today} onChange={setTo} cls={FIELD} /></V>
        </V>
        <T cls="text-[11px] text-slate-500">Za jedan dan je dovoljno izabrati samo „Od”.</T>
        <P disabled={busy || !canDays} onPress={lockDays} cls={`min-h-11 items-center justify-center rounded-xl bg-blue-500 ${busy || !canDays ? 'opacity-40' : ''}`}><T cls="text-sm font-bold text-white">Zaključaj dane</T></P>
      </V>
      <V cls={`${CARD} gap-3`}>
        <T cls="text-base font-bold text-white">Zaključaj sate</T>
        <DateField value={date} min={today} onChange={setDate} cls={FIELD} />
        <V cls="flex-row items-center gap-2">
          <TimeSelect label="Zaključano od" value={start} onChange={setStart} />
          <T cls="text-slate-500">–</T>
          <TimeSelect label="Zaključano do" value={end} onChange={setEnd} />
        </V>
        <P disabled={busy || !canHours} onPress={() => lock({ action: 'block', block: { date, start, end } }, `${dayText(date)} ${start}–${end}`)} cls={`min-h-11 items-center justify-center rounded-xl border border-blue-500/40 ${busy || !canHours ? 'opacity-40' : ''}`}><T cls="text-sm font-semibold text-blue-300">Zaključaj sate</T></P>
      </V>
      {!targets && dateRanges(firm.closed_dates || []).some((r) => r.to >= today) ? <T cls="text-xs text-amber-200">Cijela firma ne radi: {dateRanges(firm.closed_dates || []).filter((r) => r.to >= today).map(rangeText).join(', ')}</T> : null}
      {!choose ? <T cls="text-xs text-slate-500">{targets ? 'Važi samo za ovu osobu. Ostali u firmi rade normalno.' : 'Važi samo za vas. Ostali u firmi rade normalno.'}</T> : null}
      <V cls={`${CARD} gap-3`}>
        <T cls="text-base font-bold text-white">Zaključano</T>
        {shown.length === 0 ? <T cls="text-xs text-slate-500">Nema zaključanih dana ni sati.</T> : shown.map((x) => (
          <V key={x.id} cls="gap-2">
            {targets ? <T cls="text-xs font-semibold text-slate-400">{x.name}</T> : null}
            <V cls="flex-row flex-wrap gap-2">
              {x.ranges.map((r) => <Chip key={r.from} text={rangeText(r)} tone="border-amber-500/30 bg-amber-500/10" textTone="text-amber-200" x="#fcd34d" label={`Otključaj ${rangeText(r)}`} onRemove={() => {
                if (busy) return;
                const dates: string[] = [];
                for (let d = r.from; d <= r.to; d = addDays(d, 1)) dates.push(d);
                Alert.alert(`Otključati ${rangeText(r)}?`, 'Klijenti će ponovo moći zakazati u tim danima.', [{ text: 'Ne', style: 'cancel' }, { text: 'Otključaj', onPress: () => { void send(x.id, { action: 'open', dates }, `Otključano: ${rangeText(r)}`); } }]);
              }} />)}
              {x.blocks.map((b) => <Chip key={`${b.date}${b.start}${b.end}`} text={`${dm(b.date)} ${b.start}–${b.end}`} tone="border-amber-500/30 bg-amber-500/10" textTone="text-amber-200" x="#fcd34d" label={`Otključaj ${dm(b.date)} ${b.start}`} onRemove={() => { if (!busy) void send(x.id, { action: 'unblock', block: b }, `Otključano: ${dm(b.date)} ${b.start}–${b.end}.`); }} />)}
            </V>
          </V>
        ))}
      </V>

      <SheetModal visible={!!ask} onClose={() => { setAsk(null); setMoving(''); }} keyboard>
        <View style={{ maxHeight: '88%' }}>
          <V cls="rounded-t-[22px] border-t border-white/10 bg-gray-900">
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 12), gap: 12 }}>
              <V cls="h-1 w-10 self-center rounded-full bg-white/20" />
              <V>
                <T cls="text-lg font-bold text-white">{found.length ? `${found.length} ${plural(found.length, 'termin', 'termina', 'termina')} u tom vremenu` : 'Svi termini su riješeni'}</T>
                {ask ? <T cls="mt-0.5 text-sm text-slate-400">{ask.label}{targets ? ` · ${nameOf(ask.who)}` : ''}</T> : null}
              </V>
              {found.length ? <V cls="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3"><T cls="text-xs leading-relaxed text-amber-200">Novi klijenti neće moći zakazati, ali ovi termini ostaju dok ih ne riješite.{onAction ? '' : ' Za pomjeranje ili otkazivanje javite vlasniku.'}</T></V> : null}
              {found.map((r) => {
                const d = String(r.reservation_date);
                return (
                  <V key={r.id} cls="gap-2 rounded-xl border border-white/10 p-3">
                    <T cls="text-sm font-bold text-white">{r.customer_name || 'Klijent'}</T>
                    <T cls="text-xs text-slate-400">{dayText(d.slice(0, 10))} u {d.slice(11, 16)} · {r.service_name || 'Usluga'}</T>
                    {moving === r.id ? (
                      <V cls="gap-2">
                        <V cls="flex-row items-center gap-2"><V cls="flex-1"><DateField value={mDate} min={today} onChange={setMDate} cls={FIELD} /></V><TimeSelect label="Vrijeme" value={mTime} onChange={setMTime} /></V>
                        <V cls="flex-row gap-2">
                          <P disabled={!mDate || !mTime} onPress={() => { void onAction?.(r.id, 'reschedule', `${mDate}T${mTime}`); setMoving(''); }} cls={`min-h-10 flex-1 items-center justify-center rounded-lg bg-blue-500 ${!mDate || !mTime ? 'opacity-40' : ''}`}><T cls="text-xs font-semibold text-white">Sačuvaj</T></P>
                          <P onPress={() => setMoving('')} cls="min-h-10 flex-1 items-center justify-center rounded-lg border border-white/10"><T cls="text-xs font-semibold text-slate-300">Odustani</T></P>
                        </V>
                      </V>
                    ) : (
                      <V cls="flex-row gap-2">
                        {r.customer_phone ? <P onPress={() => Linking.openURL(`tel:${String(r.customer_phone).replace(/[^\d+]/g, '')}`)} cls="min-h-10 flex-1 items-center justify-center rounded-lg border border-white/10"><T cls="text-xs font-semibold text-white">Pozovi</T></P> : null}
                        {onAction ? <P onPress={() => { setMoving(r.id); setMDate(''); setMTime(d.slice(11, 16)); }} cls="min-h-10 flex-1 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-500/10"><T cls="text-xs font-semibold text-violet-300">Pomjeri</T></P> : null}
                        {onAction ? <P onPress={() => Alert.alert('Otkazati ovaj termin?', 'Klijent će dobiti obavijest.', [{ text: 'Ne', style: 'cancel' }, { text: 'Otkaži', style: 'destructive', onPress: () => { void onAction(r.id, 'cancel'); } }])} cls="min-h-10 flex-1 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10"><T cls="text-xs font-semibold text-red-300">Otkaži</T></P> : null}
                      </V>
                    )}
                  </V>
                );
              })}
              <P disabled={busy} onPress={() => { if (!ask) return; const a = ask; setAsk(null); setMoving(''); void send(a.who, a.change, `Zaključano: ${a.label.replace(/\.$/, '')}.`); }} cls="min-h-12 items-center justify-center rounded-xl bg-blue-500"><T cls="text-sm font-bold text-white">{found.length ? 'Zaključaj, termini ostaju' : 'Zaključaj'}</T></P>
              <P onPress={() => { setAsk(null); setMoving(''); }} cls="items-center py-1"><T cls="text-sm text-slate-500">Odustani</T></P>
            </ScrollView>
          </V>
        </View>
      </SheetModal>
    </V>
  );
}
