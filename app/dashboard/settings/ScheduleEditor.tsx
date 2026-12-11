'use client';

import { useState, type ReactNode } from 'react';
import Icon from '../_components/icons';
import { DAY_NAMES, DAY_SHORT, SLOT_STEPS, WEEK_ORDER, dayKey, fromMin, slotAllowed, slotStep, slotsFor, toMin, weekdayOf, type DayKey, type Schedule } from '../../../utils/schedule';

const chip = 'inline-flex items-center gap-1.5 rounded-full border py-1 pl-3 pr-1 text-xs font-medium';
const addBtn = 'min-h-11 rounded-[calc(var(--po-radius)*0.6)] border border-blue-500/40 px-4 text-sm font-semibold text-blue-300 transition hover:bg-blue-500/10 disabled:opacity-40';

const prettyDate = (key: string) => key.split('-').reverse().join('.') + '.';
const validRange = (a: string, b: string) => toMin(a) !== null && toMin(b) !== null && (toMin(b) as number) > (toMin(a) as number);

// Kratak opis dana: "Pon–Pet", "Pon, Sri, Pet", "Svaki dan".
export function daysLabel(days: DayKey[]) {
  if (days.length === 7) return 'Svaki dan';
  const idx = days.map((d) => WEEK_ORDER.indexOf(d)).sort((a, b) => a - b);
  const consecutive = idx.length > 2 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (consecutive) return `${DAY_SHORT[WEEK_ORDER[idx[0]]]}–${DAY_SHORT[WEEK_ORDER[idx[idx.length - 1]]]}`;
  return idx.map((i) => DAY_SHORT[WEEK_ORDER[i]]).join(', ');
}

