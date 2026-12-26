import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import Image from '../../src/CImage';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import Icon from '../../src/Icon';
import { Img, Input, P, T, V, LG, useC } from '../../src/ui';
import { FadeIn } from '../../src/motion';
import { useLang, useT } from '../../src/lang';
import { useAuth } from '../../src/auth';
import { ctaOf, getCatalog, lastMinuteOffers, logoOf, ownerSummary, prefetchBusinesses, type CatalogBusiness, type LastMinuteOffer, type OwnerSummary } from '../../src/api';
import { CATALOG_CATEGORIES, categoryBySlug, categoryText } from '../../src/shared/catalog';
import { count } from '../../src/plural';
import { cityCoords, distanceKm } from '../../src/shared/bihCities';
import { partnerInitials } from '../../src/shared/partnerLogos';
import { useBarSpace } from '../../src/BottomBar';

// Početna: prepisano iz components/home/HomeClient.tsx i components/catalog/CatalogBrowser.tsx (homeLayout),
// onako kako izgleda u aplikaciji (bez dijelova koji su u aplikaciji skriveni: video, cjenovnik, dugmad za trgovine).

const ALL = '__all__';

const TEXT = {
  bs: {
    allCities: 'Svi gradovi', soon: 'Uskoro', many: (n: number) => count(n, 'firma', 'firme', 'firmi'),
    city: 'Grad', view: 'Pregledaj →', firms: 'Firme', inCity: (c: string) => ` u gradu ${c}`, services: 'Usluge', book: { book: 'Zakaži →', stay: 'Rezerviši →', inquiry: 'Pošalji upit →' },
    search: 'Pretraži firmu ili uslugu', noResults: 'Nema firme za ovu pretragu ili filter.', categories: 'Djelatnosti', soonTitle: 'Uskoro na POSLO ONE',
    all: 'Sve', cert: 'Certificirani partneri', noCert: 'Certificirani partneri stižu uskoro.', best: 'Najbolje ocijenjene', near: 'U blizini', nearAsk: 'Tražim lokaciju...', nearNo: 'Lokacija nije dostupna. Izaberite grad.', filters: 'Filteri', clear: 'Očisti', category: 'Djelatnost', allCats: 'Sve djelatnosti', sort: 'Poredaj', sortRec: 'Preporučeno', sortRating: 'Po ocjeni', sortName: 'Po nazivu', results: (n: number) => count(n, 'firma', 'firme', 'firmi'), km: (n: number) => `~${n} km`, noReviews: 'Nova', sponsored: 'Sponzorisano',
    kicker: 'Vaš biznis', today: (n: number) => (n === 0 ? 'Danas nema termina' : `${count(n, 'termin', 'termina', 'termina')} danas`), arrivals: (n: number) => (n === 0 ? 'Danas nema dolazaka' : `${count(n, 'dolazak', 'dolaska', 'dolazaka')} danas`), noInquiries: 'Nema novih upita', inquiries: (n: number) => count(n, 'novi upit', 'nova upita', 'novih upita'), open: 'Otvori panel', lastMinute: 'Last minute danas', lastMinuteSub: 'Slobodni termini za danas, zakažite odmah', waiting: 'Čeka odobrenje', expired: 'Pretplata je istekla',
    offline: 'Nema interneta. Povucite prema dolje za ponovno učitavanje.',
  },
  en: {
    allCities: 'All cities', soon: 'Coming soon', many: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    city: 'City', view: 'View →', firms: 'Businesses', inCity: (c: string) => ` in ${c}`, services: 'Services', book: { book: 'Book →', stay: 'Book →', inquiry: 'Send inquiry →' },
    search: 'Search a business or service', noResults: 'No business matches this search or filter.', categories: 'Categories', soonTitle: 'Coming to POSLO ONE',
    all: 'All', cert: 'Certified partners', noCert: 'Certified partners are coming soon.', best: 'Top rated', near: 'Nearby', nearAsk: 'Finding your location...', nearNo: 'Location unavailable. Pick a city.', filters: 'Filters', clear: 'Clear', category: 'Category', allCats: 'All categories', sort: 'Sort', sortRec: 'Recommended', sortRating: 'By rating', sortName: 'By name', results: (n: number) => (n === 1 ? '1 business' : `${n} businesses`), km: (n: number) => `~${n} km`, noReviews: 'New', sponsored: 'Sponsored',
    kicker: 'Your business', today: (n: number) => (n === 0 ? 'No bookings today' : n === 1 ? '1 booking today' : `${n} bookings today`), arrivals: (n: number) => (n === 0 ? 'No arrivals today' : n === 1 ? '1 arrival today' : `${n} arrivals today`), noInquiries: 'No new inquiries', inquiries: (n: number) => (n === 1 ? '1 new inquiry' : `${n} new inquiries`), open: 'Open panel', lastMinute: 'Last minute today', lastMinuteSub: 'Free slots for today, book now', waiting: 'Awaiting approval', expired: 'Subscription expired',
    offline: 'No internet. Pull down to reload.',
  },
};

