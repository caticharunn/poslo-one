import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Image from '../src/CImage';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';
import { logoOf } from '../src/api';
import { categoryLabel } from '../src/shared/catalog';
import { partnerInitials } from '../src/shared/partnerLogos';
import { FavHeart, useFavorites } from '../src/favorites';

// Omiljene firme klijenta (spremljene uz račun).
const TEXT = {
  bs: { title: 'Omiljene firme', sub: 'Firme koje ste označili srcem. Ostaju sačuvane i na novom telefonu.', empty: 'Još nemate omiljenih firmi. Dodirnite srce kod firme da je dodate ovdje.', login: 'Prijavite se da vidite omiljene firme.', signIn: 'Prijava', browse: 'Pogledaj firme', failed: 'Omiljene firme nisu učitane. Provjerite internet i pokušajte ponovo.', retry: 'Pokušaj ponovo' },
  en: { title: 'Favourite businesses', sub: 'Businesses you marked with a heart. They stay saved on a new phone too.', empty: 'No favourites yet. Tap the heart on a business to add it here.', login: 'Sign in to see your favourites.', signIn: 'Sign in', browse: 'Browse businesses', failed: 'Favourites were not loaded. Check your internet and try again.', retry: 'Try again' },
};

export default function Omiljene() {
  const col = useC();
  const t = useT(TEXT);
  const { lang } = useLang();
  const { list, loaded, failed, retry, loggedIn } = useFavorites();
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 12 }}>
        <T display cls="text-3xl font-black tracking-tight text-white">{t.title}</T>
        <T cls="text-sm text-gray-400">{t.sub}</T>
        {!loggedIn ? (
          <V cls="mt-4 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <T cls="text-center text-sm text-slate-300">{t.login}</T>
            <P onPress={() => router.push('/prijava')} cls="rounded-xl bg-blue-600 px-6 py-3"><T cls="text-sm font-bold text-white">{t.signIn}</T></P>
          </V>
        ) : !loaded && failed ? (
          <V cls="mt-4 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <T cls="text-center text-sm text-slate-300">{t.failed}</T>
            <P onPress={retry} cls="rounded-xl bg-blue-600 px-6 py-3"><T cls="text-sm font-bold text-white">{t.retry}</T></P>
          </V>
        ) : !loaded ? (
          <V cls="gap-3">{[0, 1, 2].map((i) => <V key={i} cls="h-20 rounded-2xl border border-white/10 bg-[#0b0f19]" />)}</V>
        ) : list.length === 0 ? (
          <V cls="mt-4 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <T cls="text-center text-sm text-slate-300">{t.empty}</T>
            <P onPress={() => router.navigate('/')} cls="rounded-xl border border-white/10 px-6 py-3"><T cls="text-sm font-semibold text-slate-200">{t.browse}</T></P>
          </V>
        ) : (
          list.map((f) => {
            const src = logoOf(f.logo_url, f.slug);
            return (
              <P key={f.slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug: f.slug } })} cls="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0f19] p-3">
                {src ? <Image source={{ uri: src }} resizeMode="contain" style={{ width: 56, height: 56, borderRadius: 12 }} /> : (
                  <V cls="h-14 w-14 items-center justify-center rounded-xl bg-white/[0.06]"><T cls="text-sm font-bold text-slate-200">{partnerInitials(f.name)}</T></V>
                )}
                <V cls="min-w-0 flex-1">
                  <T numberOfLines={1} cls="text-base font-bold text-white">{f.name}</T>
                  <T numberOfLines={1} cls="mt-0.5 text-xs text-gray-400">{[f.category ? categoryLabel(f.category, lang) : '', f.city].filter(Boolean).join(' · ')}</T>
                </V>
                <FavHeart fav={f} size={18} />
              </P>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
