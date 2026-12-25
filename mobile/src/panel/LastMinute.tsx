import { count, plural } from '../plural';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input, P, T, V } from '../ui';
import { SheetModal } from '../motion';
import { cachedJson, dashFetch, useBusiness } from './business';
import { useAccent } from './theme';
import { categoryOf } from '../shared/catalog';
import { slotAllowed, slotStep, slotsFor } from '../shared/schedule';
import { durationOf, startMs, statusKind } from '../shared/reservationFlow';
import { serviceMinutes } from '../shared/duration';
import type { SlotRes } from './FreeSlots';
import { sarajevoToday as todayIso } from '../shared/reservationFlow';

// Last minute: vlasnik jednim dugmetom ponudi današnje slobodne termine (popust nije obavezan).
// Obavijest dobijaju pratioci firme i klijenti na listi čekanja za danas, najviše jednom dnevno.
type Svc = { id: string; name: string; duration?: string | null; price?: number | null; price_on_request?: boolean | null; employee_id?: string | null };
type Offer = { id: string; service_id: string; service_name: string; discount_pct: number | null; times: string[]; notified: boolean };

const CODES = ['ned', 'pon', 'uto', 'sri', 'cet', 'pet', 'sub'];
const norm = (d: string) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3).toLowerCase();
const DISCOUNTS = [0, 10, 20, 30];

