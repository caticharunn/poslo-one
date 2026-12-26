import React, { useMemo, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Input, P, T, V } from '../ui';
import { SheetModal } from '../motion';
import Icon from '../Icon';
import { count } from '../plural';
import { DateField } from './pickers';
import { localToday } from '../shared/reservationFlow';
import { JOB_STAGES, NEXT_STAGE, STAGE_LABEL, num, owedOf, profitOf, stageOf, summarizeJobs, type JobStage } from '../shared/jobs';

// Poslovi: prepisano iz app/dashboard/inquiries/JobsBoard.tsx.

export type Job = {
  id: string; name: string; phone: string; email: string | null; service: string | null; message: string; status: 'new' | 'handled'; created_at: string;
  stage: JobStage | null; quote: number | string | null; deposit: number | string | null; paid: number | string | null; costs: number | string | null;
  note: string | null; started_on: string | null; finished_on: string | null; source: 'web' | 'manual' | null; review_sent_at: string | null;
};
type Api = (url: string, init?: { method?: string; body?: unknown }) => Promise<Record<string, unknown>>;

const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const INPUT = 'w-full min-h-11 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white';
const BTN = 'min-h-11 justify-center rounded-xl px-4 py-2.5';
const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const money = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v));
const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('bs-BA') : '');
const STAGE_TONE: Record<JobStage, [string, string]> = {
  new: ['bg-blue-500/20', 'text-blue-300'], contacted: ['bg-sky-500/15', 'text-sky-300'], offer: ['bg-violet-500/20', 'text-violet-300'],
  agreed: ['bg-amber-500/20', 'text-amber-300'], done: ['bg-emerald-500/20', 'text-emerald-300'], lost: ['bg-white/10', 'text-gray-400'],
};
const NEXT_LABEL: Partial<Record<JobStage, string>> = { new: 'Javljeno klijentu', contacted: 'Ponuda poslana', offer: 'Dogovoreno', agreed: 'Posao završen' };
type Form = { id?: string; name: string; phone: string; email: string; service: string; message: string; stage: JobStage; quote: string; deposit: string; paid: string; costs: string; started_on: string; finished_on: string; note: string; manual: boolean };
const emptyForm: Form = { name: '', phone: '', email: '', service: '', message: '', stage: 'agreed', quote: '', deposit: '', paid: '', costs: '', started_on: '', finished_on: '', note: '', manual: true };
const FILTERS = [{ key: 'active', label: 'U toku' }, { key: 'done', label: 'Završeni' }, { key: 'lost', label: 'Odbijeni' }, { key: 'all', label: 'Svi' }] as const;

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <SheetModal max="92%" visible={visible} keyboard onClose={onClose}>
        <View style={{ flexShrink: 1 }}>
          <V cls="rounded-t-3xl border border-white/10 bg-gray-900" style={{ flexShrink: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: Math.max(20, insets.bottom) }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          </V>
        </View>
    </SheetModal>
  );
}

