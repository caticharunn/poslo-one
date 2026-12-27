import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import Image from '../../src/CImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../src/Icon';
import NotifyCard from '../../src/NotifyCard';
import { P, T, V } from '../../src/ui';
import { Item, SheetModal } from '../../src/motion';
import { useLang, useT } from '../../src/lang';
import { useAuth } from '../../src/auth';
import { cancelReservation, ctaOf, getCatalog, readyCatalog, getMyReservations, logoOf, type CatalogBusiness, type MyReservation } from '../../src/api';
import { statusText } from '../../src/shared/bookingText';
import { statusKind } from '../../src/shared/reservationFlow';
import { partnerInitials } from '../../src/shared/partnerLogos';
import { useBarSpace } from '../../src/BottomBar';
import NextBooking from '../../src/NextBooking';

// "Termini": prepisano iz app/termini/page.tsx (aktivni i prošli termini, otkazivanje, prijedlozi).
const TEXT = {
  bs: {
    running: 'U toku', active: 'Aktivni', past: 'Prošli', noActive: 'Nemate aktivnih termina', noPast: 'Još nemate prošlih termina', find: 'Pronađi firmu',
    cancel: 'Otkaži termin', again: 'Zakaži ponovo', loginTitle: 'Prijavite se da vidite svoje termine', login: 'Prijavi se',
    sureTitle: 'Otkazati termin?', sureText: 'Firma dobija obavijest da ste otkazali.', yes: 'Da, otkaži', no: 'Ne',
    cancelled: 'Termin je otkazan.', error: 'Nešto nije u redu. Pokušajte ponovo.', at: 'u', suggest: 'Možda vas zanima', book: { book: 'Zakaži →', stay: 'Rezerviši →', inquiry: 'Pošalji upit →' },
    then: 'Poslije toga',
    loadError: 'Termini nisu učitani. Provjerite internet i pokušajte ponovo.', retry: 'Pokušaj ponovo',
  },
  en: {
    running: 'In progress', active: 'Active', past: 'Past', noActive: 'You have no active bookings', noPast: 'No past bookings yet', find: 'Find a business',
    cancel: 'Cancel booking', again: 'Book again', loginTitle: 'Log in to see your bookings', login: 'Log in',
    sureTitle: 'Cancel this booking?', sureText: 'The business will be notified.', yes: 'Yes, cancel', no: 'No',
    cancelled: 'The booking is cancelled.', error: 'Something went wrong. Please try again.', at: 'at', suggest: 'You might like', book: { book: 'Book →', stay: 'Book →', inquiry: 'Send inquiry →' },
    then: 'After that',
    loadError: 'Bookings were not loaded. Check your internet and try again.', retry: 'Try again',
  },
};

