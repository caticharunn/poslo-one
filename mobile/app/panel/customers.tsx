import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../src/Icon';
import { Input, P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { parsePrice, priceLabel } from '../../src/panel/price';
import { plural } from '../../src/plural';
import { STAGE_LABEL, num, stageOf, type JobRow } from '../../src/shared/jobs';
import { categoryOf } from '../../src/shared/catalog';
import { isStayCategory } from '../../src/shared/stay';
import { fullDate } from '../../src/panel/dates';
import { useAccent } from '../../src/panel/theme';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Klijenti: prepisano iz app/dashboard/customers/page.tsx.

type Visit = { id: string; date: string; service: string; price: string; status: string };
type Customer = { key: string; name: string; email: string; phone: string; visits: Visit[]; completed: number; cancelled: number; lastReservation: string; totalSpent: number };
type SortMode = 'last' | 'spent' | 'visits';

const normalize = (v: unknown) => String(v || '').toLocaleLowerCase('bs').replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '');
const isCompleted = (v: unknown) => ['zavrseno', 'completed', 'finished'].includes(normalize(v));
const isCancelled = (v: unknown) => ['otkazano', 'odbijeno', 'cancelled', 'canceled', 'isteklo', 'expired'].includes(normalize(v));
const money = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const formatDate = (v: string) => (v && !Number.isNaN(new Date(v).getTime()) ? fullDate(new Date(v)) : '-');
function waNumber(phone: string) {
  let d = phone.replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `387${d.slice(1)}`;
  return d;
}
function tagsOf(c: Customer) {
  const tags: { label: string; tone: string; text: string }[] = [];
  if (c.visits.length === 1) tags.push({ label: 'Novi', tone: 'border-blue-500/25 bg-blue-500/10', text: 'text-blue-300' });
  if (c.completed >= 3) tags.push({ label: 'Stalni', tone: 'border-emerald-500/25 bg-emerald-500/10', text: 'text-emerald-300' });
  const last = c.lastReservation ? new Date(c.lastReservation).getTime() : 0;
  if (last && Date.now() - last > 60 * 24 * 60 * 60 * 1000) tags.push({ label: 'Neaktivan 60+ dana', tone: 'border-amber-500/25 bg-amber-500/10', text: 'text-amber-300' });
  return tags;
}
const Tag = ({ t }: { t: ReturnType<typeof tagsOf>[number] }) => <V cls={`rounded-full border px-2 py-0.5 ${t.tone}`}><T cls={`text-[10px] font-semibold ${t.text}`}>{t.label}</T></V>;
const INPUT = 'w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';

// Klijenti iz rezervacija (grupisano po nalogu, e-mailu, telefonu ili imenu).
function groupCustomers(rows: unknown): Customer[] {
  const grouped = new Map<string, Customer>();
  for (const r of (Array.isArray(rows) ? rows : []) as any[]) {
    const email = String(r.customer_email || '').trim();
    const phone = String(r.customer_phone || '').trim();
    const name = String(r.customer_name || 'Klijent').trim();
    const key = r.user_id || email.toLocaleLowerCase('bs') || phone || name.toLocaleLowerCase('bs');
    const cur: Customer = grouped.get(key) || { key, name, email, phone, visits: [], completed: 0, cancelled: 0, lastReservation: '', totalSpent: 0 };
    const bookedAt = String(r.reservation_date || r.created_at || '');
    cur.visits.push({ id: String(r.id), date: bookedAt, service: String(r.service_name || 'Usluga'), price: priceLabel(r.price, '-'), status: String(r.status || 'Aktivno') });
    if (bookedAt > cur.lastReservation) cur.lastReservation = bookedAt;
    if (isCompleted(r.status)) { cur.completed += 1; cur.totalSpent += parsePrice(r.price); }
    if (isCancelled(r.status)) cur.cancelled += 1;
    if (!cur.email && email) cur.email = email;
    if (!cur.phone && phone) cur.phone = phone;
    if (cur.name === 'Klijent' && name !== 'Klijent') cur.name = name;
    grouped.set(key, cur);
  }
  return [...grouped.values()];
}

