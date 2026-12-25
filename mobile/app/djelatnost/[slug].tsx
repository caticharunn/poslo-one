import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Image from '../../src/CImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import Icon from '../../src/Icon';
import { P, T, V, useC } from '../../src/ui';
import { AppHeader } from '../../src/chrome';
import { useLang, useT } from '../../src/lang';
import { ctaOf, getCatalog, logoOf, prefetchBusinesses, type CatalogBusiness } from '../../src/api';
import { categoryBySlug, categoryOf, categoryText } from '../../src/shared/catalog';
import { partnerInitials } from '../../src/shared/partnerLogos';
import { FavHeart } from '../../src/favorites';

// Stranica djelatnosti: prepisano iz app/katalog/[slug]/page.tsx (CategoryPartnersPage).
const TEXT = {
  bs: {
    category: 'Djelatnost', city: 'Grad:', allCities: 'Prikaži sve gradove',
    emptyTitle: 'Uskoro stižu partneri!', emptyText: 'U ovoj djelatnosti još nema firmi. Imate takvu firmu? Dodajte je i klijenti vas mogu naći već danas.',
    add: 'Dodaj svoju firmu', backCatalog: 'Nazad', sponsored: 'Sponzorisano', book: { book: 'Zakaži termin', stay: 'Rezerviši', inquiry: 'Pošalji upit' }, fresh: 'Nova',
    offTitle: 'Firme nisu učitane', offText: 'Provjerite internet i pokušajte ponovo.', retry: 'Pokušaj ponovo',
  },
  en: {
    category: 'Category', city: 'City:', allCities: 'Show all cities',
    emptyTitle: 'Partners coming soon!', emptyText: 'There are no businesses in this category yet. Have a business here? Clients could be booking you online today.',
    add: 'Add your business', backCatalog: 'Back', sponsored: 'Sponsored', book: { book: 'Book now', stay: 'Book a stay', inquiry: 'Send inquiry' }, fresh: 'New',
    offTitle: 'Businesses not loaded', offText: 'Check your internet and try again.', retry: 'Try again',
  },
};

function Logo({ b, size = 64 }: { b: CatalogBusiness; size?: number }) {
  const [failed, setFailed] = useState(false);
  const src = logoOf(b.logo_url, b.slug);
  if (src && !failed) return <Image source={{ uri: src }} onError={() => setFailed(true)} resizeMode="contain" style={{ width: size, height: size, borderRadius: 14 }} />;
  return (
    <V style={{ width: size, height: size }} cls="items-center justify-center rounded-2xl bg-white/[0.06]">
      <T cls="text-lg font-bold text-slate-200">{partnerInitials(b.name)}</T>
    </V>
  );
}

// Nacrt C (24.12.2026): lijeva strana kartice popunjena zamućenim logom firme, a preko njega cijeli logo.
// Boja pozadine se sama uzme iz loga; bez loga ostaju inicijali na tamnoj pozadini.
function LogoPanel({ b }: { b: CatalogBusiness }) {
  const src = logoOf(b.logo_url, b.slug);
  return (
    <V cls="w-[112px] items-center justify-center overflow-hidden bg-white/[0.03]">
      {src ? <Image source={{ uri: src }} resizeMode="cover" blurRadius={22} style={{ position: 'absolute', top: -16, left: -16, right: -16, bottom: -16, opacity: 0.85 }} /> : null}
      {src ? <V style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.18)' }} /> : null}
      <V style={{ shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 9, shadowOffset: { width: 0, height: 5 }, elevation: 6, borderRadius: 14 }}>
        <Logo b={b} size={90} />
      </V>
      <V style={{ position: 'absolute', top: 6, left: 6 }}>
        <FavHeart size={16} cls="h-8 w-8" fav={{ slug: b.slug, name: b.name, city: b.city || '', category: b.category || '', logo_url: b.logo_url || '' }} />
      </V>
    </V>
  );
}

