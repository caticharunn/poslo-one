import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { P, T, V } from '../ui';
import { SheetModal } from '../motion';
import { useT } from '../lang';
import { joinWaitlist, leaveWaitlist, myWaitlist, type WaitlistEntry } from '../api';
import { sarajevoToday } from '../shared/reservationFlow';

// "Javi mi kad se oslobodi": klijent izabere uslugu (ili bilo koju) i raspon dana; kad neko otkaže ili zahtjev istekne,
// stigne mu obavijest (push, a bez aplikacijskih obavijesti e-mail). Server provjerava sve (datumi, najviše 5 upisa).
const MAX_DAYS = 62;

const TEXT = {
  bs: {
    button: 'Javi mi kad se oslobodi',
    hint: 'Nema termina koji vam odgovara? Dobit ćete obavijest čim neko otkaže.',
    hintStay: 'Zauzeto kad vam treba? Dobit ćete obavijest čim neko otkaže.',
    title: 'Lista čekanja',
    service: 'Usluga',
    unit: 'Smještaj',
    any: 'Bilo koja usluga',
    days: 'Dani (dodirnite prvi pa zadnji dan)',
    from: 'Od', to: 'do',
    pickDays: 'Izaberite dane.',
    save: 'Javi mi',
    saving: 'Spremam...',
    saved: 'Na listi ste. Javit ćemo vam čim se oslobodi termin.',
    mine: 'Na listi čekanja',
    remove: 'Ukloni',
    note: 'Obavijest dobijete samo dok je termin još slobodan. Upis se briše kad zakažete ili kad dani prođu.',
    week: ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'],
  },
  en: {
    button: 'Notify me when a slot opens',
    hint: 'No time that suits you? You will be notified as soon as someone cancels.',
    hintStay: 'Booked when you need it? You will be notified as soon as someone cancels.',
    title: 'Waiting list',
    service: 'Service',
    unit: 'Unit',
    any: 'Any service',
    days: 'Days (tap the first, then the last day)',
    from: 'From', to: 'to',
    pickDays: 'Pick the days.',
    save: 'Notify me',
    saving: 'Saving...',
    saved: 'You are on the list. We will let you know when a slot opens.',
    mine: 'On the waiting list',
    remove: 'Remove',
    note: 'You are notified only while the slot is still free. The entry is removed when you book or when the days pass.',
    week: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
};

const addDays = (iso: string, n: number) => {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
};
const short = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.`;

export default function Waitlist({ slug, services, selected, stay, loggedIn }: {
  slug: string; services: string[]; selected?: string; stay: boolean; loggedIn: boolean;
}) {
  const t = useT(TEXT);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [service, setService] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    if (!loggedIn) { setEntries([]); return; }
    myWaitlist(slug).then(setEntries).catch(() => {});
  }, [slug, loggedIn]);
  useEffect(() => { load(); }, [load]);

  const days = useMemo(() => {
    const today = sarajevoToday();
    return Array.from({ length: MAX_DAYS + 1 }, (_, i) => addDays(today, i));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    if (!loggedIn) { router.push('/prijava'); return; }
    // Apartman: mora se izabrati smještaj (noći se gledaju po jedinici). Ostalo: izabrana usluga ili "Bilo koja".
    setService(selected && services.includes(selected) ? selected : stay && services.length ? services[0] : null);
    setFrom(''); setTo(''); setMsg(''); setErr('');
    setOpen(true);
  };

  const tapDay = (d: string) => {
    setMsg(''); setErr('');
    if (!from || to || d < from) { setFrom(d); setTo(''); return; }
    setTo(d);
  };

  const save = async () => {
    if (!from) { setErr(t.pickDays); return; }
    setBusy(true); setErr(''); setMsg('');
    try {
      await joinWaitlist({ slug, serviceName: service, from, to: to || from });
      setMsg(t.saved);
      load();
      setTimeout(() => setOpen(false), 1400);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setEntries((list) => list.filter((e) => e.id !== id));
    await leaveWaitlist(id).catch(() => {});
    load();
  };

  const end = to || from;
  return (
    <>
      <V cls="space-y-3 rounded-3xl border border-white/10 bg-[#0b0f19] p-5">
        <T cls="text-sm text-gray-400">{stay ? t.hintStay : t.hint}</T>
        {entries.map((e) => (
          <V key={e.id} cls="flex-row items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#030712] px-3 py-2.5">
            <V cls="flex-1">
              <T cls="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">{t.mine}</T>
              <T cls="text-sm font-semibold text-white" numberOfLines={1}>
                {e.date_from === e.date_to ? short(e.date_from) : `${short(e.date_from)} – ${short(e.date_to)}`} · {e.service_name || t.any}
              </T>
            </V>
            <P onPress={() => void remove(e.id)} cls="rounded-lg px-3 py-2" style={{ backgroundColor: 'rgba(239,68,68,0.14)' }}>
              <T cls="text-xs font-bold text-red-300">{t.remove}</T>
            </P>
          </V>
        ))}
        <P onPress={start} cls="items-center rounded-2xl border border-blue-400/40 bg-blue-600/15 py-3.5">
          <T cls="text-sm font-extrabold text-blue-200">{t.button}</T>
        </P>
      </V>

      <SheetModal max="90%" visible={open} onClose={() => setOpen(false)}>
        <View style={{ flexShrink: 1 }}>
          <V cls="rounded-t-[22px] border-t border-white/10 bg-gray-900" style={{ flexShrink: 1 }}>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 12) }}>
              <V cls="gap-3">
                <V cls="h-1 w-10 self-center rounded-full bg-white/20" />
                <T cls="text-lg font-bold text-white">{t.title}</T>
                {services.length ? (
                  <>
                    <T cls="text-xs text-slate-400">{stay ? t.unit : t.service}</T>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {(stay ? services : [null, ...services]).map((s) => {
                        const on = service === s;
                        return (
                          <P key={s ?? '__any'} onPress={() => setService(s)} cls={`rounded-full px-3 py-2 ${on ? 'bg-blue-600' : 'bg-white/[0.06]'}`}>
                            <T cls="text-xs font-semibold text-white">{s ?? t.any}</T>
                          </P>
                        );
                      })}
                    </ScrollView>
                  </>
                ) : null}
                <T cls="text-xs text-slate-400">{t.days}</T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {days.map((d) => {
                    const edge = d === from || d === end;
                    const inside = from && end && d > from && d < end;
                    const wd = new Date(d + 'T12:00:00Z').getUTCDay();
                    return (
                      <P key={d} onPress={() => tapDay(d)} style={{ width: 52 }} cls={`items-center rounded-xl border py-2 ${edge ? 'border-blue-400 bg-blue-600' : inside ? 'border-blue-400/30 bg-blue-600/25' : 'border-white/10 bg-white/[0.04]'}`}>
                        <T cls={`text-[10px] font-semibold ${edge ? 'text-white' : 'text-slate-500'}`}>{t.week[wd]}</T>
                        <T cls={`text-sm font-bold ${edge || inside ? 'text-white' : 'text-slate-300'}`}>{short(d)}</T>
                      </P>
                    );
                  })}
                </ScrollView>
                <T cls="text-sm font-semibold text-white">
                  {from ? (end === from ? short(from) : `${t.from} ${short(from)} ${t.to} ${short(end)}`) : t.pickDays}
                </T>
                <P disabled={busy || !from} onPress={() => void save()} cls={`items-center rounded-xl bg-blue-600 py-3 ${busy || !from ? 'opacity-50' : ''}`}>
                  <T cls="text-sm font-extrabold text-white">{busy ? t.saving : t.save}</T>
                </P>
                <T cls="text-center text-[11px] text-slate-500">{t.note}</T>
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