// Firme na upit nemaju rezervacije: klijenti se prave iz poslova (isti telefon ili e-mail = isti klijent).
type JobIn = JobRow & { id: string; name?: string | null; phone?: string | null; email?: string | null; service?: string | null };
const digits = (v: string) => waNumber(v).replace(/^387/, '');
function withJobs(base: Customer[], rows: unknown): Customer[] {
  const list = base.map((c) => ({ ...c, visits: [...c.visits] }));
  for (const j of (Array.isArray(rows) ? rows : []) as JobIn[]) {
    const email = String(j.email || '').trim();
    const phone = String(j.phone || '').trim();
    const name = String(j.name || 'Klijent').trim() || 'Klijent';
    const mail = email.toLocaleLowerCase('bs');
    let cur = list.find((c) => (mail && c.email.toLocaleLowerCase('bs') === mail) || (phone && c.phone && digits(c.phone) === digits(phone)) || (!mail && !phone && !c.email && !c.phone && c.name === name));
    if (!cur) {
      cur = { key: mail || phone || name.toLocaleLowerCase('bs'), name, email, phone, visits: [], completed: 0, cancelled: 0, lastReservation: '', totalSpent: 0 };
      list.push(cur);
    }
    const stage = stageOf(j);
    const at = j.finished_on ? `${j.finished_on}T12:00:00` : String(j.created_at || '');
    const amount = j.paid ?? j.quote;
    cur.visits.push({ id: `j-${j.id}`, date: at, service: String(j.service || 'Posao'), price: amount != null && amount !== '' ? money(num(amount)) : '-', status: STAGE_LABEL[stage] });
    if (at > cur.lastReservation) cur.lastReservation = at;
    if (stage === 'done') { cur.completed += 1; cur.totalSpent += num(j.paid); }
    if (stage === 'lost') cur.cancelled += 1;
    if (!cur.email && email) cur.email = email;
    if (!cur.phone && phone) cur.phone = phone;
  }
  return list;
}

