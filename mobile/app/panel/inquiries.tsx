import React, { useCallback, useEffect, useState } from 'react';
import NotifyCard from '../../src/NotifyCard';
import { Linking, RefreshControl, ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import JobsBoard, { type Job } from '../../src/panel/JobsBoard';
import { useAccent } from '../../src/panel/theme';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Upiti: prepisano iz app/dashboard/inquiries/page.tsx.

const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';

export default function Inquiries() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const { business, refresh } = useBusiness();
  const params = useLocalSearchParams<{ id?: string }>();
  const highlight = typeof params.id === 'string' ? params.id : null;
  const [modeBusy, setModeBusy] = useState(false);
  const cachedInq = cachedJson<{ inquiries?: Job[] }>('/api/dashboard/inquiries');
  const [items, setItems] = useState<Job[]>(Array.isArray(cachedInq?.inquiries) ? cachedInq!.inquiries! : []);
  const [loading, setLoading] = useState(!cachedInq);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState('');

  const api = useCallback(async (url: string, init: { method?: string; body?: unknown } = {}) => {
    const response = await dashFetch(url, { method: init.method || 'GET', headers: { 'Content-Type': 'application/json' }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) throw new Error('Prijavite se ponovo.');
    if (!response.ok) throw new Error(result.error || 'Izmjena nije uspjela.');
    return result as Record<string, unknown>;
  }, []);

  const load = useCallback(async () => {
    try {
      const result = await api('/api/dashboard/inquiries');
      setItems(Array.isArray(result.inquiries) ? (result.inquiries as Job[]) : []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upite nije moguće učitati.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);
  useEffect(() => { void load(); }, [load, business.id]);

  const setStatus = async (id: string, status: 'new' | 'handled') => {
    setUpdating(id);
    try {
      const result = await api('/api/dashboard/inquiries', { method: 'PATCH', body: { id, status } });
      setItems((cur) => cur.map((item) => (item.id === id ? (result.inquiry as Job) : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjena nije uspjela.');
    } finally {
      setUpdating('');
    }
  };

  const setMode = async (mode: 'on' | 'off') => {
    setModeBusy(true); setError('');
    try {
      await api('/api/dashboard', { method: 'PATCH', body: { name: business.name, jobs_mode: mode } });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Izmjena nije uspjela.');
    } finally {
      setModeBusy(false);
    }
  };

  const modeCard = (
    <V cls={`${PANEL} gap-3`}>
      <V cls="min-w-0">
        <T cls="text-sm font-semibold text-white">{business.jobs_enabled ? 'Vodite upite kao poslove' : 'Radite po ponudama?'}</T>
        <T cls="mt-0.5 text-xs text-gray-400">{business.jobs_enabled ? 'Faze, ponuda, avans, naplata i zarada po poslu. Možete se vratiti na običnu listu upita.' : 'Uključite „Poslove”: faze upita, ponuda, avans, naplata i čista zarada po poslu.'}</T>
      </V>
      <P disabled={modeBusy} onPress={() => setMode(business.jobs_enabled ? 'off' : 'on')} cls={`min-h-11 items-center justify-center rounded-xl bg-white/10 px-4 py-2.5 ${modeBusy ? 'opacity-50' : ''}`}>
        <T cls="text-sm font-semibold text-white">{modeBusy ? 'Spremam…' : business.jobs_enabled ? 'Obična lista upita' : 'Uključi Poslove'}</T>
      </P>
    </V>
  );
  const errorBox = error ? <V cls="rounded-xl border border-red-500/30 bg-red-500/10 p-3"><T cls="text-sm text-red-300">{error}</T></V> : null;
  const refreshControl = <RefreshControl progressViewOffset={topSpace} refreshing={refreshing} tintColor={A.b500} onRefresh={() => { setRefreshing(true); void load(); }} />;

  if (business.jobs_enabled) {
    return (
      <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" refreshControl={refreshControl}>
        <NotifyCard kind="poslovi" />
        {loading ? <V cls={PANEL}><T cls="text-sm text-gray-400">Učitavanje poslova…</T></V> : (
          <JobsBoard items={items} setItems={(fn) => setItems((cur) => fn(cur))} api={api} highlight={highlight} hasReviewLink={Boolean(business.google_review_url)} />
        )}
        {errorBox}
        {modeCard}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} refreshControl={refreshControl}>
      <V>
        <T cls="text-xl font-bold text-white">Upiti</T>
        <T cls="mt-1 text-sm text-gray-400">Upiti s javnog profila nisu rezervacije i ne ulaze u prihod ni statistiku.</T>
      </V>
      {errorBox}
      {!loading && highlight && !items.some((i) => i.id === highlight) ? (
        <V cls="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3"><T cls="text-sm text-amber-200">Traženi upit nije pronađen u firmi „{business.name}“. Ako ste obavijest primili za drugu firmu, prijavite se na njen račun.</T></V>
      ) : null}
      {loading ? <V cls={PANEL}><T cls="text-sm text-gray-400">Učitavanje upita…</T></V> : items.length === 0 ? <V cls={PANEL}><T cls="text-sm text-gray-400">Još nema upita.</T></V> : (
        <V cls="gap-3">
          {items.map((item) => (
            <V key={item.id} cls={`${PANEL} ${highlight === item.id ? 'border-2 border-blue-500' : ''}`}>
              <V cls="flex flex-row flex-wrap items-start justify-between gap-2">
                <V cls="min-w-0 flex-1">
                  <T cls="font-semibold text-white">{item.name}</T>
                  <T cls="text-xs text-gray-400">{new Date(item.created_at).toLocaleString('bs-BA', { hour12: false })}{item.service ? ` · ${item.service}` : ''}</T>
                </V>
                <V cls={`rounded-full px-2.5 py-1 ${item.status === 'new' ? 'bg-blue-500/20' : 'bg-emerald-500/20'}`}>
                  <T cls={`text-xs font-semibold ${item.status === 'new' ? 'text-blue-300' : 'text-emerald-300'}`}>{item.status === 'new' ? 'Novi' : 'Riješen'}</T>
                </V>
              </V>
              <T cls="mt-3 text-sm text-gray-200">{item.message}</T>
              <V cls="mt-3 flex flex-row flex-wrap gap-2">
                <P onPress={() => Linking.openURL(`tel:${item.phone.replace(/[^\d+]/g, '')}`)} cls="min-h-11 justify-center rounded-xl border border-white/10 px-4 py-2.5"><T cls="text-sm text-white">Nazovi {item.phone}</T></P>
                {item.email ? <P onPress={() => Linking.openURL(`mailto:${item.email}`)} cls="min-h-11 justify-center rounded-xl border border-white/10 px-4 py-2.5"><T cls="text-sm text-white">{item.email}</T></P> : null}
                <P disabled={updating === item.id} onPress={() => setStatus(item.id, item.status === 'new' ? 'handled' : 'new')} cls={`min-h-11 justify-center rounded-xl bg-white/10 px-4 py-2.5 ${updating === item.id ? 'opacity-50' : ''}`}>
                  <T cls="text-sm font-semibold text-white">{item.status === 'new' ? 'Označi riješenim' : 'Vrati u nove'}</T>
                </P>
              </V>
            </V>
          ))}
        </V>
      )}
      {modeCard}
    </ScrollView>
  );
}
