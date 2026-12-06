'use client';

import { useState, type ReactNode } from 'react';
import Icon from '../_components/icons';
import TimeInput24 from '../_components/TimeInput24';
import { DAY_NAMES, DAY_SHORT, WEEK_ORDER, dayKey, toMin, type DayKey, type Schedule } from '../../../utils/schedule';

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

// Radno vrijeme po danima i pauze tokom dana (npr. 13–14). Dio sekcije radnog vremena.
export function DayHoursAndBreaks({
  schedule,
  setSchedule,
  workDays,
  workStart,
  workEnd,
  inputClass,
}: {
  schedule: Schedule;
  setSchedule: (fn: (s: Schedule) => Schedule) => void;
  workDays: string[];
  workStart: string;
  workEnd: string;
  inputClass: string;
}) {
  const activeDays = (workDays.length ? workDays.map(dayKey).filter((d): d is DayKey => Boolean(d)) : WEEK_ORDER.slice(0, 6));
  const ordered = WEEK_ORDER.filter((d) => activeDays.includes(d));
  const [bStart, setBStart] = useState('13:00');
  const [bEnd, setBEnd] = useState('14:00');
  const [bDays, setBDays] = useState<DayKey[]>([]);
  const breakDays = bDays.length ? bDays : ordered;
  const breaks = schedule.breaks || [];
  const hours = schedule.hours || {};

  const setDayHours = (d: DayKey, span: { start: string; end: string } | null) =>
    setSchedule((s) => {
      const next = { ...(s.hours || {}) };
      if (span) next[d] = span;
      else delete next[d];
      return { ...s, hours: next };
    });

  return (
    <div className="space-y-6 sm:col-span-2">
      <div>
        <p className="text-xs font-medium text-slate-300">Drugačije radno vrijeme po danima</p>
        <p className="mt-0.5 text-[11px] text-slate-500">Npr. subotom kraće. Dani bez kvačice rade {workStart.slice(0, 5) || '08:00'}–{workEnd.slice(0, 5) || '17:00'}.</p>
        <div className="mt-3 space-y-2">
          {ordered.map((d) => {
            const own = hours[d];
            return (
              <div key={d} className="rounded-[calc(var(--po-radius)*0.6)] border border-white/[0.07] bg-white/[0.02] p-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-200">
                  <input
                    type="checkbox"
                    className="accent-blue-500"
                    checked={Boolean(own)}
                    onChange={(e) => setDayHours(d, e.target.checked ? { start: workStart.slice(0, 5) || '08:00', end: workEnd.slice(0, 5) || '16:00' } : null)}
                  />
                  {DAY_NAMES[d]}
                  {own && <span className="ml-auto text-xs font-medium text-blue-300">{own.start}–{own.end}</span>}
                </label>
                {own && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <TimeInput24 label={`${DAY_NAMES[d]} od`} value={own.start} onChange={(v) => setDayHours(d, { ...own, start: v })} />
                    <TimeInput24 label={`${DAY_NAMES[d]} do`} value={own.end} onChange={(v) => setDayHours(d, { ...own, end: v })} />
                  </div>
                )}
                {own && !validRange(own.start, own.end) && <p className="mt-2 text-[11px] text-red-300">Kraj mora biti poslije početka (inače se ne čuva).</p>}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-300">Pauza tokom dana</p>
        <p className="mt-0.5 text-[11px] text-slate-500">U pauzi niko ne može zakazati, a ni termin koji bi upao u nju.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <TimeInput24 label="Pauza od" value={bStart} onChange={setBStart} />
          <TimeInput24 label="Pauza do" value={bEnd} onChange={setBEnd} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ordered.map((d) => {
            const on = breakDays.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setBDays(on ? breakDays.filter((x) => x !== d) : [...breakDays, d])}
                className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition ${on ? 'border-blue-500/60 bg-blue-500/15 text-blue-200' : 'border-gray-700 text-slate-400'}`}
              >
                {DAY_SHORT[d]}
              </button>
            );
          })}
          <button
            type="button"
            disabled={!validRange(bStart, bEnd) || breakDays.length === 0}
            onClick={() => {
              setSchedule((s) => ({ ...s, breaks: [...(s.breaks || []), { days: WEEK_ORDER.filter((d) => breakDays.includes(d)), start: bStart, end: bEnd }] }));
              setBDays([]);
            }}
            className={`${addBtn} ml-auto`}
          >
            Dodaj pauzu
          </button>
        </div>
        {breaks.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {breaks.map((b, i) => (
              <span key={`${b.start}-${b.end}-${i}`} className={`${chip} border-blue-500/30 bg-blue-500/10 text-blue-100`}>
                {b.start}–{b.end} · {daysLabel(b.days)}
                <RemoveBtn label={`Ukloni pauzu ${b.start}–${b.end}`} tone="text-blue-300 hover:bg-blue-500/20" onClick={() => setSchedule((s) => ({ ...s, breaks: (s.breaks || []).filter((_, j) => j !== i) }))} />
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500">Nema pauza.</p>
        )}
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
    <div className="space-y-3 border-t border-white/[0.06] pt-5">
      <p className="text-xs font-medium text-slate-300">Zaključaj samo dio dana</p>
      <p className="-mt-2 text-[11px] text-slate-500">Npr. imate obavezu od 9 do 11: ostatak dana klijenti i dalje mogu zakazati.</p>
      <label className="block text-xs font-medium text-slate-300">
        Datum
        <DateField value={date} min={todayKey} onChange={setDate} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <TimeInput24 label="Zaključano od" value={start} onChange={setStart} />
        <TimeInput24 label="Zaključano do" value={end} onChange={setEnd} />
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
        <p className="text-xs text-slate-500">Nema zaključanih sati.</p>
      )}
    </div>
  );
}
