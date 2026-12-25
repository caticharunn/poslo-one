import React, { useState } from 'react';
import Icon from '../Icon';
import { P, T, V } from '../ui';
import { DateField, TimeSelect } from './pickers';
import { DAY_NAMES, DAY_SHORT, SLOT_STEPS, WEEK_ORDER, dayKey, fromMin, slotAllowed, slotStep, slotsFor, toMin, weekdayOf, type DayKey, type Schedule } from '../shared/schedule';
import { useAccent } from './theme';

// Radno vrijeme, pauze i zaključani sati: prepisano iz app/dashboard/settings/ScheduleEditor.tsx.

const ADD_BTN = 'min-h-11 items-center justify-center rounded-[8px] border border-blue-500/40 px-4';
const prettyDate = (key: string) => key.split('-').reverse().join('.') + '.';
const validRange = (a: string, b: string) => toMin(a) !== null && toMin(b) !== null && (toMin(b) as number) > (toMin(a) as number);

export function daysLabel(days: DayKey[]) {
  if (days.length === 7) return 'Svaki dan';
  const idx = days.map((d) => WEEK_ORDER.indexOf(d)).sort((a, b) => a - b);
  const consecutive = idx.length > 2 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (consecutive) return `${DAY_SHORT[WEEK_ORDER[idx[0]]]}–${DAY_SHORT[WEEK_ORDER[idx[idx.length - 1]]]}`;
  return idx.map((i) => DAY_SHORT[WEEK_ORDER[i]]).join(', ');
}
export function Chip({ text, tone, textTone, x, label, onRemove }: { text: string; tone: string; textTone: string; x: string; label: string; onRemove: () => void }) {
  return (
    <V cls={`flex flex-row items-center gap-1.5 rounded-full border py-1 pl-3 pr-1 ${tone}`}>
      <T cls={`text-xs font-medium ${textTone}`}>{text}</T>
      <P onPress={onRemove} accessibilityLabel={label} cls="h-5 w-5 items-center justify-center rounded-full"><Icon name="close" size={12} color={x} /></P>
    </V>
  );
}
const codeOf = (d: DayKey) => d.charAt(0).toUpperCase() + d.slice(1);