function PartnerLogo({ b, size }: { b: CatalogBusiness; size: number }) {
  const [failed, setFailed] = useState(false);
  const src = logoOf(b.logo_url, b.slug);
  if (src && !failed) {
    return <Image source={{ uri: src }} onError={() => setFailed(true)} resizeMode="contain" style={{ width: size, height: size, borderRadius: 16 }} />;
  }
  return (
    <V cls="items-center justify-center rounded-2xl bg-white/[0.06]" style={{ width: size, height: size }}>
      <T cls="text-sm font-bold text-slate-200">{partnerInitials(b.name)}</T>
    </V>
  );
}

const ownerMemory: Record<string, OwnerSummary | null | undefined> = {};

/** Mjesto za karticu dok prvi put stižu podaci (iste visine, pa ekran ne skače). */
function OwnerSkeleton() {
  return <V cls="mb-6 h-[84px] rounded-3xl border border-white/[0.06] bg-white/[0.04]" />;
}

// "Last minute danas": ponude firmi za danas (najbliža vremena), dodir otvara firmu s tim terminom.
function LastMinuteStrip({ offers, t }: { offers: LastMinuteOffer[]; t: (typeof TEXT)['bs'] }) {
  if (!offers.length) return null;
  return (
    <V cls="mt-6">
      <T display cls="text-xl font-bold tracking-tight text-white">{t.lastMinute}</T>
      <T cls="mb-3 mt-0.5 text-xs text-slate-400">{t.lastMinuteSub}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {offers.map((o) => (
          <P key={o.id} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: o.business.slug, lm: o.id } })} cls="w-60 rounded-2xl border border-amber-500/25 bg-white/[0.04] p-3.5">
            <V cls="flex-row items-center gap-2.5">
              <V cls="h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white/10">
                {o.business.logo_url ? <Img uri={logoOf(o.business.logo_url, o.business.slug)} cls="h-full w-full object-cover" /> : <T cls="text-sm font-bold text-white">{partnerInitials(o.business.name)}</T>}
              </V>
              <V cls="min-w-0 flex-1">
                <T cls="text-sm font-bold text-white" numberOfLines={1}>{o.business.name}</T>
                <T cls="text-xs text-slate-400" numberOfLines={1}>{o.service_name}{o.business.city ? ` · ${o.business.city}` : ''}</T>
              </V>
              {o.discount_pct ? <V cls="rounded-full bg-red-500/15 px-2 py-1"><T cls="text-[11px] font-bold text-red-300">-{o.discount_pct}%</T></V> : null}
            </V>
            <V cls="mt-2.5 flex-row flex-wrap" style={{ gap: 5 }}>
              {o.times.slice(0, 4).map((tm) => (
                <V key={tm} cls="rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2 py-1"><T cls="text-xs font-bold text-emerald-300">{tm}</T></V>
              ))}
              {o.times.length > 4 ? <T cls="self-center text-xs text-slate-400">+{o.times.length - 4}</T> : null}
            </V>
            {o.price !== null && o.new_price !== null ? (
              <V cls="mt-2 flex-row items-center gap-2">
                {o.discount_pct ? <T cls="text-xs text-slate-500 line-through">{o.price} KM</T> : null}
                <T cls="text-sm font-extrabold text-white">{o.new_price} KM</T>
              </V>
            ) : null}
          </P>
        ))}
      </ScrollView>
    </V>
  );
}

