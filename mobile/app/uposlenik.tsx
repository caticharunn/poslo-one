import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { supabase } from '../src/supabase';
import { SITE } from '../src/theme';
import { statusKind } from '../src/shared/reservationFlow';

// "Moj raspored" za uposlenika: prepisano iz app/uposlenik/page.tsx (isti API /api/uposlenik).
type Reservation = { id: string; customer_name: string; customer_phone: string | null; service_name: string; reservation_date: string; status: string; price: string | null };
type Data = {
  business: { name: string } | null;
  employee: { name: string; title: string | null } | null;
  can_edit?: boolean;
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
  const [token, setToken] = useState('');

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return setState('login');
    setToken(session.access_token);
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
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"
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
        <T cls="text-[11px] text-slate-500">{data.can_edit ? 'Vlasnik vam je dozvolio da sami uređujete usluge i cijene (dobija obavijest o izmjenama). Termine potvrđuje i mijenja vlasnik.' : 'Cijene i usluge određuje vlasnik firme. Termine potvrđuje i mijenja vlasnik.'}</T>
      </V>
      {data.can_edit && token ? <MyServicesEditor token={token} onSaved={() => { void load(); }} /> : null}
    </>,
  );
}

// Uposlenik s dozvolom: prepisano iz app/uposlenik/page.tsx (MyServicesEditor), isti API /api/uposlenik/usluge.
type FirmService = { id: string; name: string; price: number | null; price_on_request?: boolean | null; duration: string | null };
type Row = { on: boolean; price: string; duration: string };
const INP = 'flex-1 rounded-md bg-white/[0.05] px-2 py-2 text-sm text-white';

function Check({ on }: { on: boolean }) {
  return <V cls={`h-5 w-5 items-center justify-center rounded border ${on ? 'border-blue-500 bg-blue-500' : 'border-white/30'}`}>{on ? <T cls="text-[11px] font-bold text-white">✓</T> : null}</V>;
}