export default function JobsBoard({ items, setItems, api, highlight, hasReviewLink }: { items: Job[]; setItems: (fn: (cur: Job[]) => Job[]) => void; api: Api; highlight: string | null; hasReviewLink: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('active');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [askReview, setAskReview] = useState<Job | null>(null);

  const sum = useMemo(() => summarizeJobs(items), [items]);
  const shown = items.filter((j) => {
    const s = stageOf(j);
    if (filter === 'all') return true;
    if (filter === 'done') return s === 'done';
    if (filter === 'lost') return s === 'lost';
    return s !== 'done' && s !== 'lost';
  });
  const replace = (job: Job) => setItems((cur) => (cur.some((j) => j.id === job.id) ? cur.map((j) => (j.id === job.id ? job : j)) : [job, ...cur]));
  const maybeAskReview = (job: Job) => { if (stageOf(job) === 'done' && job.email && !job.review_sent_at && hasReviewLink) setAskReview(job); };

  const openEdit = (job: Job, stage?: JobStage) => setForm({
    id: job.id, name: job.name, phone: job.phone, email: job.email || '', service: job.service || '', message: job.message, stage: stage || stageOf(job),
    quote: money(job.quote), deposit: money(job.deposit), paid: stage === 'done' && job.paid == null ? money(job.quote) : money(job.paid), costs: money(job.costs),
    started_on: job.started_on || '', finished_on: job.finished_on || (stage === 'done' ? localToday() : ''), note: job.note || '', manual: job.source === 'manual',
  });
  const move = async (job: Job, stage: JobStage) => {
    if (stage === 'done') { openEdit(job, 'done'); return; }
    setBusy(job.id); setError('');
    try { const res = await api('/api/dashboard/inquiries', { method: 'PATCH', body: { id: job.id, stage } }); replace(res.inquiry as Job); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  };
  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) { setError('Upišite ime klijenta.'); return; }
    setBusy('form'); setError('');
    const amounts = { stage: form.stage, quote: form.quote, deposit: form.deposit, paid: form.paid, costs: form.costs, started_on: form.started_on || null, finished_on: form.finished_on || null, note: form.note };
    try {
      const res = form.id
        ? await api('/api/dashboard/inquiries', { method: 'PATCH', body: { id: form.id, ...amounts } })
        : await api('/api/dashboard/inquiries', { method: 'POST', body: { ...amounts, name: form.name, phone: form.phone, email: form.email, service: form.service, message: form.message } });
      const job = res.inquiry as Job;
      replace(job); setForm(null);
      setNotice(form.id ? 'Posao je sačuvan.' : 'Posao je dodan.');
      maybeAskReview(job);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  };
  const askRemove = () => Alert.alert('Obrisati ovaj posao?', 'Posao i svi upisani iznosi se brišu i ne mogu se vratiti.', [
    { text: 'Ne', style: 'cancel' },
    { text: 'Obriši', style: 'destructive', onPress: () => void remove() },
  ]);
  const remove = async () => {
    if (!form?.id) return;
    setBusy('form');
    try { await api(`/api/dashboard/inquiries?id=${form.id}`, { method: 'DELETE' }); setItems((cur) => cur.filter((j) => j.id !== form.id)); setForm(null); setNotice('Posao je obrisan.'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  };
  const sendReview = async (job: Job) => {
    setBusy('review'); setError('');
    try { const res = await api('/api/dashboard/inquiries', { method: 'POST', body: { action: 'review', id: job.id } }); if (res.inquiry) replace(res.inquiry as Job); setNotice(`Zahvala i molba za recenziju su poslane na ${job.email}.`); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); setAskReview(null); }
  };
  const set = (k: keyof Form) => (v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const formProfit = form ? num(form.paid) - num(form.costs) : 0;
  const field = (label: string, k: keyof Form, placeholder: string) => (
    <V cls="w-[48%] gap-1">
      <T cls="text-xs text-gray-400">{label}</T>
      <Input cls={INPUT} keyboardType="decimal-pad" placeholder={placeholder} value={form ? String(form[k]) : ''} onChangeText={set(k)} />
    </V>
  );
  // Datum se bira iz kalendara; "Ukloni" vraća prazno.
  const dateField = (label: string, k: 'started_on' | 'finished_on') => (
    <V cls="w-[48%] gap-1">
      <V cls="flex flex-row items-center justify-between">
        <T cls="text-xs text-gray-400">{label}</T>
        {form?.[k] ? <P onPress={() => set(k)('')} hitSlop={8}><T cls="text-xs font-semibold text-gray-400">Ukloni</T></P> : null}
      </V>
      <DateField value={form ? form[k] : ''} onChange={set(k)} cls="rounded-xl border border-white/10 bg-black/40 px-3" />
    </V>
  );

  return (
    <V cls="gap-5">
      <V cls="flex flex-row flex-wrap items-start justify-between gap-3">
        <V>
          <T cls="text-xl font-bold text-white">Poslovi</T>
          <T cls="mt-1 text-sm text-gray-400">Upiti, ponude i zarada po poslu na jednom mjestu.</T>
        </V>
        <P onPress={() => { setError(''); setForm({ ...emptyForm }); }} cls={`${BTN} bg-blue-600`}><T cls="text-sm font-semibold text-white">+ Dodaj posao</T></P>
      </V>

      <V cls="flex flex-row flex-wrap justify-between gap-y-3">
        {[
          { label: 'Čista zarada ovaj mjesec', value: km(sum.monthProfit), tone: sum.monthProfit < 0 ? 'text-red-300' : 'text-emerald-300', sub: `Naplaćeno ${km(sum.monthRevenue)} · ${count(sum.monthDone, 'posao', 'posla', 'poslova')}` },
          { label: 'Čista zarada ove godine', value: km(sum.yearProfit), tone: 'text-white', sub: `${count(sum.yearDone, 'posao', 'posla', 'poslova')} · prosjek ${km(sum.avgPerJob)}` },
          { label: 'Klijenti još duguju', value: km(sum.owed), tone: sum.owed > 0 ? 'text-amber-300' : 'text-white', sub: 'Dogovoreni poslovi, ponuda minus avans' },
          { label: 'Upiti pretvoreni u posao', value: `${sum.won} od ${sum.total}`, tone: 'text-white', sub: `${sum.open} u toku` },
        ].map((c) => (
          <V key={c.label} cls="w-[48.5%] min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
            <T cls="text-xs text-gray-400">{c.label}</T>
            <T cls={`mt-1 text-xl font-bold ${c.tone}`} numberOfLines={1} adjustsFontSizeToFit>{c.value}</T>
            <T cls="mt-0.5 text-[11px] text-gray-500">{c.sub}</T>
          </V>
        ))}
      </V>

      {error ? <V cls="rounded-xl border border-red-500/30 bg-red-500/10 p-3"><T cls="text-sm text-red-300">{error}</T></V> : null}
      {notice ? <V cls="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3"><T cls="text-sm text-emerald-200">{notice}</T></V> : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => (
          <P key={f.key} onPress={() => setFilter(f.key)} cls={`rounded-full px-4 py-2 ${filter === f.key ? 'bg-blue-600' : 'bg-white/[0.06]'}`}>
            <T cls={`text-sm font-semibold ${filter === f.key ? 'text-white' : 'text-gray-300'}`}>{f.label}</T>
          </P>
        ))}
      </ScrollView>

      {shown.length === 0 ? (
        <V cls={PANEL}><T cls="text-sm text-gray-400">{filter === 'active' ? 'Nema poslova u toku. Novi upiti s vašeg profila pojavit će se ovdje, a posao dogovoren telefonom dodajte dugmetom „+ Dodaj posao”.' : 'Ovdje još nema poslova.'}</T></V>
      ) : (
        <V cls="gap-3">
          {shown.map((job) => {
            const s = stageOf(job);
            const next = NEXT_STAGE[s];
            const owed = owedOf(job);
            const [tone, text] = STAGE_TONE[s];
            return (
              <V key={job.id} cls={`${PANEL} ${highlight === job.id ? 'border-2 border-blue-500' : ''}`}>
                <V cls="flex flex-row flex-wrap items-start justify-between gap-2">
                  <V cls="min-w-0 flex-1">
                    <T cls="font-semibold text-white">{job.name}</T>
                    <T cls="text-xs text-gray-400">{new Date(job.created_at).toLocaleDateString('bs-BA')}{job.service ? ` · ${job.service}` : ''}{job.source === 'manual' ? ' · dodano ručno' : ''}</T>
                  </V>
                  <V cls={`rounded-full px-2.5 py-1 ${tone}`}><T cls={`text-xs font-semibold ${text}`}>{STAGE_LABEL[s]}</T></V>
                </V>
                {job.message ? <T cls="mt-3 text-sm text-gray-200">{job.message}</T> : null}
                {job.quote != null || job.deposit != null || job.paid != null || job.costs != null ? (
                  <V cls="mt-3 flex flex-row flex-wrap gap-x-4 gap-y-1 rounded-xl bg-white/[0.03] px-3 py-2">
                    {job.quote != null ? <T cls="text-xs text-gray-300">Ponuda <T cls="font-bold text-white">{km(num(job.quote))}</T></T> : null}
                    {job.deposit != null ? <T cls="text-xs text-gray-300">Avans <T cls="font-bold text-white">{km(num(job.deposit))}</T></T> : null}
                    {s === 'agreed' && owed > 0 ? <T cls="text-xs text-amber-300">Duguje <T cls="font-bold">{km(owed)}</T></T> : null}
                    {job.paid != null ? <T cls="text-xs text-gray-300">Naplaćeno <T cls="font-bold text-white">{km(num(job.paid))}</T></T> : null}
                    {job.costs != null ? <T cls="text-xs text-gray-300">Troškovi <T cls="font-bold text-white">{km(num(job.costs))}</T></T> : null}
                    {s === 'done' && job.paid != null ? <T cls="text-xs text-emerald-300">Zarada <T cls="font-bold">{km(profitOf(job))}</T></T> : null}
                    {job.started_on || job.finished_on ? <T cls="text-xs text-gray-400">{[day(job.started_on), day(job.finished_on)].filter(Boolean).join(' – ')}</T> : null}
                  </V>
                ) : null}
                {job.note ? <T cls="mt-2 text-xs text-gray-400">Bilješka: {job.note}</T> : null}
                <V cls="mt-3 flex flex-row flex-wrap items-center gap-2">
                  {next ? <P disabled={busy === job.id} onPress={() => move(job, next)} cls={`${BTN} bg-blue-600 ${busy === job.id ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{NEXT_LABEL[s]} →</T></P> : null}
                  {job.phone ? <P onPress={() => Linking.openURL(`tel:${job.phone.replace(/[^\d+]/g, '')}`)} cls={`${BTN} border border-white/10`}><T cls="text-sm font-semibold text-white">Nazovi</T></P> : null}
                  {job.email ? <P onPress={() => Linking.openURL(`mailto:${job.email}`)} cls={`${BTN} border border-white/10`}><T cls="text-sm font-semibold text-white">E-mail</T></P> : null}
                  <P onPress={() => openEdit(job)} cls={`${BTN} bg-white/10`}><T cls="text-sm font-semibold text-white">Uredi</T></P>
                  {s !== 'lost' && s !== 'done' ? <P disabled={busy === job.id} onPress={() => move(job, 'lost')} cls={BTN}><T cls="text-sm font-semibold text-gray-400">Odbijeno</T></P> : null}
                  {s === 'done' && job.email && !job.review_sent_at && hasReviewLink ? <P onPress={() => setAskReview(job)} cls={`${BTN} border border-white/10`}><T cls="text-sm font-semibold text-white">Zatraži recenziju</T></P> : null}
                  {job.review_sent_at ? <T cls="text-xs text-gray-500">Molba za recenziju poslana</T> : null}
                </V>
              </V>
            );
          })}
        </V>
      )}

      <Sheet visible={!!form} onClose={() => busy !== 'form' && setForm(null)}>
        {form ? (
          <>
            <V cls="mb-4 flex flex-row items-center justify-between gap-3">
              <T cls="flex-1 text-lg font-bold text-white" numberOfLines={1}>{form.id ? form.name : 'Novi posao'}</T>
              <P onPress={() => setForm(null)} accessibilityLabel="Zatvori" cls="h-10 w-10 items-center justify-center rounded-full bg-white/[0.06]"><Icon name="close" size={18} color="#fff" /></P>
            </V>
            <V cls="gap-3">
              {!form.id ? (
                <>
                  <Input cls={INPUT} placeholder="Ime klijenta *" value={form.name} onChangeText={set('name')} />
                  <V cls="flex flex-row justify-between">
                    <Input cls={`${INPUT} w-[48.5%]`} placeholder="Telefon" keyboardType="phone-pad" value={form.phone} onChangeText={set('phone')} />
                    <Input cls={`${INPUT} w-[48.5%]`} placeholder="E-mail" keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={set('email')} />
                  </V>
                  <Input cls={INPUT} placeholder="Šta se radi (npr. iskop temelja)" value={form.service} onChangeText={set('service')} />
                </>
              ) : null}
              <V cls="gap-1">
                <T cls="text-xs text-gray-400">Faza</T>
                <V cls="flex flex-row flex-wrap gap-2">
                  {JOB_STAGES.map((st) => (
                    <P key={st} onPress={() => set('stage')(st)} cls={`rounded-full border px-3 py-2 ${form.stage === st ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-black/40'}`}>
                      <T cls={`text-xs font-semibold ${form.stage === st ? 'text-white' : 'text-gray-300'}`}>{STAGE_LABEL[st]}</T>
                    </P>
                  ))}
                </V>
              </V>
              <V cls="flex flex-row flex-wrap justify-between gap-y-2">
                {field('Ponuda (KM)', 'quote', '0')}
                {field('Avans (KM)', 'deposit', 'nije uzet')}
                {field('Naplaćeno ukupno (KM)', 'paid', 'kad završi')}
                {field('Troškovi (KM)', 'costs', 'materijal, radnici')}
                {dateField('Početak radova', 'started_on')}
                {dateField('Završetak', 'finished_on')}
              </V>
              {form.paid ? <T cls={`text-sm font-semibold ${formProfit < 0 ? 'text-red-300' : 'text-emerald-300'}`}>Čista zarada: {km(formProfit)}</T> : null}
              <Input cls={`${INPUT} min-h-20`} multiline textAlignVertical="top" placeholder="Bilješka (samo vi je vidite)" value={form.note} onChangeText={set('note')} />
              {error ? <T cls="text-sm text-red-300">{error}</T> : null}
              <V cls="flex flex-row flex-wrap justify-between gap-2 pt-1">
                {form.id && form.manual ? <P disabled={busy === 'form'} onPress={askRemove} cls={BTN}><T cls="text-sm font-semibold text-red-300">Obriši posao</T></P> : <V />}
                <V cls="flex flex-row gap-2">
                  <P onPress={() => setForm(null)} cls={`${BTN} bg-white/10`}><T cls="text-sm font-semibold text-white">Odustani</T></P>
                  <P disabled={busy === 'form'} onPress={save} cls={`${BTN} bg-blue-600 ${busy === 'form' ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{busy === 'form' ? 'Spremam…' : 'Sačuvaj'}</T></P>
                </V>
              </V>
            </V>
          </>
        ) : null}
      </Sheet>

      <Sheet visible={!!askReview} onClose={() => busy !== 'review' && setAskReview(null)}>
        {askReview ? (
          <>
            <T cls="text-lg font-bold text-white">Poslati zahvalu klijentu?</T>
            <T cls="mt-2 text-sm text-gray-300">{askReview.name} dobija e-mail na {askReview.email} sa zahvalom i molbom za Google recenziju. Šalje se samo jednom.</T>
            <V cls="mt-4 flex flex-row justify-end gap-2">
              <P disabled={busy === 'review'} onPress={() => setAskReview(null)} cls={`${BTN} bg-white/10`}><T cls="text-sm font-semibold text-white">Ne</T></P>
              <P disabled={busy === 'review'} onPress={() => sendReview(askReview)} cls={`${BTN} bg-blue-600`}><T cls="text-sm font-semibold text-white">{busy === 'review' ? 'Šaljem…' : 'Da, pošalji'}</T></P>
            </V>
          </>
        ) : null}
      </Sheet>
    </V>
  );
}
