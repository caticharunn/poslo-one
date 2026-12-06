'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from './icons';
import BookingLinkCard from './BookingLinkCard';
import OccupancyGrid from './OccupancyGrid';
import { useBusiness } from '../_lib/business-context';
import { setPref } from '../_lib/prefs';
import { useStayData } from '../_lib/useStayData';
import { dayKey, stayRange, stayStats, type StayRes } from '../../../utils/stayStats';
import { CHECK_OUT_TIME, checkInTime } from '../../../utils/stay';

const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'];
const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]';
const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const pretty = (k: string) => `${Number(k.slice(8, 10))}.${Number(k.slice(5, 7))}.`;

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Dobro jutro' : h < 18 ? 'Dobar dan' : 'Dobro veče';
}

function GuestRow({ r, tag, tone }: { r: StayRes; tag: string; tone: string }) {
  const range = stayRange(r);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${tone}`}>{tag}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{r.customer_name || 'Gost'}</p>
        <p className="truncate text-xs text-slate-400">{r.service_name}{range ? ` · ${range.nights} ${range.nights === 1 ? 'noć' : 'noći'}` : ''}</p>
      </div>
      {r.customer_phone && (
        <a href={`tel:${r.customer_phone}`} aria-label="Nazovi" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-blue-300 hover:bg-white/[0.09]">
          <Icon name="phone" className="h-4 w-4" />
        </a>
      )}
    </li>
  );
}

// Kontrolna ploča za vile i apartmane: dolasci, odlasci, popunjenost i zarada.
export default function StayHome() {
  const { business, ownerName } = useBusiness();
  const { rows, units, error } = useStayData(business.slug);
  const [link, setLink] = useState('');
  const defaultLink = business.slug ? `https://poslo.one/katalog/${business.slug}` : '';
  const linkKey = `poslo-booking-link:${business.id}`;
  useEffect(() => {
    try { setLink(localStorage.getItem(linkKey) || ''); } catch { /* privatni mod */ }
  }, [linkKey]);

  const today = dayKey(new Date());
  const s = useMemo(() => stayStats(rows || [], units, today), [rows, units, today]);
  const loading = rows === null;
  const first = (ownerName || '').trim().split(/\s+/)[0];
  const month = MONTHS[Number(today.slice(5, 7)) - 1];

  const stats = [
    { label: 'Dolasci danas', value: String(s.arrivals.length), hint: s.arrivalsTomorrow.length ? `sutra ${s.arrivalsTomorrow.length}` : 'sutra nema' },
    { label: 'Odlasci danas', value: String(s.departures.length), hint: `odjava do ${CHECK_OUT_TIME}` },
    { label: `Popunjenost (${month})`, value: `${s.occupancy} %`, hint: `trenutno gostiju: ${s.inHouse}` },
    { label: `Zarada (${month})`, value: km(s.revenueMonth), hint: 'boravci s dolaskom ovaj mjesec' },
  ];

  return (
    <div className="dash-stagger mx-auto min-w-0 max-w-7xl space-y-5 pb-12">
      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-4 text-sm text-red-200">{error}</p>}

      <section
        className="theme-dark relative overflow-hidden rounded-[var(--po-radius)] border border-blue-500/20 p-[var(--po-pad)] sm:p-8"
        style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-blue-500) 24%, var(--color-gray-900)), var(--color-gray-900) 62%)' }}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{first ? `${greeting()}, ${first}` : greeting()}</h2>
            <p className="mt-1 text-sm text-slate-400">{business.name}{business.city ? ` · ${business.city}` : ''}</p>
          </div>
          <Link href="/dashboard/kalendar" className="inline-flex min-h-11 items-center gap-2 rounded-[calc(var(--po-radius)*0.8)] bg-blue-500 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-400">
            <Icon name="calendar" className="h-4 w-4" />
            Kalendar zauzetosti
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((x) => (
            <div key={x.label} className="rounded-2xl bg-white/[0.05] p-4">
              <p className="text-xs text-slate-400">{x.label}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-white">{loading ? '–' : x.value}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{loading ? '' : x.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={panel} aria-label="Zauzetost narednih 14 dana">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">Narednih 14 dana</h3>
          <Link href="/dashboard/kalendar" className="text-xs font-semibold text-blue-300 hover:underline">Cijeli kalendar</Link>
        </div>
        {loading ? <div className="h-32 animate-pulse rounded-xl bg-white/[0.03]" /> : (
          <OccupancyGrid rows={rows || []} units={s.units} start={today} days={14} closed={business.closed_dates} today={today} />
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className={panel} aria-label="Danas i sutra">
          <h3 className="mb-1 text-base font-semibold text-white">Danas i sutra</h3>
          {loading ? <div className="h-24 animate-pulse rounded-xl bg-white/[0.03]" /> :
            s.arrivals.length + s.departures.length + s.arrivalsTomorrow.length === 0 ? (
              <p className="mt-2 rounded-xl bg-white/[0.03] p-4 text-sm text-slate-400">Danas i sutra nema dolazaka ni odlazaka.</p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {s.arrivals.map((r, i) => <GuestRow key={`a${i}`} r={r} tag="Dolazak" tone="bg-emerald-500/15 text-emerald-300" />)}
                {s.departures.map((r, i) => <GuestRow key={`d${i}`} r={r} tag="Odlazak" tone="bg-amber-500/15 text-amber-300" />)}
                {s.arrivalsTomorrow.map((r, i) => <GuestRow key={`t${i}`} r={r} tag="Sutra" tone="bg-blue-500/15 text-blue-300" />)}
              </ul>
            )}
          {s.upcoming.length > 0 && (
            <>
              <p className="mt-4 text-xs font-semibold text-slate-400">Sljedeći gosti</p>
              <ul className="mt-1 divide-y divide-white/[0.06]">
                {s.upcoming.slice(0, 4).map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate text-slate-200">{r.customer_name || 'Gost'} · {r.service_name}</span>
                    <span className="shrink-0 tabular-nums text-slate-400">{pretty(r.checkIn)} – {pretty(r.checkOut)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className={panel} aria-label="Prijava i odjava">
          <h3 className="mb-3 text-base font-semibold text-white">Prijava i odjava</h3>
          <div className="divide-y divide-white/[0.06] text-sm">
            <div className="flex justify-between py-2.5"><span className="text-slate-300">Prijava od</span><span className="font-semibold text-white">{checkInTime(business.work_start)}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-slate-300">Odjava do</span><span className="font-semibold text-white">{CHECK_OUT_TIME}</span></div>
            <div className="flex justify-between py-2.5"><span className="text-slate-300">Smještajnih jedinica</span><span className="font-semibold text-white">{s.units.length}</span></div>
          </div>
          <Link href="/dashboard/settings" className="mt-3 inline-flex text-xs font-semibold text-blue-300 hover:underline">Promijeni vrijeme prijave</Link>
        </section>
      </div>

      <div id="link-rezervacije">
        <BookingLinkCard link={link || defaultLink} defaultLink={defaultLink} onSave={(v) => { setLink(v); setPref(linkKey, v); }} />
      </div>
    </div>
  );
}
