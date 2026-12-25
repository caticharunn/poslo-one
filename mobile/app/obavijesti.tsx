import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { useAuth } from '../src/auth';
import { useT } from '../src/lang';
import { clientAnnouncements, setAnnouncementPrefs, type ClientAnnouncement, type FollowedBusiness } from '../src/api';
import { periodText } from '../src/shared/announcements';

// Obavijesti firmi kod kojih je korisnik barem jednom rezervisao + uključi/isključi po firmi.
const TEXT = {
  bs: {
    title: 'Obavijesti firmi', sub: 'Važne informacije od firmi kod kojih ste rezervisali: godišnji odmor, zatvaranje, novo radno vrijeme.',
    empty: 'Još nema obavijesti.', login: 'Prijavite se da vidite obavijesti.', error: 'Obavijesti trenutno nije moguće učitati.',
    settings: 'Od koga primam obavijesti', push: 'Na mobitel', email: 'E-mail', open: 'Otvori firmu', none: 'Još niste rezervisali ni kod jedne firme.', signIn: 'Prijava', notSaved: 'Nije sačuvano. Provjerite internet i pokušajte ponovo.',
  },
  en: {
    title: 'Business notices', sub: 'Important updates from businesses you have booked with: holidays, closures, new opening hours.',
    empty: 'No notices yet.', login: 'Sign in to see notices.', error: 'Notices cannot be loaded right now.',
    settings: 'Who can notify me', push: 'Push', email: 'Email', open: 'Open business', none: 'You have not booked with any business yet.', signIn: 'Sign in', notSaved: 'Not saved. Check your internet and try again.',
  },
};
const CARD = 'rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4';
const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };

export default function Obavijesti() {
  const col = useC();
  const t = useT(TEXT);
  const { user, ready } = useAuth();
  const [items, setItems] = useState<ClientAnnouncement[] | null>(null);
  const [biz, setBiz] = useState<FollowedBusiness[]>([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) { setItems(null); setBiz([]); setError(''); return; }
    try {
      const r = await clientAnnouncements();
      setItems(r.announcements);
      setBiz(r.businesses);
      setError('');
    } catch {
      setError(t.error);
      setItems((x) => x ?? []);
    }
  }, [t.error, user]);
  useEffect(() => { void load(); }, [load]);

  const toggle = async (b: FollowedBusiness, key: 'push_enabled' | 'email_enabled', value: boolean) => {
    setBiz((list) => list.map((x) => (x.id === b.id ? { ...x, [key]: value } : x)));
    try {
      await setAnnouncementPrefs(b.id, { [key]: value });
    } catch {
      setBiz((list) => list.map((x) => (x.id === b.id ? { ...x, [key]: !value } : x)));
      Alert.alert(t.notSaved);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor="#93c5fd" />}
      >
        <V>
          <T display cls="text-2xl font-bold text-white">{t.title}</T>
          <T cls="mt-1 text-sm text-slate-400">{t.sub}</T>
        </V>

        {ready && !user ? (
          <V cls="mt-2 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <T cls="text-center text-sm text-slate-300">{t.login}</T>
            <P onPress={() => router.push('/prijava')} cls="rounded-xl bg-blue-600 px-6 py-3"><T cls="text-sm font-bold text-white">{t.signIn}</T></P>
          </V>
        ) : null}
        {error ? <T cls="text-sm text-red-300">{error}</T> : null}
        {!user ? null : items === null ? <T cls="text-sm text-slate-500">…</T> : items.length === 0 ? (error ? null : <T cls="text-sm text-slate-500">{t.empty}</T>) : items.map((a) => {
          const period = periodText(a);
          return (
            <V key={a.id} cls={CARD}>
              <V cls="flex flex-row items-center justify-between gap-2">
                <T cls="flex-1 text-xs font-semibold uppercase tracking-wider text-blue-300" numberOfLines={1}>{a.business_name}</T>
                <T cls="text-xs text-slate-500">{fmt(a.created_at)}</T>
              </V>
              <T cls="mt-2 text-base font-semibold text-white">{a.title}{period ? ` (${period})` : ''}</T>
              <T cls="mt-1 text-sm leading-relaxed text-slate-300">{a.body}</T>
              {a.business_slug ? (
                <P onPress={() => router.push(`/firma/${a.business_slug}` as never)} cls="mt-3 self-start rounded-lg border border-blue-500/40 px-3 py-1.5">
                  <T cls="text-xs font-semibold text-blue-300">{t.open}</T>
                </P>
              ) : null}
            </V>
          );
        })}

        {user ? <T cls="mt-4 text-sm font-semibold text-white">{t.settings}</T> : null}
        {user && items !== null && !error && biz.length === 0 ? <T cls="text-sm text-slate-500">{t.none}</T> : null}
        {biz.map((b) => (
          <V key={b.id} cls={CARD}>
            <T cls="text-[15px] font-semibold text-white" numberOfLines={1}>{b.name}</T>
            <V cls="mt-2 flex flex-row items-center justify-between">
              <T cls="text-sm text-slate-300">{t.push}</T>
              <Switch value={b.push_enabled} onValueChange={(v) => void toggle(b, 'push_enabled', v)} />
            </V>
            <V cls="mt-1 flex flex-row items-center justify-between">
              <T cls="text-sm text-slate-300">{t.email}</T>
              <Switch value={b.email_enabled} onValueChange={(v) => void toggle(b, 'email_enabled', v)} />
            </V>
          </V>
        ))}
      </ScrollView>
    </View>
  );
}