export default function Customers() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const jobsMode = !!business.jobs_enabled;
  const stayMode = !jobsMode && isStayCategory(categoryOf(business.category));
  const forms: [string, string, string] = jobsMode ? ['posao', 'posla', 'poslova'] : stayMode ? ['boravak', 'boravka', 'boravaka'] : ['rezervacija', 'rezervacije', 'rezervacija'];
  const lastLabel = jobsMode ? 'Zadnji posao' : stayMode ? 'Zadnji boravak' : 'Zadnji termin';
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const [customers, setCustomers] = useState<Customer[]>(() => {
    const base = groupCustomers(cachedJson<{ reservations?: unknown }>('/api/dashboard')?.reservations);
    return jobsMode ? withJobs(base, cachedJson<{ inquiries?: unknown }>('/api/dashboard/inquiries')?.inquiries) : base;
  });
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries((cachedJson<{ notes?: { customer_key: string; note: string }[] }>('/api/dashboard/customer-notes')?.notes || []).map((x) => [x.customer_key, x.note])));
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('last');
  const [loading, setLoading] = useState(() => !cachedJson('/api/dashboard'));
  const [error, setError] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [draft, setDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteMessage, setNoteMessage] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const response = await dashFetch('/api/dashboard');
        const result = await response.json();
        if (response.status === 401) throw new Error('Prijavite se ponovo za pregled klijenata.');
        if (!response.ok) throw new Error(result.error || 'Klijente nije moguće učitati.');
        const base = groupCustomers(result.reservations);
        if (jobsMode) {
          const jr = await dashFetch('/api/dashboard/inquiries');
          const jobs = await jr.json().catch(() => ({}));
          if (!jr.ok) throw new Error(jobs.error || 'Klijente nije moguće učitati.');
          setCustomers(withJobs(base, jobs.inquiries));
        } else setCustomers(base);
        try {
          const nr = await dashFetch('/api/dashboard/customer-notes');
          if (nr.ok) { const n = await nr.json(); setNotes(Object.fromEntries((n.notes || []).map((x: { customer_key: string; note: string }) => [x.customer_key, x.note]))); }
        } catch { /* bilješke nisu kritične */ }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Klijente nije moguće učitati.');
      } finally {
        setLoading(false);
      }
    })();
  }, [jobsMode]);

  const visibleCustomers = useMemo(() => {
    const term = normalize(search);
    return customers.filter((c) => normalize(`${c.name} ${c.email} ${c.phone}`).includes(term))
      .sort((a, b) => (sort === 'spent' ? b.totalSpent - a.totalSpent : sort === 'visits' ? b.visits.length - a.visits.length : b.lastReservation.localeCompare(a.lastReservation)));
  }, [customers, search, sort]);
  const returning = customers.filter((c) => c.visits.length >= 2).length;
  const best = [...customers].sort((a, b) => b.totalSpent - a.totalSpent)[0];
  const selected = customers.find((c) => c.key === selectedKey) || null;

  const open = (key: string) => { setSelectedKey(key); setDraft(notes[key] || ''); setNoteMessage(''); };

  const saveNote = async () => {
    if (!selected) return;
    setSavingNote(true); setNoteMessage('');
    try {
      const response = await dashFetch('/api/dashboard/customer-notes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customer_key: selected.key, note: draft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Bilješku nije moguće sačuvati.');
      setNotes((cur) => ({ ...cur, [selected.key]: draft.trim() }));
      setNoteMessage('Bilješka je sačuvana.');
    } catch (err) {
      setNoteMessage(err instanceof Error ? err.message : 'Bilješku nije moguće sačuvati.');
    } finally {
      setSavingNote(false);
    }
  };
  const statusTone = (s: string) => (isCancelled(s) ? 'text-red-300' : isCompleted(s) ? 'text-blue-300' : normalize(s) === 'potvrdjeno' ? 'text-emerald-300' : 'text-amber-300');

  // Duga lista klijenata: crta se samo ono što je na ekranu (FlatList), a ne svi odjednom.
  const renderRow = ({ item: c, index: i }: { item: Customer; index: number }) => {
    const last = i === visibleCustomers.length - 1;
    return (
      <P onPress={() => open(c.key)} cls={`flex flex-row flex-wrap items-center gap-x-4 gap-y-2 border-x border-white/[0.06] bg-gray-900 px-4 py-3.5 ${i > 0 ? 'border-t border-t-white/[0.05]' : 'rounded-t-[14px] border-t border-t-white/[0.06]'} ${last ? 'rounded-b-[14px] border-b border-b-white/[0.06]' : ''}`}>
        <V cls="h-10 w-10 items-center justify-center rounded-full bg-blue-500/15"><T cls="text-sm font-bold text-blue-300">{c.name.slice(0, 1).toUpperCase()}</T></V>
        <V cls="min-w-0 flex-1">
          <V cls="flex flex-row flex-wrap items-center gap-1.5">
            <T cls="text-sm font-semibold text-white" numberOfLines={1}>{c.name}</T>
            {tagsOf(c).map((t) => <Tag key={t.label} t={t} />)}
            {notes[c.key] ? <V cls="h-1.5 w-1.5 rounded-full bg-blue-400" /> : null}
          </V>
          <T cls="text-xs text-slate-400" numberOfLines={1}>{c.phone || c.email || 'Kontakt nije naveden'}</T>
        </V>
        <V cls="w-full flex-row items-end justify-between pl-14">
          <V><T cls="text-xs font-semibold text-slate-200">{c.visits.length}</T><T cls="text-xs text-slate-400">{plural(c.visits.length, ...forms)}</T></V>
          <V><T cls="text-xs text-slate-200">{formatDate(c.lastReservation)}</T><T cls="text-xs text-slate-400">{lastLabel.toLocaleLowerCase('bs')}</T></V>
          <T cls="text-sm font-semibold text-emerald-400">{money(c.totalSpent)}</T>
        </V>
      </P>
    );
  };

  return (
    <>
    <FlatList
      data={loading ? [] : visibleCustomers}
      keyExtractor={(c) => c.key}
      renderItem={renderRow}
      initialNumToRender={12}
      windowSize={7}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24 }}
      ListHeaderComponent={
        <V cls="mb-5 gap-5">
      <V cls="gap-4">
        <V>
          <T display cls="text-3xl font-bold tracking-tight text-white">{stayMode ? 'Gosti' : 'Klijenti'}</T>
          <T cls="mt-1 text-sm text-slate-400">{jobsMode ? 'Svi koji su vam poslali upit ili za koje ste dodali posao.' : stayMode ? 'Gosti koji su rezervisali vaš smještaj.' : 'Klijenti koji su kod vas rezervisali termin.'} {stayMode ? 'Dodirnite gosta' : 'Dodirnite klijenta'} za historiju i bilješke.</T>
        </V>
        <V cls="min-h-12 flex flex-row items-center gap-3 rounded-[8px] bg-white/[0.05] px-4">
          <Icon name="search" size={16} color="#64748b" />
          <Input value={search} onChangeText={setSearch} placeholder="Pretraži ime, e-mail ili telefon" cls="flex-1 py-2.5 text-base text-white" />
        </V>
      </V>

      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{error}</T></V> : null}

      <V cls="gap-3">
        {[
          { label: stayMode ? 'Ukupno gostiju' : 'Ukupno klijenata', value: loading ? '...' : String(customers.length) },
          { label: `Vraćaju se (2+ ${forms[1]})`, value: loading ? '...' : `${returning}${customers.length ? ` (${Math.round((returning / customers.length) * 100)}%)` : ''}` },
          { label: stayMode ? 'Najbolji gost' : 'Najbolji klijent', value: loading ? '...' : best && best.totalSpent > 0 ? `${best.name} · ${money(best.totalSpent)}` : '-' },
        ].map((c) => (
          <V key={c.label} cls="rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
            <T cls="text-xs text-slate-400">{c.label}</T>
            <T cls="mt-1 text-xl font-bold text-white" numberOfLines={1}>{c.value}</T>
          </V>
        ))}
      </V>

      <V cls="flex flex-row flex-wrap items-center gap-2">
        <T cls="text-xs text-slate-400">Poredaj po:</T>
        {([['last', lastLabel], ['spent', 'Potrošeno'], ['visits', `Broj ${forms[2]}`]] as [SortMode, string][]).map(([value, label]) => (
          <P key={value} onPress={() => setSort(value)} cls={`rounded-full px-3.5 py-1.5 ${sort === value ? 'bg-blue-500' : 'border border-white/10'}`}>
            <T cls={`text-xs font-medium ${sort === value ? 'text-white' : 'text-slate-400'}`}>{label}</T>
          </P>
        ))}
      </V>

        </V>
      }
      ListEmptyComponent={
        <V cls="rounded-[14px] border border-white/[0.06] bg-gray-900">
          {loading ? <V cls="gap-3 p-4">{[0, 1, 2, 3].map((i) => <V key={i} cls="h-16 rounded-lg bg-white/5" />)}</V> : (
            <T cls="px-4 py-14 text-center text-sm text-slate-500">{search ? 'Nema rezultata pretrage.' : jobsMode ? 'Još nema klijenata. Pojavit će se čim stigne prvi upit ili dodate posao.' : stayMode ? 'Još nema gostiju. Pojavit će se čim stigne prva rezervacija.' : 'Još nema klijenata. Pojavit će se čim stigne prva rezervacija.'}</T>
          )}
        </V>
      }
    />
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelectedKey('')}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Pressable onPress={() => setSelectedKey('')} style={{ width: 24, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          {selected ? (
            <V cls="flex-1 border-l border-white/10 bg-gray-900" style={{ paddingTop: insets.top }}>
              <V cls="flex flex-row items-start justify-between gap-3 border-b border-white/[0.06] p-5">
                <V cls="flex min-w-0 flex-1 flex-row items-center gap-3">
                  <V cls="h-12 w-12 items-center justify-center rounded-full bg-blue-500/15"><T cls="text-base font-bold text-blue-300">{selected.name.slice(0, 1).toUpperCase()}</T></V>
                  <V cls="min-w-0 flex-1">
                    <T cls="text-lg font-semibold text-white" numberOfLines={1}>{selected.name}</T>
                    <T cls="text-xs text-slate-400" numberOfLines={1}>{selected.email || 'E-mail nije naveden'}</T>
                    <V cls="mt-1.5 flex flex-row flex-wrap gap-1.5">{tagsOf(selected).map((t) => <Tag key={t.label} t={t} />)}</V>
                  </V>
                </V>
                <P onPress={() => setSelectedKey('')} accessibilityLabel="Zatvori" cls="rounded-lg p-2"><Icon name="close" size={20} color="#9ca3af" /></P>
              </V>
              <ScrollView contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
                <V cls="flex flex-row gap-2">
                  {selected.phone ? <P onPress={() => Linking.openURL(`tel:${selected.phone.replace(/\s/g, '')}`)} cls="min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-lg border border-white/10"><Icon name="phone" size={16} color={A.b400} /><T cls="text-sm font-medium text-slate-200">Nazovi</T></P> : null}
                  {waNumber(selected.phone) ? <P onPress={() => Linking.openURL(`https://wa.me/${waNumber(selected.phone)}`)} cls="min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-lg border border-white/10"><Icon name="message" size={16} color="#34d399" /><T cls="text-sm font-medium text-slate-200">WhatsApp</T></P> : null}
                </V>
                <V cls="flex flex-row flex-wrap gap-3">
                  {[
                    [jobsMode ? 'Poslova' : stayMode ? 'Boravaka' : 'Rezervacija', String(selected.visits.length)], ['Završeno', String(selected.completed)], [jobsMode ? 'Odbijeno' : 'Otkazano', String(selected.cancelled)],
                    ['Potrošeno', money(selected.totalSpent)], [jobsMode ? 'Prosjek po poslu' : stayMode ? 'Prosjek po boravku' : 'Prosjek po terminu', selected.completed ? money(selected.totalSpent / selected.completed) : '-'],
                  ].map(([label, value]) => (
                    <V key={label} cls="items-center rounded-lg bg-white/[0.04] p-3" style={{ width: '30.5%' }}>
                      <T cls="text-center text-sm font-bold text-white">{value}</T>
                      <T cls="mt-0.5 text-center text-[11px] text-slate-400">{label}</T>
                    </V>
                  ))}
                </V>
                <V>
                  <T cls="text-sm font-semibold text-white">Bilješka</T>
                  <T cls="mt-0.5 text-xs text-slate-400">Vidite samo vi. {jobsMode ? 'Npr. adresa radova, dogovor, posebne želje.' : stayMode ? 'Npr. vrijeme dolaska, parking, posebne želje.' : 'Npr. alergije, omiljena usluga, dogovorena cijena.'}</T>
                  <Input value={draft} onChangeText={setDraft} maxLength={2000} multiline textAlignVertical="top" cls={`${INPUT} mt-3 min-h-[100px]`} />
                  <V cls="mt-3 flex flex-row items-center gap-3">
                    <P onPress={saveNote} disabled={savingNote || draft.trim() === (notes[selected.key] || '')} cls={`rounded-[10px] bg-blue-500 px-4 py-2.5 ${savingNote || draft.trim() === (notes[selected.key] || '') ? 'opacity-50' : ''}`}>
                      <T cls="text-sm font-semibold text-white">{savingNote ? 'Čuvanje...' : 'Sačuvaj bilješku'}</T>
                    </P>
                    {noteMessage ? <T cls={`flex-1 text-xs ${noteMessage.includes('sačuvana') ? 'text-emerald-400' : 'text-red-300'}`}>{noteMessage}</T> : null}
                  </V>
                </V>
                <V>
                  <T cls="mb-3 text-sm font-semibold text-white">{jobsMode ? 'Historija poslova' : stayMode ? 'Historija boravaka' : 'Historija termina'}</T>
                  <V cls="gap-2">
                    {[...selected.visits].sort((a, b) => b.date.localeCompare(a.date)).map((v) => (
                      <V key={v.id} cls="flex flex-row items-start justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2.5">
                        <V cls="min-w-0 flex-1"><T cls="text-sm font-medium text-white" numberOfLines={1}>{v.service}</T><T cls="text-xs text-slate-400">{formatDate(v.date)}</T></V>
                        <V cls="items-end"><T cls="text-sm font-semibold text-white">{v.price}</T><T cls={`text-[11px] font-medium ${statusTone(v.status)}`}>{v.status}</T></V>
                      </V>
                    ))}
                  </V>
                </V>
              </ScrollView>
            </V>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
