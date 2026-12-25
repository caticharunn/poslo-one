import { count } from '../plural';
import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import Icon from '../Icon';
import { Input, P, T, V, LG } from '../ui';
import { cachedJson, dashFetch, useBusiness } from './business';
import { categoryOf } from '../shared/catalog';
import { panelModeOf } from '../shared/panelMode';
import { usePref } from './prefs';
import QR from './QR';
import { summarizeJobs, type JobRow } from '../shared/jobs';
import { useAccent } from './theme';

// Kartice kontrolne ploče: BookingLinkCard, MonthlyGoal, JobsSummaryCard (prepisano iz app/dashboard/_components).

const BTN = 'min-h-10 flex-row items-center justify-center gap-2 rounded-[10px] border border-white/10 bg-white/[0.04] px-3.5';
const INPUT = 'mt-2 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const fmt = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;

// Tekst kartice zavisi od vrste firme: termini, smještaj ili upiti.
const LINK_TEXT = {
  termini: { title: 'Link za rezervacije', hint: 'Zalijepite link na kojem klijenti zakazuju termin', wa: 'Zakažite termin online', qr: 'Klijent skenira telefonom i odmah zakaže.' },
  smjestaj: { title: 'Link za rezervacije', hint: 'Zalijepite link na kojem gosti rezervišu smještaj', wa: 'Rezervišite smještaj online', qr: 'Gost skenira telefonom i odmah rezerviše.' },
  poslovi: { title: 'Link za upite', hint: 'Zalijepite link na kojem vam klijenti šalju upite', wa: 'Pošaljite nam upit online', qr: 'Klijent skenira telefonom i odmah pošalje upit.' },
};

export function BookingLinkCard({ link, defaultLink = '', onSave }: { link: string; defaultLink?: string; onSave: (l: string) => void }) {
  const A = useAccent();
  const { business } = useBusiness();
  const text = LINK_TEXT[panelModeOf(categoryOf(business.category), business.jobs_enabled)];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const isEditing = editing || !link;
  const save = () => {
    let value = draft.trim();
    if (!value) return;
    if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
    onSave(value);
    setEditing(false);
  };
  const copy = async () => {
    try { await Clipboard.setStringAsync(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* nedostupno */ }
  };
  return (
    <V cls={PANEL}>
      <V cls="mb-4 flex flex-row items-start gap-3">
        <V cls="h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10"><Icon name="link" size={16} color={A.b400} /></V>
        <V cls="flex-1">
          <T cls="text-sm font-semibold text-white">{text.title}</T>
          <T cls="mt-0.5 text-xs text-slate-400">Podijelite ga na Instagramu i WhatsAppu ili odštampajte QR kod za radnju.</T>
        </V>
      </V>
      {isEditing ? (
        <V cls="gap-3">
          <V>
            <T cls="text-xs font-medium text-slate-300">{text.hint}</T>
            <Input cls={INPUT} keyboardType="url" autoCapitalize="none" value={draft} onChangeText={setDraft} onSubmitEditing={save} placeholder="https://poslo.one/..." />
          </V>
          <V cls="flex flex-row gap-2">
            <P disabled={!draft.trim()} onPress={save} cls={`rounded-[10px] bg-blue-500 px-4 py-2.5 ${draft.trim() ? '' : 'opacity-50'}`}><T cls="text-sm font-semibold text-white">Sačuvaj link</T></P>
            {link ? <P onPress={() => setEditing(false)} cls={BTN}><T cls="text-sm font-medium text-slate-200">Odustani</T></P> : null}
          </V>
        </V>
      ) : (
        <V cls="gap-4">
          <V cls="rounded-[8px] border border-white/10 bg-gray-950/70 px-3 py-2.5"><T cls="text-sm text-blue-300" numberOfLines={1}>{link}</T></V>
          <V cls="flex flex-row flex-wrap items-center gap-2">
            <P onPress={copy} cls={BTN}><Icon name={copied ? 'check' : 'copy'} size={16} color={A.b400} /><T cls="text-sm font-medium text-slate-200">{copied ? 'Kopirano' : 'Kopiraj'}</T></P>
            <P onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${text.wa}: ${link}`)}`)} cls={BTN}><Icon name="message" size={16} color="#34d399" /><T cls="text-sm font-medium text-slate-200">WhatsApp</T></P>
            <P onPress={() => setShowQr((v) => !v)} cls={BTN}><Icon name="qr" size={16} color={A.b400} /><T cls="text-sm font-medium text-slate-200">{showQr ? 'Sakrij QR' : 'QR kod'}</T></P>
            <P onPress={() => { setDraft(link); setEditing(true); }} cls="px-2 py-2"><T cls="text-xs font-medium text-slate-400">Promijeni link</T></P>
            {defaultLink && link !== defaultLink ? <P onPress={() => onSave('')} cls="px-2 py-2"><T cls="text-xs font-medium text-slate-400">Vrati zadani link</T></P> : null}
          </V>
          {showQr ? (
            <V cls="flex flex-row flex-wrap items-center gap-4">
              <V cls="rounded-xl bg-white p-2"><QR value={link} size={168} /></V>
              <V cls="flex-1 gap-2" style={{ minWidth: 160 }}>
                <T cls="text-xs text-slate-400">Odštampajte ga i stavite na izlog, vizit-kartu ili račun. {text.qr}</T>
                <P onPress={() => router.replace('/panel/qr-poster')} cls={`${BTN} self-start`}><T cls="text-sm font-medium text-slate-200">QR poster za print</T></P>
              </V>
            </V>
          ) : null}
        </V>
      )}
    </V>
  );
}

