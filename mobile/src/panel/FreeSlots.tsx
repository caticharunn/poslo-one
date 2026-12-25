import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input, P, T, V } from '../ui';
import { SheetModal } from '../motion';
import { dashFetch, useBusiness } from './business';
import { useAccent } from './theme';
import { categoryOf } from '../shared/catalog';
import { slotAllowed, slotStep, slotsFor } from '../shared/schedule';
import { durationOf, startMs, statusKind } from '../shared/reservationFlow';
import { serviceMinutes } from '../shared/duration';

// "Slobodni termini": klijent upadne i pita ima li termin. Vlasnik vidi slobodna vremena po danima
// i jednim dodirom zauzme termin (potvrđen odmah; baza i dalje sprečava preklapanje). Klijentu se ništa ne šalje.
export type SlotRes = { id: string; reservation_date: string | null; status: string | null; duration_minutes?: number | null; employee_id?: string | null };
type Svc = { id: string; name: string; duration?: string | null; price?: number | null; price_on_request?: boolean | null; employee_id?: string | null };
type Staff = { id: string; name: string };

const DAYS = 14;
const SHORT = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const LONG = ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'];
const CODES = ['ned', 'pon', 'uto', 'sri', 'cet', 'pet', 'sub'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const norm = (d: string) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3).toLowerCase();

