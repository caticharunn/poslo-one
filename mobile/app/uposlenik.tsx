import React, { useCallback, useState } from 'react';
import { Linking, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { supabase } from '../src/supabase';
import { SITE } from '../src/theme';
import { statusKind } from '../src/shared/reservationFlow';

// "Moj raspored" za uposlenika: prepisano iz app/uposlenik/page.tsx (isti API /api/uposlenik).
type Reservation = { id: string; customer_name: string; customer_phone: string | null; service_name: string; reservation_date: string; status: string; price: string | null };
type Data = {
  business: { name: string } | null;
  employee: { name: string; title: string | null } | null;
  reservations: Reservation[];
  earnings: { thisMonth: number; lastMonth: number; completedThisMonth: number };
  services: { name: string; price: number | null; duration: string }[];
};
const KIND: Record<string, { text: string; cls: string; tc: string }> = {
  pending: { text: 'Na čekanju', cls: 'border-amber-500/30 bg-amber-500/10', tc: 'text-amber-200' },
  confirmed: { text: 'Potvrđeno', cls: 'border-emerald-500/30 bg-emerald-500/10', tc: 'text-emerald-200' },
  rescheduling: { text: 'Dogovor termina', cls: 'border-violet-500/30 bg-violet-500/10', tc: 'text-violet-200' },
};
const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dayLabel(key: string) {
  const now = new Date();
  if (key === iso(now)) return 'Danas';
  if (key === iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return 'Sutra';
  const [y, m, d] = key.split('-').map(Number);
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}.`;
}

export default function Uposlenik() {
  const col = useC();
  const [state, setState] = useState<'loading' | 'login' | 'not-employee' | 'error' | 'ok'>('loading');
  const [data, setData] = useState<Data | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return setState('login');
    try {
      const response = await fetch(`${SITE}/api/uposlenik`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) return setState('login');
      if (response.status === 403) return setState('not-employee');
      if (!response.ok) return setState('error');
      setData(result);
      setState('ok');
    } catch {
      setState('error');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const box = (children: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor="#fff" />}>
        {children}
      </ScrollView>
    </View>
  );

  if (state === 'loading') return box(<V cls="h-40 rounded-3xl bg-white/5" />);
  if (state === 'login') return box(
    <V cls="gap-4 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
      <T cls="text-2xl font-extrabold text-white">Moj raspored</T>
      <T cls="text-sm text-slate-400">Prijavite se e-mailom na koji vam je stigla pozivnica od firme.</T>
      <P onPress={() => router.push('/prijava')} cls="items-center rounded-xl bg-blue-600 py-3"><T cls="text-sm font-bold text-white">Prijava</T></P>
    </V>,
  );
  if (state === 'not-employee') return box(
    <V cls="gap-3 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
      <T cls="text-2xl font-extrabold text-white">Moj raspored</T>
      <T cls="text-sm text-slate-400">Ovaj nalog nije povezan ni s jednom firmom kao uposlenik. Zamolite vlasnika da vam pošalje pozivnicu na ovaj e-mail.</T>
    </V>,
  );
  if (state === 'error' || !data) return box(
    <V cls="rounded-xl border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">Raspored nije moguće učitati. Povucite prema dole da pokušate ponovo.</T></V>,
  );

  const now = Date.now();
  const upcoming = data.reservations.filter((r) => new Date(r.reservation_date).getTime() >= now - 3600000 && !['cancelled', 'expired', 'completed'].includes(statusKind(r.status)));
  const days = Array.from(new Set(upcoming.map((r) => String(r.reservation_date).slice(0, 10))));

  return box(
    <>
      <V>
        <T cls="text-xs font-bold uppercase tracking-widest text-blue-400">{data.business?.name || ''}</T>
        <T display cls="mt-1 text-3xl font-extrabold tracking-tight text-white">Moj raspored</T>
        <T cls="text-sm text-slate-400">{data.employee?.name}{data.employee?.title ? ` · ${data.employee.title}` : ''}</T>
      </V>

      <V cls="flex flex-row gap-3">
        <V cls="flex-1 rounded-2xl bg-white/[0.04] p-4">
          <T cls="text-xs text-slate-400">Zarada ovaj mjesec</T>
          <T cls="mt-1 text-2xl font-extrabold text-emerald-300">{km(data.earnings.thisMonth)}</T>
          <T cls="text-[11px] text-slate-500">{data.earnings.completedThisMonth} završenih termina</T>
        </V>
        <V cls="flex-1 rounded-2xl bg-white/[0.04] p-4">
          <T cls="text-xs text-slate-400">Prošli mjesec</T>
          <T cls="mt-1 text-2xl font-extrabold text-white">{km(data.earnings.lastMonth)}</T>
          <T cls="text-[11px] text-slate-500">Zbir završenih termina</T>
        </V>
      </V>

      <V cls="gap-3">
        <T cls="text-lg font-bold text-white">Moji termini</T>
        {days.length === 0 ? <V cls="rounded-2xl border border-white/10 bg-[#0b0f19] p-5"><T cls="text-sm text-slate-400">Nemate zakazanih termina.</T></V> : null}
        {days.map((d) => (
          <V key={d} cls="gap-2">
            <T cls="text-xs font-semibold text-slate-400">{dayLabel(d)}</T>
            {upcoming.filter((r) => String(r.reservation_date).slice(0, 10) === d).map((r) => {
              const k = KIND[statusKind(r.status)] || KIND.pending;
              return (
                <V key={r.id} cls="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-[#0b0f19] p-4">
                  <T cls="w-14 text-base font-extrabold text-violet-300">{String(r.reservation_date).slice(11, 16)}</T>
                  <V cls="min-w-0 flex-1">
                    <T cls="font-bold text-white" numberOfLines={1}>{r.customer_name}</T>
                    <T cls="text-xs text-slate-400" numberOfLines={1}>{r.service_name}{r.price ? ` · ${r.price}` : ''}</T>
                    {r.customer_phone ? <P onPress={() => Linking.openURL(`tel:${r.customer_phone}`)}><T cls="text-xs font-semibold text-blue-300">{r.customer_phone}</T></P> : null}
                  </V>
                  <V cls={`rounded-full border px-2.5 py-1 ${k.cls}`}><T cls={`text-[11px] font-bold ${k.tc}`}>{k.text}</T></V>
                </V>
              );
            })}
          </V>
        ))}
      </V>

      <V cls="gap-2">
        <T cls="text-lg font-bold text-white">Moje usluge</T>
        <V cls="rounded-2xl border border-white/10 bg-[#0b0f19]">
          {data.services.map((s, i) => (
            <V key={s.name} cls={`flex-row items-center justify-between px-4 py-3 ${i ? 'border-t border-white/5' : ''}`}>
              <T cls="flex-1 text-sm text-white" numberOfLines={1}>{s.name}<T cls="text-slate-500"> · {s.duration}</T></T>
              <T cls="text-sm font-bold text-blue-300">{s.price == null ? 'Na upit' : km(s.price)}</T>
            </V>
          ))}
        </V>
        <T cls="text-[11px] text-slate-500">Cijene i usluge određuje vlasnik firme. Termine potvrđuje i mijenja vlasnik.</T>
      </V>
    </>,
  );
}