export function MonthlyGoal({ revenue, loading, businessId }: { revenue: number; loading: boolean; businessId: string }) {
  const A = useAccent();
  const [saved, setSaved] = usePref(`poslo-monthly-goal:${businessId}`);
  const goalNum = Number(saved);
  const goal = businessId && Number.isFinite(goalNum) && goalNum > 0 ? goalNum : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  useEffect(() => { setEditing(false); }, [businessId]);
  const save = () => {
    const value = Number(draft.replace(',', '.'));
    if (!businessId || !Number.isFinite(value) || value < 0) return;
    setSaved(String(value));
    setEditing(false);
  };
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const pct = goal > 0 ? Math.min(100, Math.round((revenue / goal) * 100)) : 0;
  const remaining = Math.max(0, goal - revenue);
  return (
    <V cls={PANEL}>
      <V cls="mb-5 flex flex-row items-center justify-between gap-3">
        <V cls="flex flex-row items-center gap-2.5">
          <V cls="h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10"><Icon name="target" size={16} color={A.b400} /></V>
          <T cls="text-sm font-semibold text-white">Mjesečni cilj</T>
        </V>
        {goal > 0 && !editing ? <P onPress={() => { setDraft(String(goal)); setEditing(true); }}><T cls="text-xs font-medium text-slate-400">Promijeni</T></P> : null}
      </V>
      {editing || goal === 0 ? (
        <V cls="gap-3">
          <V>
            <T cls="text-xs font-medium text-slate-300">Koliko KM prihoda želite ovaj mjesec?</T>
            <Input cls={INPUT} keyboardType="decimal-pad" value={draft} onChangeText={setDraft} onSubmitEditing={save} placeholder="npr. 2000" />
          </V>
          <P disabled={!draft.trim()} onPress={save} cls={`self-start rounded-[10px] bg-blue-500 px-4 py-2.5 ${draft.trim() ? '' : 'opacity-50'}`}><T cls="text-sm font-semibold text-white">Postavi cilj</T></P>
        </V>
      ) : (
        <V>
          <T cls="text-2xl font-bold text-white">{loading ? '...' : fmt(revenue)}<T cls="text-sm font-medium text-slate-400">{'  '}od {fmt(goal)}</T></T>
          <V cls="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10">
            {pct >= 100 ? <V cls="h-full rounded-full bg-emerald-500" style={{ width: '100%' }} /> : <LG colors={[A.b600, A.b400]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: `${pct}%`, borderRadius: 999 }} />}
          </V>
          <T cls="mt-3 text-xs text-slate-400">{pct >= 100 ? 'Cilj je ostvaren. Čestitamo!' : `${pct}% ostvareno. Do cilja fali ${fmt(remaining)}, ${daysLeft === 0 ? 'a danas je zadnji dan mjeseca' : `a do kraja mjeseca ${count(daysLeft, 'dan', 'dana', 'dana')}`}.`}</T>
        </V>
      )}
    </V>
  );
}

export function JobsSummaryCard({ onRevenue }: { onRevenue?: (n: number) => void }) {
  // Odmah iz keša, da brojevi ne bljesnu poslije učitavanja.
  const [sum, setSum] = useState<ReturnType<typeof summarizeJobs> | null>(() => {
    const c = cachedJson('/api/dashboard/inquiries');
    return Array.isArray(c?.inquiries) ? summarizeJobs(c.inquiries as JobRow[]) : null;
  });
  useEffect(() => {
    let stop = false;
    (async () => {
      const res = await dashFetch('/api/dashboard/inquiries').catch(() => null);
      const json = res?.ok ? await res.json().catch(() => null) : null;
      if (stop || !json) return;
      const s = summarizeJobs(Array.isArray(json.inquiries) ? (json.inquiries as JobRow[]) : []);
      setSum(s);
      onRevenue?.(s.monthRevenue);
    })();
    return () => { stop = true; };
  }, [onRevenue]);
  const tile = 'w-[48.5%] rounded-xl bg-white/[0.04] p-3';
  return (
    <V cls={PANEL}>
      <V cls="flex flex-row items-center justify-between gap-3">
        <T display cls="text-base font-bold text-white">Poslovi</T>
        <P onPress={() => router.replace('/panel/inquiries')}><T cls="text-sm font-semibold text-blue-300">Otvori →</T></P>
      </V>
      {!sum ? <V cls="mt-3 h-20 rounded-xl bg-white/5" /> : (
        <V cls="mt-3 flex flex-row flex-wrap justify-between gap-y-2">
          <V cls={tile}><T cls="text-[11px] text-gray-400">Čista zarada ovaj mjesec</T><T cls={`mt-0.5 text-lg font-bold ${sum.monthProfit < 0 ? 'text-red-300' : 'text-emerald-300'}`}>{fmt(sum.monthProfit)}</T></V>
          <V cls={tile}><T cls="text-[11px] text-gray-400">Čista zarada ove godine</T><T cls="mt-0.5 text-lg font-bold text-white">{fmt(sum.yearProfit)}</T></V>
          <V cls={tile}><T cls="text-[11px] text-gray-400">Klijenti duguju</T><T cls={`mt-0.5 text-lg font-bold ${sum.owed > 0 ? 'text-amber-300' : 'text-white'}`}>{fmt(sum.owed)}</T></V>
          <V cls={tile}><T cls="text-[11px] text-gray-400">U toku</T><T cls="mt-0.5 text-lg font-bold text-white">{sum.open}</T></V>
        </V>
      )}
    </V>
  );
}