function RemoveBtn({ label, onClick, tone }: { label: string; onClick: () => void; tone: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={`flex h-5 w-5 items-center justify-center rounded-full ${tone}`}>
      <Icon name="close" className="h-3 w-3" />
    </button>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const codeOf = (d: DayKey) => d.charAt(0).toUpperCase() + d.slice(1); // 'pon' -> 'Pon' (kako se čuva u work_days)

// Kratak izbor vremena (svakih 15 min), da stane u red s danom i na mobitelu.
function TimeSelect({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  const v = value.slice(0, 5);
  const list = v && !TIMES.includes(v) ? [...TIMES, v].sort() : TIMES;
  return (
    <select
      aria-label={label}
      value={v}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-[4.9rem] cursor-pointer rounded-lg border border-transparent bg-white/[0.06] px-2 text-center text-[13px] font-semibold tabular-nums text-white outline-none transition focus:border-blue-500 disabled:cursor-default"
    >
      {list.map((t) => <option key={t} value={t}>{t}</option>)}
    </select>
  );
}

// Radno vrijeme: jedan red po danu. Prekidač pali/gasi dan; sati u redu važe samo za taj dan.
// Dan koji ima svoje sate je istaknut i može se vratiti na uobičajeno vrijeme.
export function WorkWeek({
  workDays, setWorkDays, workStart, workEnd, setWorkHours, schedule, setSchedule,
}: {
  workDays: string[];
  setWorkDays: (days: string[]) => void;
  workStart: string;
  workEnd: string;
  setWorkHours: (start: string, end: string) => void;
  schedule: Schedule;
  setSchedule: (fn: (s: Schedule) => Schedule) => void;
}) {
  const start = workStart.slice(0, 5) || '08:00';
  const end = workEnd.slice(0, 5) || '17:00';
  const active = new Set(workDays.length ? workDays.map(dayKey).filter((d): d is DayKey => Boolean(d)) : WEEK_ORDER.slice(0, 6));
  const hours = schedule.hours || {};

  const toggle = (d: DayKey) => {
    const next = new Set(active);
    if (next.has(d)) next.delete(d); else next.add(d);
    if (next.size === 0) return; // bar jedan radni dan
    setWorkDays(WEEK_ORDER.filter((x) => next.has(x)).map(codeOf));
  };
  const setDay = (d: DayKey, span: { start: string; end: string } | null) =>
    setSchedule((s) => {
      const next = { ...(s.hours || {}) };
      if (span && !(span.start === start && span.end === end)) next[d] = span;
      else delete next[d];
      return { ...s, hours: next };
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2.5">
        <span className="text-[13px] font-semibold text-slate-200">Uobičajeno radno vrijeme</span>
        <span className="flex items-center gap-1.5">
          <TimeSelect label="Uobičajeno od" value={start} onChange={(v) => setWorkHours(v, end)} />
          <span className="text-slate-500">–</span>
          <TimeSelect label="Uobičajeno do" value={end} onChange={(v) => setWorkHours(start, v)} />
        </span>
      </div>
      <div className="space-y-1">
        {WEEK_ORDER.map((d) => {
          const on = active.has(d);
          const own = hours[d];
          const span = own || { start, end };
          return (
            <div key={d} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5 transition ${on ? (own ? 'bg-blue-500/[0.08]' : 'bg-white/[0.025]') : 'bg-transparent'}`}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${DAY_NAMES[d]}: ${on ? 'radi' : 'ne radi'}`}
                onClick={() => toggle(d)}
                className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-blue-500' : 'bg-white/[0.12]'}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
              </button>
              <span className={`min-w-0 flex-1 text-sm font-semibold ${on ? 'text-white' : 'text-slate-500'}`}>
                {DAY_NAMES[d]}
                {on && own && (
                  <button type="button" onClick={() => setDay(d, null)} className="ml-2 align-middle text-[11px] font-medium text-blue-300 hover:underline">
                    kao ostali
                  </button>
                )}
              </span>
              {on ? (
                <span className="flex items-center gap-1.5">
                  <TimeSelect label={`${DAY_NAMES[d]} od`} value={span.start} onChange={(v) => setDay(d, { start: v, end: span.end })} />
                  <span className="text-slate-500">–</span>
                  <TimeSelect label={`${DAY_NAMES[d]} do`} value={span.end} onChange={(v) => setDay(d, { start: span.start, end: v })} />
                </span>
              ) : (
                <span className="text-[13px] font-medium text-slate-500">Ne radi</span>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Promijenite sate u redu i taj dan dobije svoje radno vrijeme (npr. subota kraće).</p>
    </div>
  );
}

// Pauze tokom dana (npr. 13–14 svaki radni dan).
export function Breaks({ schedule, setSchedule, workDays }: { schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; workDays: string[] }) {
  const ordered = WEEK_ORDER.filter((d) => (workDays.length ? workDays.map(dayKey) : WEEK_ORDER.slice(0, 6)).includes(d));
  const [bStart, setBStart] = useState('13:00');
  const [bEnd, setBEnd] = useState('14:00');
  const [bDays, setBDays] = useState<DayKey[]>([]);
  const breakDays = bDays.length ? bDays : ordered;
  const breaks = schedule.breaks || [];
  return (
    <div>
      <p className="text-[13px] font-semibold text-slate-200">Pauza tokom dana</p>
      <p className="mt-0.5 text-[11px] text-slate-500">U pauzi niko ne može zakazati, a ni termin koji bi upao u nju.</p>
      {breaks.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {breaks.map((b, i) => (
            <span key={`${b.start}-${b.end}-${i}`} className={`${chip} border-blue-500/30 bg-blue-500/10 text-blue-100`}>
              {b.start}–{b.end} · {daysLabel(b.days)}
              <RemoveBtn label={`Ukloni pauzu ${b.start}–${b.end}`} tone="text-blue-300 hover:bg-blue-500/20" onClick={() => setSchedule((s) => ({ ...s, breaks: (s.breaks || []).filter((_, j) => j !== i) }))} />
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 rounded-xl bg-white/[0.03] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <TimeSelect label="Pauza od" value={bStart} onChange={setBStart} />
          <span className="text-slate-500">–</span>
          <TimeSelect label="Pauza do" value={bEnd} onChange={setBEnd} />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {ordered.map((d) => {
            const on = breakDays.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setBDays(on ? breakDays.filter((x) => x !== d) : [...breakDays, d])}
                className={`h-8 min-w-11 rounded-full px-3 text-xs font-semibold transition ${on ? 'bg-blue-500 text-white' : 'bg-white/[0.06] text-slate-400'}`}
              >
                {DAY_SHORT[d]}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={!validRange(bStart, bEnd) || breakDays.length === 0}
          onClick={() => {
            setSchedule((s) => ({ ...s, breaks: [...(s.breaks || []), { days: WEEK_ORDER.filter((d) => breakDays.includes(d)), start: bStart, end: bEnd }] }));
            setBDays([]);
          }}
          className={`${addBtn} mt-3 w-full`}
        >
          Dodaj pauzu
        </button>
      </div>
    </div>
  );
}

// Zaključavanje samo dijela jednog dana (npr. srijeda 9–11).
export function PartDayBlocks({
  schedule,
  setSchedule,
  DateField,
  inputClass,
}: {
  schedule: Schedule;
  setSchedule: (fn: (s: Schedule) => Schedule) => void;
  DateField: (p: { value: string; onChange: (v: string) => void; min?: string; className: string }) => ReactNode;
  inputClass: string;
}) {
  const [date, setDate] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('11:00');
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const blocks = (schedule.blocks || []).filter((b) => b.date >= todayKey);

  return (
    <div className="space-y-3">
      <p className="text-[13px] font-semibold text-slate-200">Zaključaj samo dio dana</p>
      <p className="-mt-2 text-[11px] text-slate-500">Npr. imate obavezu od 9 do 11: ostatak dana klijenti i dalje mogu zakazati.</p>
      <label className="block text-xs font-medium text-slate-300">
        Datum
        <DateField value={date} min={todayKey} onChange={setDate} className={inputClass} />
      </label>
      <div className="flex items-center gap-1.5">
        <TimeSelect label="Zaključano od" value={start} onChange={setStart} />
        <span className="text-slate-500">–</span>
        <TimeSelect label="Zaključano do" value={end} onChange={setEnd} />
      </div>
      <button
        type="button"
        disabled={!date || !validRange(start, end)}
        onClick={() => {
          setSchedule((s) => ({ ...s, blocks: [...(s.blocks || []), { date, start, end }].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) }));
          setDate('');
        }}
        className={addBtn}
      >
        Zaključaj sate
      </button>
      {blocks.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {blocks.map((b) => (
            <span key={`${b.date}-${b.start}-${b.end}`} className={`${chip} border-amber-500/30 bg-amber-500/10 text-amber-200`}>
              {prettyDate(b.date)} {b.start}–{b.end}
              <RemoveBtn
                label={`Otključaj ${prettyDate(b.date)} ${b.start}–${b.end}`}
                tone="text-amber-300 hover:bg-amber-500/20"
                onClick={() => setSchedule((s) => ({ ...s, blocks: (s.blocks || []).filter((x) => !(x.date === b.date && x.start === b.start && x.end === b.end)) }))}
              />
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-500/70">Nema zaključanih sati.</p>
      )}
    </div>
  );
}

// Razmak između termina + pregled kako klijent vidi termine (prvi radni dan, s pauzama).
// Primjer s uslugom od 45 min pokazuje da se zauzeti dio briše koliko usluga traje.
export function SlotStepPicker({ schedule, setSchedule, category, workStart, workEnd, workDays }: {
  schedule: Schedule; setSchedule: (fn: (s: Schedule) => Schedule) => void; category: string; workStart: string; workEnd: string; workDays: string[];
}) {
  const current = slotStep(schedule, category);
  const own = typeof schedule.step === 'number';
  const sample = sampleDate(workDays);
  const base = { work_start: workStart, work_end: workEnd };
  const preview = slotsFor(sample, base, schedule, { step: current, duration: current }).filter((t) => slotAllowed(sample, t, current, base, schedule));
  return (
    <div>
      <p className="text-[13px] font-semibold text-slate-200">Razmak između termina</p>
      <p className="mt-0.5 text-[11px] text-slate-500">Koliko često klijent može izabrati početak termina. Trajanje se uzima iz usluge, pa se zauzeti dio briše onoliko koliko usluga traje.</p>
      <div role="radiogroup" aria-label="Razmak između termina" className="mt-3 flex flex-wrap gap-2">
        {SLOT_STEPS.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={current === m}
            onClick={() => setSchedule((s) => ({ ...s, step: m }))}
            className={`min-h-9 rounded-lg border px-3 text-xs font-semibold ${current === m ? 'border-blue-500 bg-blue-500/15 text-blue-100' : 'border-white/10 text-slate-300 hover:border-white/20'}`}>
            {m} min
          </button>
        ))}
      </div>
      {!own && <p className="mt-2 text-[11px] text-slate-500">Sada važi početni razmak za vašu djelatnost ({current} min).</p>}
      <div className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.03] p-3">
        <p className="text-[11px] font-semibold text-slate-400">Ovako klijent vidi slobodne termine ({DAY_NAMES[weekdayOf(sample) || 'pon']}):</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {preview.slice(0, 24).map((t) => <span key={t} className="rounded-md border border-white/10 bg-[#030712] px-2 py-1 text-[11px] font-semibold text-slate-200">{t}</span>)}
          {preview.length > 24 && <span className="px-1 py-1 text-[11px] text-slate-500">+{preview.length - 24}</span>}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Primjer: ako neko zakaže uslugu od 45 min u {preview[0] || '08:00'}, sljedeći slobodni početak je u {fromMin((toMin(preview[0] || '08:00') || 480) + Math.ceil(45 / current) * current)}.</p>
      </div>
    </div>
  );
}

// Prvi sljedeći radni dan (za pregled termina).
function sampleDate(workDays: string[]) {
  const keys: (DayKey | null)[] = workDays.length ? workDays.map(dayKey).filter(Boolean) : WEEK_ORDER.slice(0, 6);
  const d = new Date();
  for (let i = 1; i <= 7; i++) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    const iso = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (keys.includes(weekdayOf(iso))) return iso;
  }
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
