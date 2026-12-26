import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { P, T, V } from '../../src/ui';
import { count } from '../../src/plural';
import { cachedJson, dashFetch } from '../../src/panel/business';
import { useAccent } from '../../src/panel/theme';
import { HIDE_PRICING } from '../../src/store';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Paket i plaćanje: prepisano iz app/dashboard/paket/page.tsx, verzija za aplikaciju (store-only):
// u aplikaciji se vidi paket i do kada vrijedi, a plaćanje i promjena paketa nisu dostupni (pravila App Storea i Google Playa).

type Status = {
  plan: 'starter' | 'pro'; planUntil: string | null; billingStatus: string | null; billingProvider: string | null; hasSubscription: boolean;
  provider: 'dodo' | 'lemonsqueezy' | 'paypal' | null; testMode: boolean; trialDaysLeft: number; requiresPayment: boolean;
  bank: unknown | null; paypal: { enabled: boolean; sandbox: boolean; live: boolean }; accessUntil: string | null;
};
const MONTHS = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
const fmt = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const STATUS_TEXT: Record<string, string> = {
  active: 'Aktivna', pending: 'Čeka potvrdu', paid: 'Plaćeno unaprijed', bank_pending: 'Čeka uplatu', cancelled: 'Otkazana', suspended: 'Zaustavljena (neuspjela naplata)', expired: 'Istekla',
};
const planName = (p: string | null | undefined) => (p === 'pro' ? 'Pro' : 'Starter');
const days = (n: number) => count(Math.max(0, n), 'dan', 'dana', 'dana');
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';

