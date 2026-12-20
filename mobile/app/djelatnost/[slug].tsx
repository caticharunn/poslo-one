import React, { useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import Image from '../../src/CImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import Icon from '../../src/Icon';
import { P, T, V, useC } from '../../src/ui';
import { AppHeader } from '../../src/chrome';
import { useLang, useT } from '../../src/lang';
import { getCatalog, logoOf, prefetchBusinesses, type CatalogBusiness } from '../../src/api';
import { categoryBySlug, categoryOf, categoryText } from '../../src/shared/catalog';
import { partnerInitials } from '../../src/shared/partnerLogos';
import { SITE } from '../../src/theme';

// Stranica djelatnosti: prepisano iz app/katalog/[slug]/page.tsx (CategoryPartnersPage).
const TEXT = {
  bs: {
    category: 'Kategorija', city: 'Grad:', allCities: 'Prikaži sve gradove', view: 'Pogledaj ponudu',
    emptyTitle: 'Uskoro stižu partneri!', emptyText: 'U ovoj kategoriji još nema firmi. Imate firmu ovdje? Klijenti bi vas mogli zakazivati online već danas.',
    add: 'Dodaj svoju firmu', backCatalog: 'Vrati se na katalog', sponsored: 'Sponzorisano',
  },
  en: {
    category: 'Category', city: 'City:', allCities: 'Show all cities', view: 'View offer',
    emptyTitle: 'Partners coming soon!', emptyText: 'There are no businesses in this category yet. Have a business here? Clients could be booking you online today.',
    add: 'Add your business', backCatalog: 'Back to the catalog', sponsored: 'Sponsored',
  },
};

function Logo({ b }: { b: CatalogBusiness }) {
  const [failed, setFailed] = useState(false);
  const src = logoOf(b.logo_url, b.slug);
  if (src && !failed) return <Image source={{ uri: src }} onError={() => setFailed(true)} resizeMode="contain" style={{ width: 64, height: 64, borderRadius: 16 }} />;
  return (
    <V cls="h-16 w-16 items-center justify-center rounded-2xl bg-white/[0.06]">
      <T cls="text-sm font-bold text-slate-200">{partnerInitials(b.name)}</T>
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
  const [city, setCity] = useState(String(grad || ''));

  useEffect(() => {
    AsyncStorage.getItem('poslo_catalog').then((v) => {
      if (!v) return;
      try { setBusinesses(JSON.parse(v)); setLoaded(true); } catch {}
    }).catch(() => {});
    getCatalog().then((list) => { setBusinesses(list); prefetchBusinesses(list.filter((b) => b.category === categoryOf(slug)).map((b) => b.slug)); AsyncStorage.setItem('poslo_catalog', JSON.stringify(list)).catch(() => {}); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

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
        <P onPress={() => router.back()} cls="items-center rounded-xl border border-white/10 px-6 py-3">
          <T cls="text-sm font-semibold text-slate-200">{t.backCatalog}</T>
        </P>
      </V>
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
              <V cls="gap-6">{[0, 1, 2].map((i) => <V key={i} cls="h-56 rounded-3xl border border-white/10 bg-[#0b0f19]" />)}</V>
            ) : list.length === 0 ? (
              empty
            ) : (
              <V cls="gap-6">
                {list.map((b) => (
                  <P key={b.slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: b.slug } })} cls={`rounded-3xl border bg-[#0b0f19] p-6 ${b.sponsored ? 'border-amber-500/50' : 'border-white/10'}`}>
                    <V cls="mb-5 flex items-center justify-between gap-2">
                      {b.sponsored ? (
                        <V cls="rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1">
                          <T cls="text-[10px] font-bold uppercase tracking-wider text-amber-300">{t.sponsored}</T>
                        </V>
                      ) : (
                        <V cls="rounded-full border border-blue-500/30 bg-blue-600/20 px-3 py-1">
                          <T cls="text-[10px] font-bold uppercase tracking-wider text-blue-400">Partner</T>
                        </V>
                      )}
                      <V cls="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2.5 py-1">
                        <V cls="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        <T cls="text-[10px] font-semibold text-emerald-400">Online</T>
                      </V>
                    </V>
                    <V cls="flex items-center gap-4">
                      <Logo b={b} />
                      <V cls="min-w-0 flex-1">
                        <T cls="text-xl font-extrabold leading-tight text-white">{b.name}</T>
                        {b.city ? (
                          <V cls="mt-1 flex items-center gap-1.5">
                            <Icon name="mapPin" size={14} color="#60a5fa" />
                            <T cls="text-xs text-gray-400">{b.city}</T>
                          </V>
                        ) : null}
                      </V>
                    </V>
                    <V cls="mt-6 w-full items-center rounded-xl bg-blue-600 py-3">
                      <T cls="text-sm font-bold text-white">{t.view}</T>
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
