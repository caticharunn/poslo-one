import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { supabase } from './supabase';
import { SITE } from './theme';
import Icon from './Icon';
import { P } from './ui';
import { useAuth } from './auth';

// Omiljene firme (24.12.2026): spremaju se uz račun (server), a lokalna kopija (po korisniku) daje srce odmah,
// bez čekanja mreže. Klik mijenja srce odmah; ako server odbije, vraća se kako je bilo.
export type Favorite = { slug: string; name: string; city: string; category: string; logo_url: string };

let state: { userId: string; list: Favorite[]; loaded: boolean } = { userId: '', list: [], loaded: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const key = (uid: string) => `poslo_favorites_${uid}`;

async function headers(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

function set(list: Favorite[], uid: string) {
  if (uid !== state.userId) return;
  state = { userId: uid, list, loaded: true };
  AsyncStorage.setItem(key(uid), JSON.stringify(list)).catch(() => {});
  emit();
}

async function load(uid: string) {
  state = { userId: uid, list: [], loaded: false };
  emit();
  try {
    const cached = await AsyncStorage.getItem(key(uid));
    if (cached && state.userId === uid && !state.loaded) { state = { userId: uid, list: JSON.parse(cached), loaded: true }; emit(); }
  } catch {}
  try {
    const res = await fetch(`${SITE}/api/favorites`, { headers: await headers() });
    const json = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(json.data)) set(json.data, uid);
  } catch {}
}

/** Lista omiljenih firmi i provjera za jednu firmu; prati prijavu/odjavu. */
export function useFavorites() {
  const { user } = useAuth();
  const uid = user?.id || '';
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  useEffect(() => {
    if (!uid) { if (state.userId) { state = { userId: '', list: [], loaded: false }; emit(); } return; }
    if (state.userId !== uid) void load(uid);
  }, [uid]);
  const list = state.userId === uid ? state.list : [];
  return { list, loaded: state.userId === uid && state.loaded, loggedIn: !!uid, has: (slug: string) => list.some((f) => f.slug === slug) };
}

export async function toggleFavorite(fav: Favorite, uid: string): Promise<string | null> {
  if (!uid || state.userId !== uid) return 'Prijavite se da sačuvate omiljenu firmu.';
  const before = state.list;
  const on = !before.some((f) => f.slug === fav.slug);
  set(on ? [fav, ...before] : before.filter((f) => f.slug !== fav.slug), uid);
  try {
    const res = await fetch(`${SITE}/api/favorites`, { method: 'POST', headers: await headers(), body: JSON.stringify({ slug: fav.slug, on }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { set(before, uid); return json.error || 'Nije sačuvano. Pokušajte ponovo.'; }
    if (Array.isArray(json.data)) set(json.data, uid);
    return null;
  } catch {
    set(before, uid);
    return 'Nije sačuvano. Provjerite internet i pokušajte ponovo.';
  }
}

/** Srce: dodaje/uklanja firmu. Bez prijave vodi na prijavu. */
export function FavHeart({ fav, size = 18, cls = '' }: { fav: Favorite; size?: number; cls?: string }) {
  const { user } = useAuth();
  const { has } = useFavorites();
  const on = has(fav.slug);
  return (
    <P
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={on ? 'Ukloni iz omiljenih' : 'Dodaj u omiljene'}
      onPress={() => { if (!user) { router.push('/prijava'); return; } void toggleFavorite(fav, user.id); }}
      cls={`h-9 w-9 items-center justify-center rounded-full bg-black/45 ${cls}`}
    >
      <Icon name="fav" size={size} color={on ? '#f43f5e' : '#ffffff'} fill={on ? '#f43f5e' : 'none'} />
    </P>
  );
}