const sortKey = (v: string) => { const [d, t] = (v || '').split('T'); return `${d || ''}T${(t || '00:00').slice(0, 5)}`; };
const nowKey = () => { const n = new Date(); const p = (x: number) => String(x).padStart(2, '0'); return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}T${p(n.getHours())}:${p(n.getMinutes())}`; };
// Kraj termina (početak + trajanje). Termin ili boravak koji upravo traje ostaje među aktivnima.
const endKey = (b: MyReservation) => {
  const s = sortKey(b.reservation_date);
  const at = Date.parse(`${s}:00Z`);
  const min = Number(b.duration_minutes) || 0;
  return Number.isNaN(at) || min <= 0 ? s : new Date(at + min * 60000).toISOString().slice(0, 16);
};
const DAYS = { bs: ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
const MONTHS = { bs: ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const dayLabel = (v: string, lang: 'bs' | 'en') => {
  const [d] = (v || '').split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, dd || 1, 12);
  if (Number.isNaN(date.getTime())) return d;
  return lang === 'en' ? `${DAYS.en[date.getDay()]}, ${dd} ${MONTHS.en[m - 1]}` : `${DAYS.bs[date.getDay()]}, ${dd}. ${MONTHS.bs[m - 1]}`;
};
const timeOf = (v: string) => ((v || '').split('T')[1] || '').slice(0, 5);
const TONE: Record<string, [string, string]> = {
  confirmed: ['bg-emerald-500/15', 'text-emerald-300'], pending: ['bg-amber-500/15', 'text-amber-300'],
  rescheduling: ['bg-violet-500/15', 'text-violet-300'], completed: ['bg-white/10', 'text-slate-300'],
};

// Firme (do 20): sponzorisane prve, zatim po ocjeni i broju recenzija, a među ostalima novije prije starijih.
const suggested = (all: CatalogBusiness[]) => all
  .map((b, i) => ({ b, i }))
  .sort((x, y) => (y.b.sponsored ? 1 : 0) - (x.b.sponsored ? 1 : 0) || (y.b.rating || 0) - (x.b.rating || 0) || (y.b.reviews || 0) - (x.b.reviews || 0) || y.i - x.i)
  .slice(0, 20)
  .map((x) => x.b);

function Suggestions({ title, book }: { title: string; book: Record<'book' | 'stay' | 'inquiry', string> }) {
  const [list, setList] = useState<CatalogBusiness[]>(() => suggested(readyCatalog()));
  useFocusEffect(useCallback(() => {
    getCatalog().then((l) => setList(suggested(l))).catch(() => {});
  }, []));
  if (!list.length) return null;
  return (
    <V cls="mt-12 w-full">
      <T cls="mb-3 text-sm font-bold text-slate-300">{title}</T>
      <V cls="gap-3">
        {list.map((b) => {
          const src = logoOf(b.logo_url, b.slug);
          return (
            <P key={b.slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: b.slug } })} cls="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-gray-900/50 p-3">
              {src ? <Image source={{ uri: src }} resizeMode="contain" style={{ width: 44, height: 44, borderRadius: 16 }} /> : (
                <V cls="h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.06]"><T cls="text-sm font-bold text-slate-200">{partnerInitials(b.name)}</T></V>
              )}
              <V cls="min-w-0 flex-1">
                <T cls="text-sm font-bold text-white" numberOfLines={1}>{b.name}</T>
                <T cls="text-xs text-slate-400" numberOfLines={1}>{b.city}</T>
              </V>
              <T cls="text-xs font-semibold text-blue-300">{book[ctaOf(b)]}</T>
            </P>
          );
        })}
      </V>
    </V>
  );
}

export default function Termini() {
  const barSpace = useBarSpace();
  const { lang } = useLang();
  const t = useT(TEXT);
  const { user, ready } = useAuth();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'active' | 'past'>('active');
  const [items, setItems] = useState<MyReservation[] | null>(null);
  const [confirm, setConfirm] = useState<MyReservation | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (!user) { setItems(null); return; }
    const key = `termini:${user.id}`;
    AsyncStorage.getItem(key).then((v) => { if (v) try { setItems((cur) => cur || JSON.parse(v)); } catch {} }).catch(() => {});
    getMyReservations()
      .then((rows) => { setItems(rows); setFailed(false); AsyncStorage.setItem(key, JSON.stringify(rows)).catch(() => {}); })
      .catch(() => setFailed(true));
  }, [user]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const doCancel = async (b: MyReservation) => {
    setBusy(true); setNotice('');
    try {
      await cancelReservation(b.id);
      setItems((cur) => {
        const next = (cur || []).filter((x) => x.id !== b.id);
        if (user) AsyncStorage.setItem(`termini:${user.id}`, JSON.stringify(next)).catch(() => {});
        return next;
      });
      setNotice(t.cancelled);
    } catch (e) {
      setNotice((e as Error)?.message || t.error);
    } finally {
      setBusy(false); setConfirm(null);
    }
  };

  const key = nowKey();
  const all = items || [];
  const running = (b: MyReservation) => sortKey(b.reservation_date) < key && endKey(b) > key && ['confirmed', 'completed'].includes(statusKind(b.status));
  const isActive = (b: MyReservation) => running(b) || (sortKey(b.reservation_date) >= key && statusKind(b.status) !== 'completed');
  const active = all.filter(isActive).sort((a, b) => sortKey(a.reservation_date).localeCompare(sortKey(b.reservation_date)));
  const past = all.filter((b) => !isActive(b)).sort((a, b) => sortKey(b.reservation_date).localeCompare(sortKey(a.reservation_date)));
  // Najbliži aktivni termin je velika kartica na vrhu (nacrt 3, 26.12.2026), ostali idu ispod nje.
  const next = tab === 'active' ? active[0] : undefined;
  const shown = tab === 'active' ? active : past;

  const empty = (title: string, button: string, go: () => void, suggest?: boolean) => (
    <V cls="mt-16 items-center">
      <V cls="h-16 w-16 items-center justify-center rounded-3xl bg-blue-500/10"><Icon name="calendar" size={32} color="#93c5fd" /></V>
      <T cls="mt-4 text-center font-semibold text-slate-300">{title}</T>
      <P onPress={go} cls="mt-5 rounded-xl bg-blue-600 px-6 py-3"><T cls="text-sm font-bold text-white">{button}</T></P>
      {suggest ? <Suggestions title={t.suggest} book={t.book} /> : null}
    </V>
  );

  return (
    <V cls="flex-1 bg-[#030712]">
      <V cls="flex flex-row border-b border-white/[0.07]">
        {(['active', 'past'] as const).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 14 }}>
            <V cls="flex flex-row items-center">
              <T cls={`text-[15px] font-bold ${tab === k ? 'text-white' : 'text-slate-500'}`}>{k === 'active' ? t.active : t.past}</T>
              {k === 'active' && active.length > 0 ? <V cls="ml-1.5 rounded-full bg-blue-600 px-2 py-0.5"><T cls="text-[11px] text-white">{active.length}</T></V> : null}
            </V>
            <V cls={`absolute bottom-0 left-6 right-6 h-[3px] rounded-full ${tab === k ? 'bg-blue-500' : ''}`} />
          </Pressable>
        ))}
      </V>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: barSpace + 24 }}>
        {notice ? <V cls="mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"><T cls="text-sm text-slate-200">{notice}</T></V> : null}
        {ready && user && tab === 'active' && active.length > 0 ? <V cls="mb-3"><NotifyCard kind="klijent" /></V> : null}
        {!ready ? null : !user ? (
          empty(t.loginTitle, t.login, () => router.push('/prijava'))
        ) : items === null && failed ? (
          empty(t.loadError, t.retry, () => { setFailed(false); load(); })
        ) : items === null ? (
          <V cls="space-y-3">{[0, 1, 2].map((i) => <V key={i} cls="h-28 rounded-3xl bg-white/[0.04]" />)}</V>
        ) : shown.length === 0 ? (
          empty(tab === 'active' ? t.noActive : t.noPast, t.find, () => router.navigate('/'), tab === 'active')
        ) : (
          <V cls="space-y-3">
            {next ? (
              <NextBooking
                key={next.id}
                b={next}
                running={running(next)}
                when={`${dayLabel(next.reservation_date, lang)}${timeOf(next.reservation_date) ? ` ${t.at} ${timeOf(next.reservation_date)}` : ''}`}
                onCancel={() => setConfirm(next)}
              />
            ) : null}
            {next && shown.length > 1 ? <T display cls="mb-1 mt-4 text-lg font-bold text-white">{t.then}</T> : null}
            {(next ? shown.slice(1) : shown).map((b, idx) => {
              const now = running(b);
              const kind = now ? 'confirmed' : statusKind(b.status);
              const tone = TONE[kind] || ['bg-white/10', 'text-slate-300'];
              const logo = logoOf(b.business_logo, b.business_slug);
              return (
                <Item key={b.id} i={idx}><V cls="rounded-3xl border border-white/[0.07] bg-gray-900/60 p-4">
                  <V cls="flex flex-row items-start gap-3">
                    <V cls="h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/[0.06]">
                      {logo ? <Image source={{ uri: logo }} style={{ width: 48, height: 48 }} resizeMode="cover" /> : <Icon name="building" size={24} color="#93c5fd" />}
                    </V>
                    <V cls="min-w-0 flex-1">
                      <T cls="text-xs font-bold uppercase tracking-wider text-blue-300" numberOfLines={1}>{b.business_name}</T>
                      <T cls="mt-0.5 font-bold text-white">{b.service_name}</T>
                      <V cls="mt-1 flex items-center gap-1.5">
                        <Icon name="clock" size={16} color="#94a3b8" />
                        <T cls="text-sm text-slate-300">{dayLabel(b.reservation_date, lang)} {timeOf(b.reservation_date) ? `${t.at} ${timeOf(b.reservation_date)}` : ''}</T>
                      </V>
                    </V>
                    {b.status ? <V cls={`shrink-0 rounded-full px-2.5 py-1 ${tone[0]}`}><T cls={`text-[11px] font-semibold ${tone[1]}`}>{now ? t.running : statusText(b.status, lang)}</T></V> : null}
                  </V>
                  <V cls="mt-3 flex flex-row gap-2">
                    {tab === 'active' && !now ? (
                      <P onPress={() => setConfirm(b)} cls="min-h-10 flex-1 items-center justify-center rounded-xl border border-red-500/25"><T cls="text-sm font-semibold text-red-300">{t.cancel}</T></P>
                    ) : b.business_slug ? (
                      <P onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: b.business_slug } })} cls="min-h-10 flex-1 items-center justify-center rounded-xl bg-white/[0.06]"><T cls="text-sm font-semibold text-white">{t.again}</T></P>
                    ) : null}
                  </V>
                </V></Item>
              );
            })}
          </V>
        )}
      </ScrollView>

      <SheetModal visible={confirm !== null} onClose={() => { if (!busy) setConfirm(null); }}>
          {confirm ? (
            <V cls="w-full rounded-t-3xl border border-white/10 bg-gray-900 p-5" style={{ paddingBottom: Math.max(20, insets.bottom) }}>
              <T display cls="text-lg font-bold text-white">{t.sureTitle}</T>
              <T cls="mt-1 text-sm text-slate-400">{confirm.business_name} · {confirm.service_name} · {dayLabel(confirm.reservation_date, lang)} {timeOf(confirm.reservation_date)}</T>
              <T cls="mt-2 text-sm text-slate-300">{t.sureText}</T>
              <V cls="mt-4 flex flex-row gap-2">
                <P disabled={busy} onPress={() => setConfirm(null)} cls="min-h-11 flex-1 items-center justify-center rounded-xl bg-white/10"><T cls="text-sm font-semibold text-white">{t.no}</T></P>
                <P disabled={busy} onPress={() => doCancel(confirm)} cls={`min-h-11 flex-1 items-center justify-center rounded-xl bg-red-600 ${busy ? 'opacity-50' : ''}`}><T cls="text-sm font-bold text-white">{t.yes}</T></P>
              </V>
            </V>
          ) : null}
      </SheetModal>
    </V>
  );
}