function OwnerCard({ data, t }: { data: OwnerSummary; t: (typeof TEXT)['bs'] }) {
  return (
    <P onPress={() => router.push('/panel')} cls="mb-6 overflow-hidden rounded-3xl border border-blue-500/25">
      <LG colors={['rgba(37,99,235,0.2)', 'rgba(17,24,39,0.7)', 'rgba(124,58,237,0.2)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 16 }}>
        <V cls="flex items-center gap-3">
          <V cls="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/10">
            {data.logo ? <Img uri={logoOf(data.logo, data.slug)} cls="h-full w-full object-cover" /> : <Icon name="building" size={24} color="#bfdbfe" />}
          </V>
          <V cls="min-w-0 flex-1">
            <T cls="text-[11px] font-semibold uppercase tracking-wider text-blue-300">{t.kicker}</T>
            <T cls="text-base font-bold text-white" numberOfLines={1}>{data.name}</T>
          </V>
          <V cls="flex shrink-0 items-center rounded-xl bg-blue-600 px-3 py-2">
            <T cls="text-xs font-bold text-white">{t.open} →</T>
          </V>
        </V>
        <V cls="mt-3 flex flex-wrap gap-2">
          {data.state === 'pending' || data.state === 'expired' ? (
            <V cls="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5">
              <Icon name="clock" size={14} color="#fcd34d" />
              <T cls="text-xs font-semibold text-amber-300">{data.state === 'pending' ? t.waiting : t.expired}</T>
            </V>
          ) : data.jobs && !data.today ? (
            // Firme na upit nemaju termine: umjesto "Danas nema termina" pokazuju se upiti.
            data.newInquiries > 0 ? null : (
              <V cls="flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5">
                <Icon name="message" size={14} color="#e2e8f0" />
                <T cls="text-xs font-semibold text-slate-200">{t.noInquiries}</T>
              </V>
            )
          ) : (
          <V cls="flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5">
            <Icon name="calendar" size={14} color="#e2e8f0" />
            <T cls="text-xs font-semibold text-slate-200">{data.stay ? t.arrivals(data.today) : t.today(data.today)}</T>
          </V>
          )}
          {data.state !== 'pending' && data.state !== 'expired' && data.newInquiries > 0 ? (
            <V cls="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5">
              <Icon name="message" size={14} color="#fcd34d" />
              <T cls="text-xs font-semibold text-amber-300">{t.inquiries(data.newInquiries)}</T>
            </V>
          ) : null}
        </V>
      </LG>
    </P>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <P onPress={onPress} cls={`h-10 shrink-0 items-center justify-center rounded-xl border px-3 ${on ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-gray-900'}`}>
      <T cls={`text-sm font-semibold ${on ? 'text-white' : 'text-slate-300'}`}>{label}</T>
    </P>
  );
}

export default function Home() {
  const barSpace = useBarSpace();
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState<CatalogBusiness[]>([]);
  const [failed, setFailed] = useState(false);
  const [lastMinute, setLastMinute] = useState<LastMinuteOffer[]>([]);
  const loadLastMinute = useCallback(() => { lastMinuteOffers().then(setLastMinute).catch(() => {}); }, []);
  const [refreshing, setRefreshing] = useState(false);
  // Kartica "Tvoj biznis" se pamti na telefonu: pri svakom ulasku stoji odmah, bez treptanja.
  // Samo prvi put poslije prijave čeka siva kartica dok stignu podaci (briše se pri odjavi).
  const skelShown = useRef(false);
  const [owner, setOwner] = useState<OwnerSummary | null | undefined>(() => (user ? ownerMemory[user.id] : null));

  const [selectedCity, setSelectedCity] = useState(ALL);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'all' | 'cert' | 'best' | 'near'>('all');
  const [catFilter, setCatFilter] = useState(ALL);
  const [sortBy, setSortBy] = useState<'rec' | 'rating' | 'name'>('rec');
  const [showFilters, setShowFilters] = useState(false);
  const [here, setHere] = useState<[number, number] | null>(null);
  const [nearMsg, setNearMsg] = useState('');

  // Zadnja lista se pokaže odmah, a nova se učita iz baze (ista lista kao na webu).
  const load = useCallback(async () => {
    try {
      const list = await getCatalog();
      setBusinesses(list);
      setFailed(false);
      prefetchBusinesses(list.map((b) => b.slug));
      AsyncStorage.setItem('poslo_catalog', JSON.stringify(list)).catch(() => {});
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
    loadLastMinute();
  }, [loadLastMinute]);
  useEffect(() => {
    AsyncStorage.getItem('poslo_catalog').then((v) => {
      if (!v) return;
      try { const list = JSON.parse(v); setBusinesses((cur) => (cur.length ? cur : list)); } catch {}
    }).catch(() => {});
    load();
  }, [load]);

  useEffect(() => {
    if (!user) { setOwner(null); return; }
    const key = `poslo-dash-cache:owner:${user.id}`;
    let fresh = false;
    if (ownerMemory[user.id] === undefined) {
      AsyncStorage.getItem(key).then((raw) => {
        if (fresh || raw == null) return;
        try { const v = JSON.parse(raw) as OwnerSummary | null; ownerMemory[user.id] = v; setOwner(v); } catch {}
      }).catch(() => {});
    } else setOwner(ownerMemory[user.id]);
    ownerSummary().then((v) => {
      fresh = true;
      ownerMemory[user.id] = v;
      setOwner(v);
      AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});
    }).catch(() => { fresh = true; setOwner((cur) => (cur === undefined ? null : cur)); });
  }, [user]);

  // Pri svakom povratku na Početnu kartica se osvježi (npr. firma je u međuvremenu odobrena ili suspendovana).
  const seen = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!seen.current) { seen.current = true; return; }
    loadLastMinute();
    if (!user) return;
    ownerSummary().then((v) => {
      ownerMemory[user.id] = v;
      setOwner(v);
      AsyncStorage.setItem(`poslo-dash-cache:owner:${user.id}`, JSON.stringify(v)).catch(() => {});
    }).catch(() => {});
  }, [user, loadLastMinute]));

  const askNear = async () => {
    if (here) return setMode('near');
    setNearMsg('ask');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return setNearMsg('no');
      // Približna lokacija je dovoljna (udaljenost do grada firme) i ostaje na telefonu; nikad se ne šalje na server.
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      setHere([p.coords.latitude, p.coords.longitude]);
      setMode('near');
      setNearMsg('');
    } catch {
      setNearMsg('no');
    }
  };

  const cities = useMemo(
    () => [ALL, ...Array.from(new Set(businesses.map((b) => b.city.trim()).filter(Boolean))).sort((x, y) => x.localeCompare(y, 'bs'))],
    [businesses],
  );
  const visible = useMemo(() => (selectedCity === ALL ? businesses : businesses.filter((b) => b.city.trim() === selectedCity)), [businesses, selectedCity]);
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter((b) => {
      const c = categoryBySlug(b.category);
      const hay = [b.name, b.city, c ? categoryText(c, 'bs').title : '', c ? categoryText(c, 'en').title : ''].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [visible, query]);
  const distOf = (b: CatalogBusiness) => {
    const c = here && cityCoords(b.city);
    return here && c ? Math.round(distanceKm(here, c)) : null;
  };
  const results = useMemo(() => {
    let list = catFilter === ALL ? searched : searched.filter((b) => b.category === catFilter);
    if (mode === 'best') list = list.filter((b) => (b.reviews || 0) > 0);
    if (mode === 'cert') list = list.filter((b) => b.certified === true);
    const byRating = (a: CatalogBusiness, b: CatalogBusiness) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0);
    if (mode === 'near' && here) list = [...list].sort((a, b) => (distOf(a) ?? 99999) - (distOf(b) ?? 99999));
    else if (mode === 'best' || sortBy === 'rating') list = [...list].sort(byRating);
    else if (sortBy === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'bs'));
    // Sponzor djelatnosti: prvi kad je izabrana djelatnost i poredak "Preporučeno" (stabilno za ostale).
    else if (catFilter !== ALL && mode === 'all') list = list.map((b, i) => ({ b, i })).sort((x, y) => (y.b.sponsored ? 1 : 0) - (x.b.sponsored ? 1 : 0) || x.i - y.i).map((x) => x.b);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, catFilter, mode, sortBy, here]);
  const filtering = Boolean(query.trim()) || catFilter !== ALL || mode !== 'all' || sortBy !== 'rec' || selectedCity !== ALL;
  const clearAll = () => { setQuery(''); setCatFilter(ALL); setMode('all'); setSortBy('rec'); setSelectedCity(ALL); setShowFilters(false); };

  const categories = useMemo(
    () =>
      CATALOG_CATEGORIES.map((c) => ({ ...c, count: visible.filter((b) => b.category === c.slug).length }))
        .filter((c) => c.slug !== 'ostale-usluge' || c.count > 0)
        // Frizeri i beauty saloni uvijek prvi (kad imaju firmu), ostale po broju firmi; djelatnosti bez firmi na kraju.
        .sort((x, y) => (y.count > 0 ? 1 : 0) - (x.count > 0 ? 1 : 0) || (x.slug === 'beauty-saloni' ? -1 : y.slug === 'beauty-saloni' ? 1 : 0) || y.count - x.count),
    [visible],
  );
  const cityLabel = (city: string) => (city === ALL ? t.allCities : city);
  const activeFilters = (catFilter !== ALL ? 1 : 0) + (sortBy !== 'rec' ? 1 : 0);
  const chip = (on: boolean) => `flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 ${on ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-white/[0.04]'}`;
  const chipText = (on: boolean) => `text-sm font-semibold ${on ? 'text-white' : 'text-slate-300'}`;

  // Nacrt A (17.12.2026): manje kartice u 2 kolone, da se sve djelatnosti vide odmah; bez firmi su zatamnjene.
  const openCategory = (slug: string) => router.push({ pathname: '/djelatnost/[slug]', params: { slug, grad: selectedCity !== ALL ? selectedCity : '' } });
  const categoryCards = (
    <V>
      <V cls="flex-row flex-wrap justify-between" style={{ rowGap: 10 }}>
        {categories.map((cat) => {
          const ct = categoryText(cat, lang);
          const empty = cat.count === 0;
          return (
            <P key={cat.slug} onPress={() => openCategory(cat.slug)} cls="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f19]" style={{ width: '48.5%', height: 112, opacity: empty ? 0.45 : 1 }}>
              <Image
                source={{ uri: cat.image.replace('w=800', 'w=360').replace('q=80', 'q=50') }}
                style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
                resizeMode="cover"
              />
              <LG colors={empty ? ['rgba(3,7,18,0.75)', 'rgba(3,7,18,0.92)'] : ['rgba(3,7,18,0.05)', 'rgba(3,7,18,0.88)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
              <V cls="flex-1 justify-between p-3">
                <V cls="h-7 w-7 items-center justify-center rounded-lg bg-[#030712]/70"><Icon name={cat.icon} size={15} color="#e2e8f0" /></V>
                <V>
                  <T cls="text-[13px] font-bold leading-4 text-white" numberOfLines={2}>{ct.title}</T>
                  <T cls="mt-0.5 text-[11px] text-slate-300">{empty ? t.soon : t.many(cat.count)}</T>
                </V>
              </V>
            </P>
          );
        })}
      </V>
    </V>
  );

  const firmList = (
    <V cls="mt-6 gap-4">
      {results.map((b) => {
        const c = categoryBySlug(b.category);
        const d = mode === 'near' ? distOf(b) : null;
        return (
          <P key={b.slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: b.slug } })} cls="flex items-center gap-4 rounded-2xl border border-slate-800/80 bg-gray-900/40 p-4">
            <PartnerLogo b={b} size={56} />
            <V cls="min-w-0 flex-1">
              <V cls="flex-row items-center gap-2">
                <T cls="shrink font-bold text-white" numberOfLines={1}>{b.name}</T>
                {b.sponsored && catFilter !== ALL ? <V cls="rounded-md bg-amber-500/15 px-1.5 py-0.5"><T cls="text-[10px] font-bold text-amber-300">{t.sponsored}</T></V> : null}
              </V>
              <V cls="mt-0.5 flex items-center gap-1">
                {b.reviews ? (
                  <>
                    <Icon name="star" size={14} color="#fbbf24" fill="#fbbf24" />
                    <T cls="text-xs font-bold text-amber-300">{lang === 'en' ? b.rating?.toFixed(1) : b.rating?.toFixed(1).replace('.', ',')}</T>
                    <T cls="text-xs text-slate-500">({b.reviews})</T>
                  </>
                ) : (
                  <V cls="rounded-md bg-blue-500/15 px-1.5 py-0.5"><T cls="text-[10px] font-bold text-blue-300">{t.noReviews}</T></V>
                )}
                {b.city ? <T cls="ml-1 shrink text-xs text-slate-400" numberOfLines={1}>· {b.city}</T> : null}
                {d !== null ? <T cls="ml-1 text-xs text-slate-400">· {t.km(d)}</T> : null}
              </V>
              <T cls="text-xs text-slate-400" numberOfLines={1}>
                {c ? categoryText(c, lang).short : t.services}
              </T>
            </V>
            <T cls="text-xs font-semibold text-blue-300">{t.book[ctaOf(b)]}</T>
          </P>
        );
      })}
    </V>
  );

  const firms = (
    <V>
      <T display cls="mb-1 text-xl font-bold tracking-tight text-white">
        {t.firms}{selectedCity !== ALL ? t.inCity(selectedCity) : ''}
        <T cls="text-sm font-semibold text-slate-500">{'  '}{t.results(results.length)}</T>
      </T>
      {results.length > 0 ? firmList : <T cls="mt-4 text-sm text-slate-400">{mode === 'cert' ? t.noCert : t.noResults}</T>}
    </V>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: col('#030712') }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: barSpace + 24 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={col('#3b82f6')} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      {owner ? (skelShown.current ? <FadeIn><OwnerCard data={owner} t={t} /></FadeIn> : <OwnerCard data={owner} t={t} />) : owner === undefined && user ? ((skelShown.current = true), <OwnerSkeleton />) : null}

      {/* Pretraga i filteri */}
      <V cls="flex items-center gap-2">
        <V cls="relative min-w-0 flex-1">
          <V cls="absolute left-4 top-0 bottom-0 z-10 justify-center"><Icon name="search" size={20} color="#64748b" /></V>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder={t.search}
            returnKeyType="search"
            autoCorrect={false}
            cls="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] pl-12 pr-4 text-base text-white"
          />
        </V>
        <P onPress={() => setShowFilters((v) => !v)} accessibilityLabel={t.filters} cls="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600">
          <Icon name="sliders" size={20} color="#ffffff" />
          {activeFilters > 0 ? (
            <V cls="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white">
              <T cls="text-[11px] font-bold text-blue-700">{activeFilters}</T>
            </V>
          ) : null}
        </P>
      </V>

      {/* Brzi filteri */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 4 }}>
        <P onPress={() => setMode('all')} cls={chip(mode === 'all')}><Icon name="grid" size={16} color={mode === 'all' ? '#fff' : '#cbd5e1'} /><T cls={chipText(mode === 'all')}>{t.all}</T></P>
        <P onPress={() => setMode(mode === 'cert' ? 'all' : 'cert')} cls={chip(mode === 'cert')}><Icon name="shield" size={16} color={mode === 'cert' ? '#fff' : '#cbd5e1'} /><T cls={chipText(mode === 'cert')}>{t.cert}</T></P>
        <P onPress={() => setMode(mode === 'best' ? 'all' : 'best')} cls={chip(mode === 'best')}><Icon name="star" size={16} color={mode === 'best' ? '#fff' : '#cbd5e1'} /><T cls={chipText(mode === 'best')}>{t.best}</T></P>
        <P onPress={() => (mode === 'near' ? setMode('all') : askNear())} cls={chip(mode === 'near')}><Icon name="mapPin" size={16} color={mode === 'near' ? '#fff' : '#cbd5e1'} /><T cls={chipText(mode === 'near')}>{nearMsg === 'ask' ? t.nearAsk : t.near}</T></P>
        {cities.length > 2 && selectedCity !== ALL ? (
          <P onPress={() => setSelectedCity(ALL)} cls={chip(true)}><T cls={chipText(true)}>{selectedCity}</T><Icon name="close" size={14} color="#fff" /></P>
        ) : null}
        {filtering ? (
          <P onPress={clearAll} cls="h-10 shrink-0 items-center justify-center px-3"><T cls="text-sm font-semibold text-slate-400">{t.clear}</T></P>
        ) : null}
      </ScrollView>
      {nearMsg === 'no' ? <T cls="mt-2 text-xs text-amber-300">{t.nearNo}</T> : null}

      {/* Panel s filterima */}
      {showFilters ? (
        <V cls="mt-3 gap-3 rounded-3xl border border-white/10 bg-gray-900/95 p-4">
          {cities.length > 2 ? (
            <V>
              <T cls="mb-1.5 text-xs font-semibold text-slate-300">{t.city}</T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {cities.map((c) => <Choice key={c} label={cityLabel(c)} on={selectedCity === c} onPress={() => setSelectedCity(c)} />)}
              </ScrollView>
            </V>
          ) : null}
          <V>
            <T cls="mb-1.5 text-xs font-semibold text-slate-300">{t.category}</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Choice label={t.allCats} on={catFilter === ALL} onPress={() => setCatFilter(ALL)} />
              {categories.filter((c) => c.count > 0).map((c) => <Choice key={c.slug} label={categoryText(c, lang).title} on={catFilter === c.slug} onPress={() => setCatFilter(c.slug)} />)}
            </ScrollView>
          </V>
          <V>
            <T cls="mb-1.5 text-xs font-semibold text-slate-300">{t.sort}</T>
            <V cls="flex flex-wrap gap-2">
              <Choice label={t.sortRec} on={sortBy === 'rec'} onPress={() => setSortBy('rec')} />
              <Choice label={t.sortRating} on={sortBy === 'rating'} onPress={() => setSortBy('rating')} />
              <Choice label={t.sortName} on={sortBy === 'name'} onPress={() => setSortBy('name')} />
            </V>
          </V>
          <P onPress={clearAll} cls="h-12 w-full items-center justify-center rounded-2xl border border-white/10">
            <T cls="text-sm font-semibold text-slate-300">{t.clear}</T>
          </P>
        </V>
      ) : null}

      {failed && !businesses.length ? <T cls="mt-6 text-sm text-amber-300">{t.offline}</T> : null}

      {/* Prvo djelatnosti, pa firme. Dok se pretražuje ili filtrira, samo firme. */}
      <V cls="mt-6">
        {filtering ? (
          firms
        ) : (
          <>
            <LastMinuteStrip offers={selectedCity === ALL ? lastMinute : lastMinute.filter((o) => o.business.city.trim() === selectedCity)} t={t} />
            <T display cls="mb-6 mt-6 text-xl font-bold tracking-tight text-white">{t.categories}</T>
            {categoryCards}
            <V cls="mt-12">{firms}</V>
          </>
        )}
      </V>
    </ScrollView>
  );
}
