import React, { useState } from 'react';
import Icon from '../Icon';
import { Input, P, T, V } from '../ui';
import { MAX_LONG, MAX_PERIODS, normalizeRates, type StayRates } from '../shared/stayRates';

// Cijene smještaja (nacrt 1A): petak/subota, periodi, duži boravak, opcije otkazivanja.
// Polja se drže kao tekst; prema gore ide samo provjeren oblik (normalizeRates), isto što server prihvata.

const INPUT = 'mt-1 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';
type Row = { from: string; to: string; price: string; label: string };
type LongRow = { n: string; pct: string };

const toIso = (d: string) => { const m = d.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
const fromIso = (d: string) => { const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
const num = (v: number | undefined) => (v == null ? '' : String(v));

export default function StayRatesEditor({ value, onChange, base }: { value: StayRates; onChange: (r: StayRates) => void; base: string }) {
  const [weekend, setWeekend] = useState(num(value.weekend));
  const [periods, setPeriods] = useState<Row[]>((value.periods || []).map((p) => ({ from: fromIso(p.from), to: fromIso(p.to), price: String(p.price), label: p.label || '' })));
  const [long, setLong] = useState<LongRow[]>((value.long || []).map((l) => ({ n: String(l.n), pct: String(l.pct) })));
  const [flexDays, setFlexDays] = useState(num(value.flexDays));
  const [nonrefPct, setNonrefPct] = useState(num(value.nonrefPct));

  const emit = (next: Partial<{ weekend: string; periods: Row[]; long: LongRow[]; flexDays: string; nonrefPct: string }>) => {
    const s = { weekend, periods, long, flexDays, nonrefPct, ...next };
    onChange(normalizeRates({
      weekend: s.weekend,
      periods: s.periods.map((p) => ({ from: toIso(p.from), to: toIso(p.to), price: p.price, label: p.label })),
      long: s.long.map((l) => ({ n: l.n, pct: l.pct })),
      flexDays: s.flexDays === '' ? undefined : s.flexDays,
      nonrefPct: s.nonrefPct === '' ? undefined : s.nonrefPct,
    }));
  };
  const setP = (i: number, patch: Partial<Row>) => { const n = periods.map((p, j) => (j === i ? { ...p, ...patch } : p)); setPeriods(n); emit({ periods: n }); };
  const setL = (i: number, patch: Partial<LongRow>) => { const n = long.map((p, j) => (j === i ? { ...p, ...patch } : p)); setLong(n); emit({ long: n }); };
  const badDate = (d: string) => d.trim() !== '' && !toIso(d);

  return (
    <V cls="gap-3 rounded-xl border border-white/10 p-3">
      <T cls="text-sm font-semibold text-white">Cijene po noći</T>
      <T cls="text-[11px] text-slate-500">Osnovna cijena je cijena upisana iznad{base ? ` (${base} KM)` : ''}. Sve ostalo je neobavezno.</T>

      <V><T cls="text-xs font-medium text-slate-300">Petak i subota (KM po noći)</T>
        <Input cls={INPUT} keyboardType="decimal-pad" placeholder="kao osnovna" value={weekend} onChangeText={(v) => { setWeekend(v); emit({ weekend: v }); }} /></V>

      <V cls="gap-2">
        <T cls="text-xs font-medium text-slate-300">Periodi (sezona, praznici)</T>
        {periods.map((p, i) => (
          <V key={i} cls="gap-2 rounded-lg border border-white/10 p-2">
            <V cls="flex-row gap-2">
              <V cls="flex-1"><T cls="text-[11px] text-slate-400">Od</T><Input cls={INPUT} placeholder="15.07.2027" keyboardType="numbers-and-punctuation" value={p.from} onChangeText={(v) => setP(i, { from: v })} /></V>
              <V cls="flex-1"><T cls="text-[11px] text-slate-400">Do</T><Input cls={INPUT} placeholder="31.08.2027" keyboardType="numbers-and-punctuation" value={p.to} onChangeText={(v) => setP(i, { to: v })} /></V>
            </V>
            <V cls="flex-row gap-2">
              <V cls="flex-1"><T cls="text-[11px] text-slate-400">KM po noći</T><Input cls={INPUT} keyboardType="decimal-pad" value={p.price} onChangeText={(v) => setP(i, { price: v })} /></V>
              <V cls="flex-1"><T cls="text-[11px] text-slate-400">Naziv</T><Input cls={INPUT} maxLength={30} placeholder="Ljeto" value={p.label} onChangeText={(v) => setP(i, { label: v })} /></V>
            </V>
            {badDate(p.from) || badDate(p.to) ? <T cls="text-[11px] text-amber-400">Datum upišite kao 15.07.2027</T> : null}
            <P onPress={() => { const n = periods.filter((_, j) => j !== i); setPeriods(n); emit({ periods: n }); }} cls="self-start py-1"><T cls="text-xs text-red-400">Ukloni period</T></P>
          </V>
        ))}
        {periods.length < MAX_PERIODS ? (
          <P onPress={() => setPeriods([...periods, { from: '', to: '', price: '', label: '' }])} cls="flex-row items-center gap-1.5 self-start rounded-lg border border-white/10 px-3 py-2">
            <Icon name="plus" size={14} color="#94a3b8" /><T cls="text-xs text-slate-200">Dodaj period</T>
          </P>
        ) : null}
      </V>

      <V cls="gap-2">
        <T cls="text-xs font-medium text-slate-300">Popust za duži boravak</T>
        {long.map((l, i) => (
          <V key={i} cls="flex-row items-end gap-2">
            <V cls="flex-1"><T cls="text-[11px] text-slate-400">Od noći</T><Input cls={INPUT} keyboardType="number-pad" placeholder="7" value={l.n} onChangeText={(v) => setL(i, { n: v })} /></V>
            <V cls="flex-1"><T cls="text-[11px] text-slate-400">Popust %</T><Input cls={INPUT} keyboardType="number-pad" placeholder="10" value={l.pct} onChangeText={(v) => setL(i, { pct: v })} /></V>
            <P onPress={() => { const n = long.filter((_, j) => j !== i); setLong(n); emit({ long: n }); }} cls="min-h-10 justify-center px-2"><T cls="text-xs text-red-400">Ukloni</T></P>
          </V>
        ))}
        {long.length < MAX_LONG ? (
          <P onPress={() => setLong([...long, { n: '', pct: '' }])} cls="flex-row items-center gap-1.5 self-start rounded-lg border border-white/10 px-3 py-2">
            <Icon name="plus" size={14} color="#94a3b8" /><T cls="text-xs text-slate-200">Dodaj popust</T>
          </P>
        ) : null}
      </V>

      <V><T cls="text-xs font-medium text-slate-300">Besplatno otkazivanje do (dana prije dolaska)</T>
        <Input cls={INPUT} keyboardType="number-pad" placeholder="npr. 3" value={flexDays} onChangeText={(v) => { setFlexDays(v); emit({ flexDays: v }); }} /></V>
      <V><T cls="text-xs font-medium text-slate-300">Povoljnije bez otkazivanja (popust %)</T>
        <Input cls={INPUT} keyboardType="number-pad" placeholder="prazno = nema te opcije" value={nonrefPct} onChangeText={(v) => { setNonrefPct(v); emit({ nonrefPct: v }); }} />
        <T cls="mt-1 text-[11px] text-slate-500">Gost tada plaća manje, ali rezervaciju ne može otkazati.</T></V>
    </V>
  );
}