export default function Djelatnost() {
  const col = useC();
  const { slug, grad } = useLocalSearchParams<{ slug: string; grad?: string }>();
  const { lang } = useLang();
  const t = useT(TEXT);
  const category = categoryBySlug(String(slug));
  const ct = category ? categoryText(category, lang) : null;
  const [businesses, setBusinesses] = useState<CatalogBusiness[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [city, setCity] = useState(String(grad || ''));

  useEffect(() => {
    AsyncStorage.getItem('poslo_catalog').then((v) => {
      if (!v) return;
      try { setBusinesses(JSON.parse(v)); setLoaded(true); } catch {}
    }).catch(() => {});
    getCatalog().then((list) => { setBusinesses(list); setFailed(false); prefetchBusinesses(list.filter((b) => b.category === categoryOf(slug)).map((b) => b.slug)); AsyncStorage.setItem('poslo_catalog', JSON.stringify(list)).catch(() => {}); })
      .catch(() => setFailed(true))
      .finally(() => setLoaded(true));
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(
    // Sponzor djelatnosti ide prvi (stabilno: ostale firme zadržavaju redoslijed iz kataloga).
    () => businesses
      .filter((b) => categoryOf(b.category) === slug && (!city || b.city.trim() === city))
      .map((b, i) => ({ b, i }))
      .sort((x, y) => (y.b.sponsored ? 1 : 0) - (x.b.sponsored ? 1 : 0) || x.i - y.i)
      .map((x) => x.b),
    [businesses, slug, city],
  );

  const empty = (
    <V cls="rounded-3xl border border-white/10 bg-[#0b0f19] p-8 py-20 items-center">
      <V cls="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-500/25 bg-blue-500/10">
        <Icon name="sparkles" size={28} color="#93c5fd" />
      </V>
      <T display cls="mb-3 text-center text-3xl font-extrabold text-white">{t.emptyTitle}</T>
      <T cls="mb-8 text-center text-sm text-gray-400">{t.emptyText}</T>
      <V cls="w-full gap-2">
        <P onPress={() => router.push('/registracija')} cls="items-center rounded-xl bg-blue-600 px-6 py-3">
          <T cls="text-sm font-bold text-white">{t.add}</T>
        </P>
        <P onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} cls="items-center rounded-xl border border-white/10 px-6 py-3">
          <T cls="text-sm font-semibold text-slate-200">{t.backCatalog}</T>
        </P>
      </V>
    </V>
  );

  // Bez interneta i bez spremljene liste: poruka o mreži, a ne "Uskoro stižu partneri".
  const offline = (
    <V cls="rounded-3xl border border-white/10 bg-[#0b0f19] p-8 py-16 items-center">
      <T display cls="mb-2 text-center text-xl font-extrabold text-white">{t.offTitle}</T>
      <T cls="mb-6 text-center text-sm text-gray-400">{t.offText}</T>
      <P onPress={() => { setLoaded(false); setAttempt((n) => n + 1); }} cls="rounded-xl bg-blue-600 px-6 py-3"><T cls="text-sm font-bold text-white">{t.retry}</T></P>
    </V>
  );

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 60 }}>
        {category && ct ? (
          <V cls="space-y-8">
            <V>
              <V cls="flex items-center gap-2 self-start rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1">
                <Icon name={category.icon} size={14} color="#60a5fa" />
                <T cls="text-xs font-bold uppercase tracking-widest text-blue-400">{t.category}</T>
              </V>
              <T display cls="mb-2 mt-3 text-3xl font-black tracking-tight text-white">{ct.title}</T>
              <T cls="text-sm text-gray-400">{ct.description}</T>
              {city ? (
                <V cls="mt-3 flex flex-row items-center">
                  <T cls="text-xs text-slate-400">{t.city} </T>
                  <T cls="text-xs font-semibold text-white">{city}</T>
                  <P onPress={() => setCity('')} cls="ml-2"><T cls="text-xs text-blue-400">{t.allCities}</T></P>
                </V>
              ) : null}
            </V>
            {!loaded ? (
              <V cls="gap-3">{[0, 1, 2, 3].map((i) => <V key={i} cls="h-36 rounded-3xl border border-white/10 bg-[#0b0f19]" />)}</V>
            ) : failed && businesses.length === 0 ? (
              offline
            ) : list.length === 0 ? (
              empty
            ) : (
              <V cls="gap-3">
                {list.map((b) => (
                  // Nacrt B (24.12.2026): logo lijevo, ime, ocjena, grad i dugme (zakaži, rezerviši ili upit).
                  <P key={b.slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: b.slug } })} cls={`flex-row overflow-hidden rounded-3xl border bg-[#0b0f19] ${b.sponsored ? 'border-amber-500/50' : 'border-white/10'}`}>
                    <LogoPanel b={b} />
                    <V cls="min-w-0 flex-1 justify-between p-4">
                      <V>
                        {b.sponsored ? (
                          <V cls="mb-1.5 self-start rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5">
                            <T cls="text-[9px] font-bold uppercase tracking-wider text-amber-300">{t.sponsored}</T>
                          </V>
                        ) : null}
                        <T numberOfLines={2} cls="text-base font-extrabold leading-tight text-white">{b.name}</T>
                        <V cls="mt-1.5 flex-row items-center gap-1">
                          {b.reviews ? (
                            <>
                              <Icon name="star" size={13} color="#f59e0b" fill="#f59e0b" />
                              <T cls="text-xs font-bold text-white">{lang === 'en' ? (b.rating || 0).toFixed(1) : (b.rating || 0).toFixed(1).replace('.', ',')}</T>
                              <T cls="text-xs text-gray-400">({b.reviews})</T>
                            </>
                          ) : (
                            <T cls="text-xs font-semibold text-emerald-400">{t.fresh}</T>
                          )}
                        </V>
                        {b.city ? (
                          <V cls="mt-1 flex-row items-center gap-1">
                            <Icon name="mapPin" size={13} color="#94a3b8" />
                            <T numberOfLines={1} cls="text-xs text-gray-400">{b.city}</T>
                          </V>
                        ) : null}
                      </V>
                      <V cls="mt-3 flex-row items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5">
                        <Icon name={ctaOf(b) === 'inquiry' ? 'message' : 'calendar'} size={14} color="#fff" />
                        <T cls="text-xs font-bold text-white">{t.book[ctaOf(b)]}</T>
                      </V>
                    </V>
                  </P>
                ))}
              </V>
            )}
          </V>
        ) : (
          empty
        )}
      </ScrollView>
    </View>
  );
}