export default function LastMinute({ reservations }: { reservations: SlotRes[] }) {
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const { business } = useBusiness();
  // Odmah iz keša (bez iskakanja kartice poslije učitavanja); svježe stiže u pozadini.
  const [services, setServices] = useState<Svc[]>(() => {
    const c = cachedJson('/api/dashboard/services');
    return Array.isArray(c?.services) ? c.services : [];
  });
  const [offers, setOffers] = useState<Offer[]>(() => {
    const c = cachedJson('/api/dashboard/last-minute');
    return Array.isArray(c?.offers) ? c.offers : [];
  });
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState(() => services[0]?.id || '');
  const [picked, setPicked] = useState<string[]>([]);
  const [discount, setDiscount] = useState(0);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadOffers = useCallback(() => {
    dashFetch('/api/dashboard/last-minute').then((r) => r.json()).then((j) => { if (Array.isArray(j.offers)) setOffers(j.offers); }).catch(() => {});
  }, []);
  useEffect(() => {
    dashFetch('/api/dashboard/services').then((r) => r.json()).then((s) => {
      const list: Svc[] = Array.isArray(s.services) ? s.services : [];
      setServices(list);
      setServiceId((cur) => cur || list[0]?.id || '');
    }).catch(() => {});
    loadOffers();
  }, [loadOffers]);

  const day = todayIso();
  const category = categoryOf(business.category);
  const step = slotStep(business.schedule, category);
  const base = { work_start: business.work_start, work_end: business.work_end };
  const workDays = useMemo(() => new Set((business.work_days || []).map(norm)), [business.work_days]);

  // Slobodna današnja vremena za uslugu (isto pravilo kao "Slobodni termini").
  const freeToday = useCallback((svc: Svc | undefined) => {
    if (!svc) return [];
    const d = new Date(`${day}T12:00:00`);
    const isOpen = workDays.size === 0 ? d.getDay() !== 0 : workDays.has(CODES[d.getDay()]);
    if (!isOpen || (business.closed_dates || []).includes(day)) return [];
    const need = serviceMinutes(svc.duration, (svc as { details?: unknown }).details, 60);
    const taken = reservations
      .filter((r) => !['cancelled', 'expired'].includes(statusKind(r.status)))
      .map((r) => { const s = startMs(r.reservation_date); return s === null ? null : { s, e: s + durationOf(r.duration_minutes) * 60000 }; })
      .filter((x): x is { s: number; e: number } => !!x);
    const now = Date.now();
    return slotsFor(day, base, business.schedule, { step, duration: need })
      .filter((t) => slotAllowed(day, t, need, base, business.schedule))
      .filter((t) => {
        const s = startMs(`${day}T${t}:00`) ?? 0;
        return s > now && !taken.some((b) => s < b.e && s + need * 60000 > b.s);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, workDays, business, reservations, step]);

  const service = services.find((s) => s.id === serviceId);
  const free = useMemo(() => freeToday(service), [freeToday, service]);
  const totalFree = free.length;
  const live = offers.filter((o) => o.times.length);

  useEffect(() => { setPicked(free); }, [free.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!services.length) return null;
  const pct = custom.trim() ? Number(custom.replace(',', '.')) : discount;
  const pctOk = !custom.trim() || (Number.isInteger(pct) && pct >= 1 && pct <= 90);
  const onRequest = !!service?.price_on_request;
  const oldPrice = Number(service?.price);
  const newPrice = pct && Number.isFinite(oldPrice) && oldPrice > 0 ? Math.round(oldPrice * (100 - pct)) / 100 : null;

  const send = async () => {
    if (!service || !picked.length || !pctOk) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const res = await dashFetch('/api/dashboard/last-minute', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: service.id, times: picked, discount_pct: onRequest || !pct ? null : pct }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Ponuda nije poslana.');
      setMsg(j.alreadyNotified
        ? 'Ponuda je objavljena. Obavijest je danas već poslana, pa se ne šalje ponovo.'
        : j.sent > 0 ? `Ponuda je objavljena i obavijest je poslana (${j.sent}).` : 'Ponuda je objavljena. Još nemate klijenata kojima bi stigla obavijest, ali ponudu svi vide na početnoj.');
      loadOffers();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Ponuda nije poslana.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const res = await dashFetch(`/api/dashboard/last-minute?id=${id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) Alert.alert('Ponuda nije uklonjena', 'Provjerite internet i pokušajte ponovo.');
    loadOffers();
  };

  const toggle = (t: string) => setPicked((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t].sort()));

  return (
    <>
      <V cls="rounded-[18px] border border-white/10 bg-white/[0.03] p-4">
        <T cls="text-[11px] font-bold uppercase tracking-wider text-amber-300">Last minute</T>
        <T cls="mt-1 text-[15px] font-bold text-white">{live.length ? 'Ponuda je aktivna' : totalFree ? `Danas imate ${count(totalFree, 'slobodan termin', 'slobodna termina', 'slobodnih termina')}` : 'Danas nema slobodnih termina'}</T>
        <T cls="mt-0.5 text-xs text-slate-400">{live.length ? 'Klijenti je vide na početnoj i na stranici firme.' : 'Ponudite ih klijentima jednim dodirom. Popust nije obavezan.'}</T>
        {live.map((o) => (
          <V key={o.id} cls="mt-3 flex-row items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2.5">
            <V cls="flex-1">
              <T cls="text-sm font-semibold text-white" numberOfLines={1}>{o.service_name}{o.discount_pct ? ` · -${o.discount_pct}%` : ''}</T>
              <T cls="text-xs text-slate-400" numberOfLines={1}>{o.times.join(', ')}</T>
            </V>
            <P onPress={() => void remove(o.id)} cls="rounded-lg px-3 py-2" style={{ backgroundColor: 'rgba(239,68,68,0.14)' }}><T cls="text-xs font-bold text-red-300">Ukloni</T></P>
          </V>
        ))}
        <P onPress={() => { setOpen(true); setMsg(''); setErr(''); }} cls="mt-3 items-center rounded-xl py-3" style={{ backgroundColor: A.b500 }}>
          <T cls="text-sm font-extrabold text-white">{live.length ? 'Promijeni ili dodaj ponudu' : 'Pošalji last minute ponudu'}</T>
        </P>
      </V>

      <SheetModal visible={open} onClose={() => setOpen(false)} keyboard>
        <View style={{ maxHeight: '90%' }}>
          <V cls="rounded-t-[22px] border-t border-white/10 bg-gray-900">
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 12) }}>
              <V cls="gap-3">
                <V cls="h-1 w-10 self-center rounded-full bg-white/20" />
                <T cls="text-lg font-bold text-white">Last minute za danas</T>
                {services.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {services.map((s) => (
                      <P key={s.id} onPress={() => setServiceId(s.id)} cls={`rounded-full px-3 py-2 ${s.id === serviceId ? '' : 'bg-white/[0.06]'}`} style={s.id === serviceId ? { backgroundColor: A.b500 } : undefined}>
                        <T cls="text-xs font-semibold text-white">{s.name}</T>
                      </P>
                    ))}
                  </ScrollView>
                ) : null}
                {free.length ? (
                  <>
                    <T cls="text-xs text-slate-400">Slobodni termini danas (dodirnite da isključite):</T>
                    <V cls="flex-row flex-wrap" style={{ gap: 6 }}>
                      {free.map((t) => {
                        const on = picked.includes(t);
                        return (
                          <P key={t} onPress={() => toggle(t)} cls="items-center rounded-[10px] border py-2.5"
                            style={{ width: '23.5%', borderColor: on ? A.b500 : 'rgba(255,255,255,0.1)', backgroundColor: on ? A.b500 : 'rgba(255,255,255,0.04)' }}>
                            <T cls={`text-[13px] font-bold ${on ? 'text-white' : 'text-slate-500'}`}>{t}</T>
                          </P>
                        );
                      })}
                    </V>
                  </>
                ) : (
                  <T cls="py-4 text-center text-sm text-slate-400">Za ovu uslugu danas više nema slobodnih termina.</T>
                )}
                {!onRequest ? (
                  <>
                    <T cls="text-xs text-slate-400">Popust (nije obavezan):</T>
                    <V cls="flex-row" style={{ gap: 6 }}>
                      {DISCOUNTS.map((d) => {
                        const on = !custom.trim() && discount === d;
                        return (
                          <P key={d} onPress={() => { setDiscount(d); setCustom(''); }} cls={`flex-1 items-center rounded-[10px] py-2.5 ${on ? '' : 'bg-white/[0.06]'}`} style={on ? { backgroundColor: A.b500 } : undefined}>
                            <T cls="text-[13px] font-bold text-white">{d ? `-${d}%` : 'Bez'}</T>
                          </P>
                        );
                      })}
                    </V>
                    <Input value={custom} onChangeText={(v) => setCustom(v.replace(/[^0-9]/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="Drugi popust u % (npr. 15)" cls="rounded-lg bg-white/[0.06] px-3 py-2.5 text-base text-white" />
                    {!pctOk ? <T cls="text-xs text-red-300">Popust mora biti od 1 do 90 %.</T> : null}
                    {newPrice !== null && pctOk ? <T cls="text-xs text-slate-300">Cijena: {oldPrice} KM → <T cls="font-bold text-white">{newPrice} KM</T></T> : null}
                  </>
                ) : null}
                <P disabled={busy || !picked.length || !pctOk} onPress={() => void send()} cls={`items-center rounded-xl py-3 ${busy || !picked.length || !pctOk ? 'opacity-50' : ''}`} style={{ backgroundColor: A.b500 }}>
                  <T cls="text-sm font-extrabold text-white">{busy ? 'Šaljem...' : `Objavi ${picked.length} ${plural(picked.length, 'termin', 'termina', 'termina')}`}</T>
                </P>
                <T cls="text-center text-[11px] text-slate-500">Ponudu vide svi na početnoj. Obavijest dobijaju vaši dosadašnji klijenti i oni na listi čekanja za danas, najviše jednom dnevno. Važi samo danas.</T>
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