export default function BillingPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const [s, setS] = useState<Status | null>(() => cachedJson<Status>('/api/billing/status') || null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await dashFetch('/api/billing/status');
      if (!res.ok) throw new Error('status');
      setS((await res.json()) as Status);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const provider = s?.billingProvider || null;
  const active = s?.billingStatus === 'active';
  const dodoSub = provider === 'dodo' && !!s?.hasSubscription;
  const onBank = provider === 'bank';
  const free = provider === 'free';
  const paidOnce = provider === 'paypal_once' && s?.billingStatus === 'paid';
  const untilMs = s?.accessUntil ? Date.parse(s.accessUntil) : NaN;
  const daysLeft = Number.isFinite(untilMs) ? Math.ceil((untilMs - Date.now()) / 86400000) : null;
  const paypalOn = !!s?.paypal.enabled && s.paypal.live;
  const cardEnabled = s?.provider === 'dodo' || s?.provider === 'lemonsqueezy' || paypalOn;
  const bankEnabled = !!s?.bank;
  const dodo = s?.provider === 'dodo';

  let summary = 'Nemate aktivnu pretplatu.';
  if (s) {
    if (free) summary = 'Trajno besplatan pristup. Ništa ne plaćate.';
    else if (paidOnce && s.planUntil) summary = `Plaćeno do ${fmt(s.planUntil)}. Nema automatskog obnavljanja${daysLeft !== null && daysLeft <= 7 ? ` – ističe za ${days(daysLeft)}. Za produženje nam pišite na info@poslo.one.` : ', podsjetit ćemo vas prije isteka.'}`;
    else if (dodoSub && active && s.planUntil) summary = s.trialDaysLeft > 0 ? `Besplatni period traje još ${days(s.trialDaysLeft)}. Prva naplata oko ${fmt(s.planUntil)}.` : `Sljedeća naplata oko ${fmt(s.planUntil)}.`;
    else if (s.billingStatus === 'cancelled' && s.planUntil) summary = `Pretplata je otkazana. Paket vrijedi do ${fmt(s.planUntil)}.`;
    else if (onBank && active && s.planUntil) summary = `Plaćeno uplatnicom do ${fmt(s.planUntil)}.`;
    else if (onBank) summary = `Plaćanje uplatnicom. ${s.planUntil ? `Paket vrijedi do ${fmt(s.planUntil)}, a uplata se potvrđuje kad stigne na račun.` : 'Uplata se potvrđuje kad stigne na račun.'}`;
    else if (active && s.planUntil) summary = `Sljedeća naplata oko ${fmt(s.planUntil)}.`;
    else if (s.billingStatus === 'suspended') summary = 'Naplata nije uspjela. Pišite nam na info@poslo.one da je riješimo.';
    else if (s.requiresPayment) summary = 'Besplatni period je istekao. Vaši podaci su sačuvani. Za nastavak nam pišite na info@poslo.one.';
    else if (!provider && s.accessUntil && daysLeft !== null && daysLeft > 0) summary = `Besplatni period traje do ${fmt(s.accessUntil)} (još ${days(daysLeft)}).`;
    else if (s.trialDaysLeft > 0) summary = `Besplatni period traje još ${days(s.trialDaysLeft)}.`;
  }
  // iOS: samo stanje paketa, bez naplate, kartica i poziva na kupovinu (pravila App Storea).
  if (s && HIDE_PRICING) {
    if (free) summary = 'Trajno besplatan pristup.';
    else if (s.requiresPayment) summary = 'Pristup panelu trenutno nije aktivan. Vaši podaci su sačuvani.';
    else if (s.trialDaysLeft > 0) summary = `Besplatni period traje još ${days(s.trialDaysLeft)}.`;
    else if (!provider && s.accessUntil && daysLeft !== null && daysLeft > 0) summary = `Besplatni period traje do ${fmt(s.accessUntil)}.`;
    else if (s.planUntil) summary = `Paket vrijedi do ${fmt(s.planUntil)}.`;
    else summary = 'Paket je aktivan.';
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} refreshControl={<RefreshControl progressViewOffset={topSpace} refreshing={refreshing} tintColor={A.b500} onRefresh={() => { setRefreshing(true); void load(); }} />}>
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">{HIDE_PRICING ? 'Paket' : 'Paket i plaćanje'}</T>
        <T cls="mt-1 text-sm text-slate-400">{HIDE_PRICING ? 'Ovdje vidite koji paket imate i do kada vrijedi.' : 'Ovdje vidite koji paket imate i do kada vrijedi. Uputstvo za uplatu smo vam poslali na e-mail, a podsjetimo vas i 7, 3 i 1 dan prije isteka.'}</T>
      </V>
      {!HIDE_PRICING && s?.testMode && dodo ? (
        <V cls="rounded-lg border border-violet-500/30 bg-violet-500/10 p-3"><T cls="text-xs text-violet-200">Probni način: plaćanja nisu stvarna i ne naplaćuje se pravi novac. Za probu koristite testnu karticu 4242 4242 4242 4242.</T></V>
      ) : null}
      <V cls={PANEL}>
        <T cls="text-xs font-medium uppercase tracking-wider text-slate-400">Trenutno</T>
        {!s && failed ? (
          <V cls="mt-2 gap-3">
            <T cls="text-sm text-slate-300">Podatke o paketu nije moguće učitati. Provjerite internet i pokušajte ponovo.</T>
            <P onPress={() => { setFailed(false); void load(); }} cls="self-start rounded-[10px] bg-blue-500 px-4 py-2.5"><T cls="text-sm font-semibold text-white">Pokušaj ponovo</T></P>
          </V>
        ) : !s ? <V cls="mt-3 h-12 rounded-lg bg-white/5" /> : (
          <V cls="mt-2">
            <T display cls="text-2xl font-bold text-white">
              {planName(s.plan)}
              {s.billingStatus && !free && !HIDE_PRICING ? <T cls="text-sm font-medium text-slate-300">{'   '}· {onBank ? 'Uplatnica' : 'Pretplata'}: {STATUS_TEXT[s.billingStatus] || s.billingStatus}</T> : null}
            </T>
            <T cls="mt-1 text-sm text-slate-400">{summary}</T>
          </V>
        )}
      </V>
      {s && !HIDE_PRICING && !cardEnabled && !bankEnabled ? <T cls="text-xs text-slate-500">Online plaćanje još nije uključeno. Za aktivaciju paketa nas kontaktirajte.</T> : null}
    </ScrollView>
  );
}