function MyServicesEditor({ token, onSaved }: { token: string; onSaved: () => void }) {
  const [firm, setFirm] = useState<FirmService[]>([]);
  const [own, setOwn] = useState<FirmService[]>([]);
  const [all, setAll] = useState(true);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [draft, setDraft] = useState({ name: '', price: '', duration: '' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch(`${SITE}/api/uposlenik/usluge`, { headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return setNote({ ok: false, text: result.error || 'Usluge nije moguće učitati.' });
    const offers: { service_id: string; price: number | null; duration: string | null }[] = result.offers || [];
    setFirm(result.services || []);
    setOwn(result.own || []);
    setAll(offers.length === 0);
    const next: Record<string, Row> = {};
    for (const s of (result.services || []) as FirmService[]) {
      const o = offers.find((x) => x.service_id === s.id);
      next[s.id] = { on: offers.length === 0 || !!o, price: o?.price != null ? String(o.price) : '', duration: o?.duration || '' };
    }
    setRows(next);
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const send = async (method: string, body: unknown, done: string) => {
    setBusy(true); setNote(null);
    try {
      const response = await fetch(`${SITE}/api/uposlenik/usluge`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Izmjenu nije moguće sačuvati.');
      setNote({ ok: true, text: done });
      await load();
      onSaved();
      return true;
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'Izmjenu nije moguće sačuvati.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <V cls="gap-4 rounded-2xl border border-blue-500/25 bg-blue-500/5 p-4">
      <T cls="text-lg font-bold text-white">Uredi moje usluge</T>
      {note ? <V cls={`rounded-lg border p-3 ${note.ok ? 'border-emerald-800 bg-emerald-950/40' : 'border-red-800 bg-red-950/50'}`}><T cls={`text-sm ${note.ok ? 'text-emerald-200' : 'text-red-200'}`}>{note.text}</T></V> : null}
      <P onPress={() => setAll(!all)} cls="flex-row items-center gap-2" accessibilityRole="checkbox" accessibilityState={{ checked: all }}><Check on={all} /><T cls="flex-1 text-sm text-white">Radim sve usluge firme po osnovnoj cijeni</T></P>
      {!all ? (
        <V cls="gap-2">
          <T cls="text-[11px] text-slate-500">Označite šta radite. Cijenu i trajanje upišite samo ako su drugačiji od osnovnih.</T>
          {firm.map((s) => {
            const row = rows[s.id] || { on: false, price: '', duration: '' };
            const set = (patch: Partial<Row>) => setRows((r) => ({ ...r, [s.id]: { ...row, ...patch } }));
            return (
              <V key={s.id} cls="gap-1.5 border-t border-white/5 pt-2">
                <P onPress={() => set({ on: !row.on })} cls="flex-row items-center gap-2" accessibilityRole="checkbox" accessibilityState={{ checked: row.on }}><Check on={row.on} /><T cls="flex-1 text-sm text-white" numberOfLines={1}>{s.name}</T></P>
                {row.on ? (
                  <V cls="flex-row gap-2 pl-7">
                    {!s.price_on_request ? <Input cls={INP} keyboardType="decimal-pad" placeholder={`${s.price ?? ''} KM`} value={row.price} onChangeText={(v) => set({ price: v })} accessibilityLabel={`Cijena za ${s.name}`} /> : null}
                    <Input cls={INP} placeholder={s.duration || '30 min'} value={row.duration} onChangeText={(v) => set({ duration: v })} accessibilityLabel={`Trajanje za ${s.name}`} />
                  </V>
                ) : null}
              </V>
            );
          })}
        </V>
      ) : null}
      <P onPress={() => send('PUT', all ? { all: true } : { items: firm.filter((s) => rows[s.id]?.on).map((s) => ({ service_id: s.id, price: rows[s.id].price.trim() || null, duration: rows[s.id].duration.trim() || null })) }, 'Vaše usluge su sačuvane. Vlasnik je obaviješten.')}
        disabled={busy} cls={`items-center rounded-lg bg-blue-500 py-2.5 ${busy ? 'opacity-60' : ''}`}><T cls="text-sm font-semibold text-white">{busy ? 'Spremanje...' : 'Sačuvaj usluge'}</T></P>

      <V cls="gap-2 border-t border-white/10 pt-4">
        <T cls="font-bold text-white">Moje posebne usluge</T>
        <T cls="text-[11px] text-slate-500">Usluge koje firma nema, a vi ih radite. Klijenti ih vide samo kad izaberu vas.</T>
        {own.map((s) => (
          <V key={s.id} cls="flex-row items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2">
            <T cls="flex-1 text-sm text-white" numberOfLines={1}>{s.name}<T cls="text-slate-500"> · {s.duration || '30 min'} · {s.price_on_request ? 'na upit' : `${s.price} KM`}</T></T>
            <P onPress={() => Alert.alert(`Obrisati uslugu ${s.name}?`, '', [{ text: 'Ne', style: 'cancel' }, { text: 'Obriši', style: 'destructive', onPress: () => { void send('DELETE', { id: s.id }, 'Usluga je obrisana.'); } }])} disabled={busy}><T cls="text-xs font-semibold text-red-300">Obriši</T></P>
          </V>
        ))}
        <Input cls={INP} maxLength={150} placeholder="Naziv, npr. Poliranje farova" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} accessibilityLabel="Naziv nove usluge" />
        <V cls="flex-row gap-2">
          <Input cls={INP} keyboardType="decimal-pad" placeholder="Cijena KM" value={draft.price} onChangeText={(v) => setDraft({ ...draft, price: v })} accessibilityLabel="Cijena nove usluge" />
          <Input cls={INP} placeholder="Trajanje, npr. 30 min" value={draft.duration} onChangeText={(v) => setDraft({ ...draft, duration: v })} accessibilityLabel="Trajanje nove usluge" />
        </V>
        <P onPress={async () => { if (!draft.name.trim()) return setNote({ ok: false, text: 'Unesite naziv usluge.' }); if (await send('POST', draft, 'Usluga je dodana. Vlasnik je obaviješten.')) setDraft({ name: '', price: '', duration: '' }); }}
          disabled={busy} cls="items-center rounded-lg border border-blue-500/40 py-2.5"><T cls="text-sm font-semibold text-blue-200">Dodaj uslugu</T></P>
      </V>
    </V>
  );
}
