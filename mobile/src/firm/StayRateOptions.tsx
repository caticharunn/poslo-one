import React from 'react';
import { P, T, V } from '../ui';
import { useT } from '../lang';
import { stayQuote, type RateOption, type StayRates } from '../shared/stayRates';

// Izbor cijene smještaja (nacrt 2A, 21.12.2026): "Fleksibilno" i "Povoljnije, bez otkazivanja" jedna ispod druge.
// Cijenu na kraju računa server istim pravilima; ovdje je samo prikaz.
const TEXT = {
  bs: {
    title: 'Izaberite cijenu', flex: 'Fleksibilno', nonref: 'Povoljnije', freeUntil: (d: string) => `Besplatno otkazivanje do ${d}`,
    freeAny: 'Otkazivanje prema pravilima firme', noCancel: 'Bez otkazivanja', forNights: (n: number) => `Cijena za ${n} ${n === 1 ? 'noć' : n < 5 ? 'noći' : 'noći'}`,
    long: (n: number, p: number) => `${n}+ noći −${p}%`, payOnSite: 'plaćanje u objektu',
  },
  en: {
    title: 'Choose your price', flex: 'Flexible', nonref: 'Better price', freeUntil: (d: string) => `Free cancellation until ${d}`,
    freeAny: 'Cancellation per the business rules', noCancel: 'Non-refundable', forNights: (n: number) => `Price for ${n} ${n === 1 ? 'night' : 'nights'}`,
    long: (n: number, p: number) => `${n}+ nights −${p}%`, payOnSite: 'pay at the property',
  },
};
const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
const minusDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

export default function StayRateOptions({ base, rates, checkIn, checkOut, option, onOption }: {
  base: number | null; rates: StayRates; checkIn: string; checkOut: string; option: RateOption; onOption: (o: RateOption) => void;
}) {
  const t = useT(TEXT);
  const flex = stayQuote(base, rates, checkIn, checkOut, 'flex');
  if (!flex) return null;
  const nonref = rates.nonrefPct ? stayQuote(base, rates, checkIn, checkOut, 'nonref') : null;
  const today = new Date().toISOString().slice(0, 10);
  const until = rates.flexDays !== undefined ? minusDays(checkIn, rates.flexDays) : '';
  const flexNote = until && until >= today ? t.freeUntil(dm(until)) : t.freeAny;
  const Card = ({ o, title, note, good, total, old }: { o: RateOption; title: string; note: string; good: boolean; total: number; old: number | null }) => {
    const on = option === o || !nonref;
    return (
      <P onPress={() => onOption(o)} disabled={!nonref} cls={`rounded-2xl border p-4 ${on ? 'border-blue-500 bg-blue-500/10' : 'border-white/10 bg-white/[0.02]'}`}>
        <V cls="flex-row items-center justify-between gap-3">
          <T cls="text-base font-extrabold text-white">{title}</T>
          {nonref ? <V cls={`h-5 w-5 items-center justify-center rounded-full border-2 ${on ? 'border-blue-500' : 'border-white/30'}`}>{on ? <V cls="h-2.5 w-2.5 rounded-full bg-blue-500" /> : null}</V> : null}
        </V>
        <V cls="mt-2 flex-row flex-wrap gap-1.5">
          <V cls={`rounded-full px-2.5 py-1 ${good ? 'bg-emerald-500/15' : 'bg-red-500/15'}`}><T cls={`text-[11px] font-bold ${good ? 'text-emerald-300' : 'text-red-300'}`}>{note}</T></V>
          {flex.longPct ? <V cls="rounded-full bg-blue-500/15 px-2.5 py-1"><T cls="text-[11px] font-bold text-blue-300">{t.long((rates.long || []).filter((l) => l.pct === flex.longPct)[0]?.n || 0, flex.longPct)}</T></V> : null}
        </V>
        <V cls="mt-3 flex-row items-end gap-2">
          {old !== null && old > total ? <T cls="text-sm text-red-400 line-through">{km(old)}</T> : null}
          <T cls="text-2xl font-black text-white">{km(total)}</T>
        </V>
        <T cls="mt-0.5 text-xs text-gray-400">{t.forNights(flex.nights.length)} · {t.payOnSite}</T>
      </P>
    );
  };
  return (
    <V cls="gap-2.5">
      <T cls="text-xs font-bold uppercase tracking-widest text-gray-400">{t.title}</T>
      <Card o="flex" title={t.flex} note={flexNote} good total={flex.total} old={flex.longPct ? flex.subtotal : null} />
      {nonref ? <Card o="nonref" title={t.nonref} note={t.noCancel} good={false} total={nonref.total} old={flex.total} /> : null}
    </V>
  );
}
