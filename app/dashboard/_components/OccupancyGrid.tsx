'use client';

import { useMemo, useState } from 'react';
import { addDays, occupancyMap, stayRange, type StayRes } from '../../../utils/stayStats';

const DOW = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const COLORS = ['bg-blue-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500', 'bg-pink-500', 'bg-cyan-500'];
const weekday = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

// Kalendar zauzetosti: red po smještajnoj jedinici, kolona po noći. Zaključani dani su šrafirani.
export default function OccupancyGrid({
  rows,
  units,
  start,
  days,
  closed,
  today,
  onToggleClosed,
}: {
  rows: StayRes[];
  units: string[];
  start: string;
  days: number;
  closed: string[];
  today: string;
  onToggleClosed?: (day: string) => void;
}) {
  const [picked, setPicked] = useState<StayRes | null>(null);
  const occ = useMemo(() => occupancyMap(rows), [rows]);
  const list = units.length ? units : [...occ.keys()];
  const keys = Array.from({ length: days }, (_, i) => addDays(start, i));
  const colorOf = useMemo(() => {
    const ids = new Map<StayRes, string>();
    let n = 0;
    for (const r of rows) ids.set(r, COLORS[n++ % COLORS.length]);
    return ids;
  }, [rows]);
  const closedSet = new Set(closed);
  const range = picked ? stayRange(picked) : null;

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[640px] gap-y-1.5" style={{ gridTemplateColumns: `minmax(7rem,9rem) repeat(${days}, minmax(1.6rem, 1fr))` }}>
          <span />
          {keys.map((k) => {
            const wd = weekday(k);
            const isClosed = closedSet.has(k);
            return (
              <button
                key={k}
                type="button"
                disabled={!onToggleClosed}
                onClick={() => onToggleClosed?.(k)}
                title={onToggleClosed ? (isClosed ? 'Otključaj dan' : 'Zaključaj dan') : undefined}
                className={`flex flex-col items-center rounded-md py-1 text-[11px] leading-tight transition ${k === today ? 'bg-blue-500/15 text-blue-200' : wd === 0 || wd === 6 ? 'text-slate-300' : 'text-slate-400'} ${onToggleClosed ? 'hover:bg-white/[0.06]' : ''}`}
              >
                <span>{DOW[wd]}</span>
                <span className="font-bold">{Number(k.slice(8, 10))}</span>
              </button>
            );
          })}
          {list.length === 0 && <p className="col-span-full py-6 text-center text-sm text-slate-400">Dodajte smještajne jedinice u "Smještajne jedinice".</p>}
          {list.map((unit) => {
            const nights = occ.get(unit);
            return [
              <span key={`${unit}-n`} className="truncate pr-2 text-xs font-semibold text-slate-200" title={unit}>{unit}</span>,
              ...keys.map((k) => {
                const r = nights?.get(k);
                const prev = nights?.get(addDays(k, -1));
                const next = nights?.get(addDays(k, 1));
                if (r) {
                  return (
                    <button
                      key={`${unit}-${k}`}
                      type="button"
                      onClick={() => setPicked(r)}
                      title={`${r.customer_name || 'Gost'}`}
                      className={`h-7 ${colorOf.get(r) || 'bg-blue-500'} ${prev === r ? '' : 'ml-0.5 rounded-l-md'} ${next === r ? '' : 'mr-0.5 rounded-r-md'} opacity-90 hover:opacity-100`}
                    />
                  );
                }
                return (
                  <span
                    key={`${unit}-${k}`}
                    className={`mx-0.5 h-7 rounded-md ${closedSet.has(k) ? 'bg-[repeating-linear-gradient(45deg,rgba(245,158,11,.28)_0_3px,transparent_3px_7px)]' : 'bg-white/[0.04]'}`}
                  />
                );
              }),
            ];
          })}
        </div>
      </div>
      <p className="mt-3 text-[11px] text-slate-400">
        Obojeno: gosti (klik za detalje) · Šrafirano: zaključano{onToggleClosed ? ' · Klik na datum gore zaključava ili otključava cijeli dan' : ''}
      </p>
      {picked && range && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-white/[0.04] p-3 text-sm">
          <span className="font-semibold text-white">{picked.customer_name || 'Gost'}</span>
          <span className="text-slate-300">{picked.service_name}</span>
          <span className="text-slate-300">{range.checkIn.split('-').reverse().join('.')}. – {range.checkOut.split('-').reverse().join('.')}. · {range.nights} {range.nights === 1 ? 'noć' : 'noći'}</span>
          {picked.price && <span className="text-blue-300">{String(picked.price)}</span>}
          {picked.customer_phone && <a href={`tel:${picked.customer_phone}`} className="font-semibold text-blue-300 hover:underline">{picked.customer_phone}</a>}
          <button type="button" onClick={() => setPicked(null)} className="ml-auto text-xs text-slate-400 hover:text-white">Zatvori</button>
        </div>
      )}
    </div>
  );
}