export function WorkWeek({ workDays, setWorkDays, workStart, workEnd, setWorkHours, schedule, setSchedule, disabled }: {
  workDays: string[]; setWorkDays: (days: string[]) => void; workStart: string; workEnd: string; setWorkHours: (s: string, e: string) => void;
  schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; disabled?: boolean;
}) {
  const start = workStart.slice(0, 5) || '08:00';
  const end = workEnd.slice(0, 5) || '17:00';
  const active = new Set(workDays.length ? workDays.map(dayKey).filter((d): d is DayKey => Boolean(d)) : WEEK_ORDER.slice(0, 6));
  const hours = schedule.hours || {};
  const toggle = (d: DayKey) => {
    const next = new Set(active);
    if (next.has(d)) next.delete(d); else next.add(d);
    if (next.size === 0) return;
    setWorkDays(WEEK_ORDER.filter((x) => next.has(x)).map(codeOf));
  };
  const setDay = (d: DayKey, span: { start: string; end: string } | null) => setSchedule((s) => {
    const next = { ...(s.hours || {}) };
    if (span && !(span.start === start && span.end === end)) next[d] = span; else delete next[d];
    return { ...s, hours: next };
  });
  return (
    <V>
      <V cls="mb-3 flex flex-row flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2.5">
        <T cls="text-[13px] font-semibold text-slate-200">Uobičajeno radno vrijeme</T>
        <V cls="flex flex-row items-center gap-1.5">
          <TimeSelect disabled={disabled} label="Uobičajeno od" value={start} onChange={(v) => setWorkHours(v, end)} />
          <T cls="text-slate-500">–</T>
          <TimeSelect disabled={disabled} label="Uobičajeno do" value={end} onChange={(v) => setWorkHours(start, v)} />
        </V>
      </V>
      <V cls="gap-1">
        {WEEK_ORDER.map((d) => {
          const on = active.has(d);
          const own = hours[d];
          const span = own || { start, end };
          return (
            <V key={d} cls={`flex min-h-12 flex-row items-center gap-2 rounded-xl px-2 py-1.5 ${on ? (own ? 'bg-blue-500/[0.08]' : 'bg-white/[0.025]') : ''}`}>
              <P disabled={disabled} onPress={() => toggle(d)} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={`${DAY_NAMES[d]}: ${on ? 'radi' : 'ne radi'}`}
                cls={`h-6 w-10 rounded-full ${on ? 'bg-blue-500' : 'bg-white/[0.12]'}`}>
                <V cls="absolute top-0.5 h-5 w-5 rounded-full bg-white" style={{ left: on ? 18 : 2 }} />
              </P>
              <V cls="min-w-0 flex-1">
                <T cls={`text-[13px] font-semibold ${on ? 'text-white' : 'text-slate-500'}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{DAY_NAMES[d]}</T>
                {on && own ? <T cls="text-[11px] font-medium text-blue-300" onPress={() => !disabled && setDay(d, null)}>kao ostali</T> : null}
              </V>
              {on ? (
                <V cls="flex flex-row items-center gap-1.5">
                  <TimeSelect disabled={disabled} label={`${DAY_NAMES[d]} od`} value={span.start} onChange={(v) => setDay(d, { start: v, end: span.end })} />
                  <T cls="text-slate-500">–</T>
                  <TimeSelect disabled={disabled} label={`${DAY_NAMES[d]} do`} value={span.end} onChange={(v) => setDay(d, { start: span.start, end: v })} />
                </V>
              ) : <T cls="text-[13px] font-medium text-slate-500">Ne radi</T>}
            </V>
          );
        })}
      </V>
      <T cls="mt-2 text-[11px] text-slate-500">Promijenite sate u redu i taj dan dobije svoje radno vrijeme (npr. subota kraće).</T>
    </V>
  );
}

export function Breaks({ schedule, setSchedule, workDays, disabled }: { schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; workDays: string[]; disabled?: boolean }) {
  const A = useAccent();
  const ordered = WEEK_ORDER.filter((d) => (workDays.length ? workDays.map(dayKey) : WEEK_ORDER.slice(0, 6)).includes(d));
  const [bStart, setBStart] = useState('13:00');
  const [bEnd, setBEnd] = useState('14:00');
  const [bDays, setBDays] = useState<DayKey[]>([]);
  const breakDays = bDays.length ? bDays : ordered;
  const breaks = schedule.breaks || [];
  const can = !disabled && validRange(bStart, bEnd) && breakDays.length > 0;
  return (
    <V>
      <T cls="text-[13px] font-semibold text-slate-200">Pauza tokom dana</T>
      <T cls="mt-0.5 text-[11px] text-slate-500">U pauzi niko ne može zakazati. Ne nudi se ni termin koji bi trajao preko nje.</T>
      {breaks.length > 0 ? (
        <V cls="mt-3 flex flex-row flex-wrap gap-2">
          {breaks.map((b, i) => <Chip key={`${b.start}-${b.end}-${i}`} text={`${b.start}–${b.end} · ${daysLabel(b.days)}`} tone="border-blue-500/30 bg-blue-500/10" textTone="text-blue-100" x={A.b300} label={`Ukloni pauzu ${b.start}–${b.end}`} onRemove={() => !disabled && setSchedule((s) => ({ ...s, breaks: (s.breaks || []).filter((_, j) => j !== i) }))} />)}
        </V>
      ) : null}
      <V cls="mt-3 rounded-xl bg-white/[0.03] p-3">
        <V cls="flex flex-row flex-wrap items-center gap-2">
          <TimeSelect disabled={disabled} label="Pauza od" value={bStart} onChange={setBStart} />
          <T cls="text-slate-500">–</T>
          <TimeSelect disabled={disabled} label="Pauza do" value={bEnd} onChange={setBEnd} />
        </V>
        <V cls="mt-2.5 flex flex-row flex-wrap gap-1.5">
          {ordered.map((d) => {
            const on = breakDays.includes(d);
            return <P key={d} disabled={disabled} onPress={() => setBDays(on ? breakDays.filter((x) => x !== d) : [...breakDays, d])} cls={`h-8 min-w-11 items-center justify-center rounded-full px-3 ${on ? 'bg-blue-500' : 'bg-white/[0.06]'}`}><T cls={`text-xs font-semibold ${on ? 'text-white' : 'text-slate-400'}`}>{DAY_SHORT[d]}</T></P>;
          })}
        </V>
        <P disabled={!can} onPress={() => { setSchedule((s) => ({ ...s, breaks: [...(s.breaks || []), { days: WEEK_ORDER.filter((d) => breakDays.includes(d)), start: bStart, end: bEnd }] })); setBDays([]); }} cls={`${ADD_BTN} mt-3 w-full ${can ? '' : 'opacity-40'}`}>
          <T cls="text-sm font-semibold text-blue-300">Dodaj pauzu</T>
        </P>
      </V>
    </V>
  );
}

export function PartDayBlocks({ schedule, setSchedule, inputCls, disabled }: { schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; inputCls: string; disabled?: boolean }) {
  const [date, setDate] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('11:00');
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const blocks = (schedule.blocks || []).filter((b) => b.date >= todayKey);
  const can = !disabled && !!date && validRange(start, end);
  return (
    <V cls="gap-3">
      <V>
        <T cls="text-[13px] font-semibold text-slate-200">Zaključaj samo dio dana</T>
        <T cls="text-[11px] text-slate-500">Npr. imate obavezu od 9 do 11: ostatak dana klijenti i dalje mogu zakazati.</T>
      </V>
      <V><T cls="mb-1.5 text-xs font-medium text-slate-300">Datum</T><DateField value={date} min={todayKey} onChange={setDate} cls={inputCls} /></V>
      <V cls="flex flex-row items-center gap-1.5">
        <TimeSelect disabled={disabled} label="Zaključano od" value={start} onChange={setStart} />
        <T cls="text-slate-500">–</T>
        <TimeSelect disabled={disabled} label="Zaključano do" value={end} onChange={setEnd} />
      </V>
      <P disabled={!can} onPress={() => { setSchedule((s) => ({ ...s, blocks: [...(s.blocks || []), { date, start, end }].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) })); setDate(''); }} cls={`${ADD_BTN} ${can ? '' : 'opacity-40'}`}>
        <T cls="text-sm font-semibold text-blue-300">Zaključaj sate</T>
      </P>
      {blocks.length > 0 ? (
        <V cls="flex flex-row flex-wrap gap-2">
          {blocks.map((b) => <Chip key={`${b.date}-${b.start}-${b.end}`} text={`${prettyDate(b.date)} ${b.start}–${b.end}`} tone="border-amber-500/30 bg-amber-500/10" textTone="text-amber-200" x="#fcd34d" label={`Otključaj ${prettyDate(b.date)} ${b.start}–${b.end}`} onRemove={() => !disabled && setSchedule((s) => ({ ...s, blocks: (s.blocks || []).filter((x) => !(x.date === b.date && x.start === b.start && x.end === b.end)) }))} />)}
        </V>
      ) : <T cls="text-xs text-slate-500/70">Nema zaključanih sati.</T>}
    </V>
  );
}

// Razmak između termina + pregled: prepisano iz app/dashboard/settings/ScheduleEditor.tsx (SlotStepPicker).
export function SlotStepPicker({ schedule, setSchedule, category, workStart, workEnd, workDays, disabled }: {
  schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; category: string; workStart: string; workEnd: string; workDays: string[]; disabled?: boolean;
}) {
  const current = slotStep(schedule, category);
  const own = typeof schedule.step === 'number';
  const sample = sampleDate(workDays);
  const base = { work_start: workStart, work_end: workEnd };
  const preview = slotsFor(sample, base, schedule, { step: current, duration: current }).filter((t) => slotAllowed(sample, t, current, base, schedule));
  const first = preview[0] || '08:00';
  return (
    <V>
      <T cls="text-[13px] font-semibold text-slate-200">Razmak između termina</T>
      <T cls="mt-0.5 text-[11px] text-slate-500">Koliko često klijent može izabrati početak termina. Trajanje se uzima iz usluge, pa se zauzeti dio briše onoliko koliko usluga traje.</T>
      <V cls="mt-3 flex flex-row flex-wrap gap-2">
        {SLOT_STEPS.map((m) => (
          <P key={m} disabled={disabled} onPress={() => setSchedule((s) => ({ ...s, step: m }))} accessibilityRole="radio" accessibilityState={{ selected: current === m }}
            cls={`min-h-9 justify-center rounded-lg border px-3 ${current === m ? 'border-blue-500 bg-blue-500/15' : 'border-white/10'}`}>
            <T cls={`text-xs font-semibold ${current === m ? 'text-blue-100' : 'text-slate-300'}`}>{m} min</T>
          </P>
        ))}
      </V>
      {!own ? <T cls="mt-2 text-[11px] text-slate-500">Sada važi početni razmak za vašu djelatnost ({current} min).</T> : null}
      <V cls="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
        <T cls="text-[11px] font-semibold text-slate-400">Ovako klijent vidi slobodne termine ({DAY_NAMES[weekdayOf(sample) || 'pon']}):</T>
        <V cls="mt-2 flex flex-row flex-wrap gap-1.5">
          {preview.slice(0, 24).map((t) => (
            <V key={t} cls="rounded-md border border-white/10 bg-[#030712] px-2 py-1"><T cls="text-[11px] font-semibold text-slate-200">{t}</T></V>
          ))}
          {preview.length > 24 ? <T cls="px-1 py-1 text-[11px] text-slate-500">+{preview.length - 24}</T> : null}
        </V>
        <T cls="mt-2 text-[11px] text-slate-500">Primjer: ako neko zakaže uslugu od 45 min u {first}, sljedeći slobodni početak je u {fromMin((toMin(first) || 480) + Math.ceil(45 / current) * current)}.</T>
      </V>
    </V>
  );
}

function sampleDate(workDays: string[]) {
  const keys: (DayKey | null)[] = workDays.length ? workDays.map(dayKey).filter(Boolean) : WEEK_ORDER.slice(0, 6);
  const d = new Date();
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  for (let i = 1; i <= 7; i++) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    if (keys.includes(weekdayOf(iso(x)))) return iso(x);
  }
  return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
}