export default function FreeSlots({ reservations, onBooked }: { reservations: SlotRes[]; onBooked: () => void }) {
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const { business } = useBusiness();
  const [open, setOpen] = useState(false);
  const [services, setServices] = useState<Svc[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [serviceId, setServiceId] = useState('');
  const [who, setWho] = useState('');
  const [day, setDay] = useState(iso(new Date()));
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [extra, setExtra] = useState<SlotRes[]>([]);

  useEffect(() => {
    if (!open || services.length) return;
    (async () => {
      const [s, e] = await Promise.all([
        dashFetch('/api/dashboard/services').then((r) => r.json()).catch(() => ({})),
        dashFetch('/api/dashboard/employees').then((r) => r.json()).catch(() => ({})),
      ]);
      const list: Svc[] = Array.isArray(s.services) ? s.services : [];
      setServices(list);
      if (list[0]) setServiceId((cur) => cur || list[0].id);
      if (Array.isArray(e.employees)) setStaff(e.employees.filter((x: { active?: boolean }) => x.active !== false).map((x: Staff) => ({ id: x.id, name: x.name })));
    })().catch(() => {});
  }, [open, services.length]);

  const service = services.find((s) => s.id === serviceId);
  const category = categoryOf(business.category);
  const step = slotStep(business.schedule, category);
  const need = service ? serviceMinutes(service.duration, (service as { details?: unknown }).details, 60) : step;
  const base = { work_start: business.work_start, work_end: business.work_end };
  const workDays = useMemo(() => new Set((business.work_days || []).map(norm)), [business.work_days]);

  // Zauzeto: svi neotkazani termini cijele firme. Server ne dozvoljava dva termina u isto vrijeme ni kod različitih
  // uposlenika, pa se takva vremena ovdje ne nude kao slobodna.
  const taken = useMemo(() => [...reservations, ...extra]
    .filter((r) => !['cancelled', 'expired'].includes(statusKind(r.status)))
    .map((r) => { const s = startMs(r.reservation_date); return s === null ? null : { s, e: s + durationOf(r.duration_minutes) * 60000 }; })
    .filter((x): x is { s: number; e: number } => !!x), [reservations, extra]);

  const freeOn = (date: string) => {
    const d = new Date(`${date}T12:00:00`);
    const isOpen = workDays.size === 0 ? d.getDay() !== 0 : workDays.has(CODES[d.getDay()]);
    if (!isOpen || (business.closed_dates || []).includes(date)) return null;
    const now = Date.now();
    return slotsFor(date, base, business.schedule, { step, duration: need })
      .filter((t) => slotAllowed(date, t, need, base, business.schedule))
      .map((t) => {
        const s = startMs(`${date}T${t}:00`) ?? 0;
        const free = s > now && !taken.some((b) => s < b.e && s + need * 60000 > b.s);
        return { t, free, past: s <= now };
      })
      .filter((x) => !x.past);
  };

  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; }), []);
  const slots = freeOn(day);

  const book = async () => {
    if (!time) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const res = await dashFetch('/api/dashboard/reservations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ service_id: serviceId || undefined, date: day, time, customer_name: name.trim() || undefined, employee_id: who || undefined }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Termin nije moguće zauzeti. Pokušajte ponovo.');
      setExtra((x) => [...x, { id: String(json.id || Math.random()), reservation_date: `${day}T${time}:00`, status: 'Potvrđeno', duration_minutes: need, employee_id: who || null }]);
      setMsg(`Zauzeto: ${time}${name.trim() ? ` · ${name.trim()}` : ''}`);
      setTime(''); setName('');
      onBooked();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Termin nije moguće zauzeti. Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };

  const chip = (on: boolean) => `rounded-full px-3 py-2 ${on ? '' : 'bg-white/[0.06]'}`;
  const d0 = new Date(`${day}T12:00:00`);

  return (
    <>
      <P onPress={() => { setOpen(true); setMsg(''); setErr(''); }} cls="flex-row items-center justify-center rounded-[14px] py-3.5" style={{ backgroundColor: A.b500 }}>
        <T cls="text-[15px] font-extrabold text-white">Slobodni termini</T>
      </P>
      <SheetModal visible={open} onClose={() => setOpen(false)} keyboard>
        <View style={{ maxHeight: '90%' }}>
        <V cls="rounded-t-[22px] border-t border-white/10 bg-gray-900">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 12) }}>
        <V cls="gap-3">
          <V cls="h-1 w-10 self-center rounded-full bg-white/20" />
          <T cls="text-lg font-bold text-white">Slobodni termini</T>
          {services.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {services.map((s) => (
                <P key={s.id} onPress={() => { setServiceId(s.id); setTime(''); }} cls={chip(s.id === serviceId)} style={s.id === serviceId ? { backgroundColor: A.b500 } : undefined}>
                  <T cls="text-xs font-semibold text-white">{s.name}</T>
                </P>
              ))}
            </ScrollView>
          ) : null}
          {staff.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[{ id: '', name: 'Vlasnik' }, ...staff].map((s) => (
                <P key={s.id || 'owner'} onPress={() => { setWho(s.id); setTime(''); }} cls={chip(s.id === who)} style={s.id === who ? { backgroundColor: A.b500 } : undefined}>
                  <T cls="text-xs font-semibold text-white">{s.name.split(' ')[0]}</T>
                </P>
              ))}
            </ScrollView>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {days.map((d) => {
              const k = iso(d);
              const list = freeOn(k);
              const n = list ? list.filter((x) => x.free).length : 0;
              const on = k === day;
              return (
                <P key={k} onPress={() => { setDay(k); setTime(''); }} cls={`w-14 items-center rounded-xl py-2 ${on ? '' : 'bg-white/[0.05]'}`} style={on ? { backgroundColor: A.b500 } : undefined}>
                  <T cls={`text-[11px] ${on ? 'text-white' : 'text-slate-400'}`}>{SHORT[d.getDay()]}</T>
                  <T cls="text-base font-bold text-white">{d.getDate()}</T>
                  <T cls={`text-[9px] ${on ? 'text-white' : list && n > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>{list ? `${n} slob.` : 'zatv.'}</T>
                </P>
              );
            })}
          </ScrollView>
          <T cls="text-xs text-slate-400">{LONG[d0.getDay()]}, {d0.getDate()}.{d0.getMonth() + 1}.{service ? ` · ${service.name} (${need} min)` : ''}</T>
          {slots === null ? (
            <T cls="py-6 text-center text-sm text-slate-400">Taj dan ne radite.</T>
          ) : slots.length === 0 ? (
            <T cls="py-6 text-center text-sm text-slate-400">{day === iso(new Date()) ? 'Za danas više nema termina.' : 'Ova usluga ne stane u radno vrijeme tog dana.'}</T>
          ) : (
            <V cls="gap-2">
            {slots.every((x) => !x.free) ? <T cls="text-center text-xs text-slate-400">Sve je zauzeto za ovu uslugu. Probajte drugi dan ili kraću uslugu.</T> : null}
            <V cls="flex-row flex-wrap" style={{ gap: 6 }}>
              {slots.map((x) => {
                const on = time === x.t;
                return (
                  <P key={x.t} disabled={!x.free} onPress={() => setTime(x.t)} cls="items-center rounded-[10px] border py-2.5"
                    style={{ width: '23.5%', borderColor: on ? A.b500 : x.free ? 'rgba(52,211,153,0.45)' : 'transparent', backgroundColor: on ? A.b500 : x.free ? 'rgba(52,211,153,0.12)' : 'rgba(255,255,255,0.04)' }}>
                    <T cls={`text-[13px] font-bold ${on ? 'text-white' : x.free ? 'text-emerald-300' : 'text-slate-600 line-through'}`}>{x.t}</T>
                  </P>
                );
              })}
            </V>
            </V>
          )}
          {time ? (
            <V cls="gap-2">
              <Input value={name} onChangeText={setName} placeholder="Ime klijenta (nije obavezno)" cls="rounded-lg bg-white/[0.06] px-3 py-2.5 text-base text-white" />
              <P disabled={busy} onPress={() => void book()} cls={`items-center rounded-xl py-3 ${busy ? 'opacity-60' : ''}`} style={{ backgroundColor: A.b500 }}>
                <T cls="text-sm font-extrabold text-white">{busy ? 'Zauzimam...' : `Zauzmi ${time}`}</T>
              </P>
              <T cls="text-center text-[11px] text-slate-500">Termin se odmah zauzme i niko ga više ne može zakazati. Klijentu se ništa ne šalje.</T>
            </V>
          ) : null}
          {msg ? <T cls="text-center text-sm font-semibold text-emerald-400">{msg}</T> : null}
          {err ? <T cls="text-center text-sm text-red-300">{err}</T> : null}
        </V>
        </ScrollView>
        </V>
        </View>
      </SheetModal>
    </>
  );
}
