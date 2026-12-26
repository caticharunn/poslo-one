import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input, P, T, V } from '../ui';
import { SheetModal } from '../motion';
import { cachedJson, dashFetch, useBusiness } from './business';
import { useAccent } from './theme';
import { categoryOf } from '../shared/catalog';
import { slotAllowed, slotStep, slotsFor } from '../shared/schedule';
import { serviceMinutes } from '../shared/duration';
import { useCalendars } from './calendars';
import { OWNER, busyByPerson, durationFor, isOpenOn, rulesFor, wallKey, wallNow } from '../shared/people';

// "Slobodni termini": klijent upadne i pita ima li termin. Vlasnik vidi slobodna vremena po danima
// i jednim dodirom zauzme termin (potvrđen odmah; baza i dalje sprečava preklapanje). Klijentu se ništa ne šalje.
export type SlotRes = { id: string; reservation_date: string | null; status: string | null; duration_minutes?: number | null; employee_id?: string | null };
type Svc = { id: string; name: string; duration?: string | null; price?: number | null; price_on_request?: boolean | null; employee_id?: string | null };
type Staff = { id: string; name: string };

const DAYS = 14;
const SHORT = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
// Aktivni uposlenici iz odgovora servera (ili iz pamćenja telefona).
const activeStaff = (j: any): Staff[] => (Array.isArray(j?.employees) ? j.employees.filter((x: { active?: boolean }) => x.active !== false).map((x: Staff) => ({ id: x.id, name: x.name })) : []);
const LONG = ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function FreeSlots({ reservations, onBooked }: { reservations: SlotRes[]; onBooked: () => void }) {
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const { business } = useBusiness();
  const [open, setOpen] = useState(false);
  // Usluge i uposlenici se učitaju prije otvaranja (prvo iz pamćenja telefona), da prozor odmah bude cijeli:
  // ranije su stizali u već otvoren prozor, pa je poskočio, a brojke slobodnih termina se promijenile.
  const [services, setServices] = useState<Svc[]>(() => {
    const c = cachedJson('/api/dashboard/services');
    return Array.isArray(c?.services) ? c.services : [];
  });
  const [staff, setStaff] = useState<Staff[]>(() => activeStaff(cachedJson('/api/dashboard/employees')));
  const [ready, setReady] = useState(services.length > 0);
  const [serviceId, setServiceId] = useState(() => services[0]?.id || '');
  const [who, setWho] = useState('');
  const [day, setDay] = useState(iso(new Date()));
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [extra, setExtra] = useState<SlotRes[]>([]);

  const loadLists = useCallback(async () => {
    const get = (path: string) => dashFetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [s, e] = await Promise.all([get('/api/dashboard/services'), get('/api/dashboard/employees')]);
    if (Array.isArray(s?.services)) {
      const list: Svc[] = s.services;
      setServices(list);
      setServiceId((cur) => (list.some((x) => x.id === cur) ? cur : list[0]?.id || ''));
    }
    if (Array.isArray(e?.employees)) setStaff(activeStaff(e));
    setReady(true);
  }, []);
  useEffect(() => { void loadLists(); }, [loadLists]);

  const service = services.find((s) => s.id === serviceId);
  const category = categoryOf(business.category);
  const step = slotStep(business.schedule, category);
  // Kalendar po osobi: radno vrijeme, odmor i termini izabrane osobe. Bez uposlenika: jedan kalendar za firmu.
  const { perPerson, firm, members } = useCalendars();
  const whoId = who || OWNER;
  const member = perPerson ? members.find((m) => m.id === whoId) : undefined;
  const minutes = service ? serviceMinutes(service.duration, (service as { details?: unknown }).details, 60) : step;
  const need = member && service ? durationFor(member, { id: service.id, duration: minutes, ownerEmployee: service.employee_id }) : minutes;
  const rules = useMemo(() => (perPerson ? rulesFor(firm || {}, member?.calendar) : rulesFor(business, null)), [perPerson, firm, member, business]);

  // Zauzeto: termini te osobe (server ne dozvoljava dva termina iste osobe u isto vrijeme).
  const taken = useMemo(() => {
    const by = busyByPerson([...reservations, ...extra]);
    return perPerson ? by[whoId] || [] : Object.values(by).flat();
  }, [reservations, extra, perPerson, whoId]);

  const freeOn = (date: string) => {
    if (!isOpenOn(rules, date)) return null;
    const now = wallNow().key;
    return slotsFor(date, rules, rules.schedule, { step, duration: need })
      .filter((t) => slotAllowed(date, t, need, rules, rules.schedule))
      .map((t) => {
        const s = wallKey(`${date}T${t}`) as number;
        return { t, free: !taken.some(([a, b]) => s < b && s + need > a), past: s <= now };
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
      <P onPress={() => { setOpen(true); setMsg(''); setErr(''); if (!services.length) void loadLists(); }} cls="flex-row items-center justify-center rounded-[14px] py-3.5" style={{ backgroundColor: A.b500 }}>
        <T cls="text-[15px] font-extrabold text-[#fffffe]">Slobodni termini</T>
      </P>
      <SheetModal max="90%" visible={open} onClose={() => setOpen(false)} keyboard>
        <View style={{ flexShrink: 1 }}>
        <V cls="rounded-t-[22px] border-t border-white/10 bg-gray-900" style={{ flexShrink: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 12) }}>
        <V cls="gap-3">
          <V cls="h-1 w-10 self-center rounded-full bg-white/20" />
          <T cls="text-lg font-bold text-white">Slobodni termini</T>
          {!ready ? <View style={{ height: 200, justifyContent: 'center' }}><ActivityIndicator color={A.b500} /></View> : <>
          {services.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {services.map((s) => (
                <P key={s.id} onPress={() => { setServiceId(s.id); setTime(''); }} cls={chip(s.id === serviceId)} style={s.id === serviceId ? { backgroundColor: A.b500 } : undefined}>
                  <T cls={`text-xs font-semibold ${s.id === serviceId ? 'text-[#fffffe]' : 'text-white'}`}>{s.name}</T>
                </P>
              ))}
            </ScrollView>
          ) : null}
          {staff.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[{ id: '', name: 'Vlasnik' }, ...staff].map((s) => (
                <P key={s.id || 'owner'} onPress={() => { setWho(s.id); setTime(''); }} cls={chip(s.id === who)} style={s.id === who ? { backgroundColor: A.b500 } : undefined}>
                  <T cls={`text-xs font-semibold ${s.id === who ? 'text-[#fffffe]' : 'text-white'}`}>{s.name.split(' ')[0]}</T>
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
                  <T cls={`text-[11px] ${on ? 'text-[#fffffe]' : 'text-slate-400'}`}>{SHORT[d.getDay()]}</T>
                  <T cls={`text-base font-bold ${on ? 'text-[#fffffe]' : 'text-white'}`}>{d.getDate()}</T>
                  <T cls={`text-[9px] ${on ? 'text-[#fffffe]' : list && n > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>{list ? `${n} slob.` : 'zatv.'}</T>
                </P>
              );
            })}
          </ScrollView>
          <T cls="text-xs text-slate-400">{LONG[d0.getDay()]}, {d0.getDate()}.{d0.getMonth() + 1}.{service ? ` · ${service.name} (${need} min)` : ''}</T>
          {slots === null ? (
            <T cls="py-6 text-center text-sm text-slate-400">{perPerson && whoId !== OWNER ? `${(member?.name || 'Osoba').split(' ')[0]} taj dan ne radi.` : 'Taj dan ne radite.'}</T>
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
                    <T cls={`text-[13px] font-bold ${on ? 'text-[#fffffe]' : x.free ? 'text-emerald-300' : 'text-slate-600 line-through'}`}>{x.t}</T>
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
                <T cls="text-sm font-extrabold text-[#fffffe]">{busy ? 'Zauzimam...' : `Zauzmi ${time}`}</T>
              </P>
              <T cls="text-center text-[11px] text-slate-500">Termin se odmah zauzme i niko ga više ne može zakazati. Klijentu se ništa ne šalje.</T>
            </V>
          ) : null}
          {msg ? <T cls="text-center text-sm font-semibold text-emerald-400">{msg}</T> : null}
          {err ? <T cls="text-center text-sm text-red-300">{err}</T> : null}
          </>}
        </V>
        </ScrollView>
        </V>
        </View>
      </SheetModal>
    </>
  );
}
