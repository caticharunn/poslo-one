import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { P, T, V, LG, useC } from '../src/ui';
import { useT } from '../src/lang';
import { HIDE_PRICING } from '../src/store';

// Za firme: isti sadržaj i redoslijed kao web stranica (components/promo/Promo.tsx, PromoZaFirme).
// iOS: bez cijena (pravila App Storea).

const TEXT = {
  bs: {
    badge: '30 dana besplatno',
    title: 'Prijavi svoj biznis',
    title2: 'i pusti klijente da sami zakazuju',
    sub: 'Frizeri, saloni, majstori, čišćenje, apartmani, treneri i još mnogo toga. Čime god da se baviš, POSLO ONE ti vodi termine.',
    cta: 'Prijavi biznis',
    stats: [
      { v: '30 dana', l: 'besplatno' },
      { v: '5 min', l: 'do prvog termina' },
      { v: '24/7', l: 'klijenti zakazuju' },
    ],
    stepsTitle: 'Kako krenuti',
    steps: [
      { title: 'Prijavi biznis', desc: 'Upiši naziv, grad i djelatnost. Traje minutu.' },
      { title: 'Otvori Moj panel', desc: 'Sve vodiš ovdje, u aplikaciji.' },
      { title: 'Dodaj usluge i radno vrijeme', desc: 'Klijenti odmah mogu zakazati.' },
    ],
    whyTitle: 'Šta dobiješ',
    cards: [
      { title: 'Manje poziva i poruka', desc: 'Klijenti vide slobodne termine i sami zakažu.' },
      { title: 'Nema duplih termina', desc: 'Sistem nikad ne pusti dva klijenta u isto vrijeme.' },
      { title: 'Sve s mobitela', desc: 'Termini, usluge, klijenti i obavijesti na jednom mjestu.' },
      { title: 'Uposlenici', desc: 'Svaki uposlenik ima svoj raspored i svoje termine.' },
      { title: 'Obavijest za svaki termin', desc: 'Telefon ti javi čim klijent zakaže ili otkaže.' },
      { title: 'Podaci su zaštićeni', desc: 'Samo ti vidiš svoje termine i klijente.' },
    ],
    plansTitle: 'Paketi',
    plansSub: 'Prvih 30 dana besplatno za oba paketa. Plaćaš unaprijed, bez automatske naplate. Uputstvo za uplatu dobiješ na e-mail čim prijaviš biznis.',
    perMonth: 'KM mjesečno',
    perYear: 'ili {y} KM godišnje (10% popusta)',
    popular: 'Preporučeno',
    plans: [
      { name: 'Starter', km: 15, year: 149, items: ['Online zakazivanje', 'Obavijesti za svaki termin', 'Panel za termine u aplikaciji'] },
      { name: 'Pro', km: 50, year: 495, items: ['Sve iz Startera', 'Sam uređuješ usluge i cijene', 'Radno vrijeme i godišnji odmor'] },
    ],
    endTitle: 'Kreni danas, 30 dana besplatno',
    endSub: 'Bez ugovora i bez kartice. Ako ti ne odgovara, jednostavno prestaneš.',
  },
  en: {
    badge: '30 days free',
    title: 'List your business',
    title2: 'and let clients book themselves',
    sub: 'Barbers, salons, tradespeople, cleaning, apartments, trainers and much more. Whatever you do, POSLO ONE manages your bookings.',
    cta: 'List your business',
    stats: [
      { v: '30 days', l: 'free' },
      { v: '5 min', l: 'to your first booking' },
      { v: '24/7', l: 'clients book' },
    ],
    stepsTitle: 'How to start',
    steps: [
      { title: 'List your business', desc: 'Enter the name, city and type. Takes a minute.' },
      { title: 'Open My panel', desc: 'You manage everything here, in the app.' },
      { title: 'Add services and hours', desc: 'Clients can book right away.' },
    ],
    whyTitle: 'What you get',
    cards: [
      { title: 'Fewer calls and messages', desc: 'Clients see free slots and book themselves.' },
      { title: 'No double bookings', desc: 'Two clients can never take the same time.' },
      { title: 'Everything from your phone', desc: 'Bookings, services, clients and notifications in one place.' },
      { title: 'Staff', desc: 'Each staff member has their own schedule and bookings.' },
      { title: 'A notification for every booking', desc: 'Your phone tells you when a client books or cancels.' },
      { title: 'Your data is protected', desc: 'Only you see your bookings and clients.' },
    ],
    plansTitle: 'Plans',
    plansSub: 'The first 30 days are free on both plans. You pay upfront, with no automatic charges. You get payment instructions by e-mail as soon as you list your business.',
    perMonth: 'KM per month',
    perYear: 'or {y} KM per year (10% off)',
    popular: 'Recommended',
    plans: [
      { name: 'Starter', km: 15, year: 149, items: ['Online booking', 'A notification for every booking', 'Bookings panel in the app'] },
      { name: 'Pro', km: 50, year: 495, items: ['Everything in Starter', 'Edit services and prices yourself', 'Working hours and holidays'] },
    ],
    endTitle: 'Start today, 30 days free',
    endSub: 'No contract and no card. If it is not for you, simply stop.',
  },
};

const H2 = ({ children }: { children: React.ReactNode }) => <T display cls="mt-12 text-2xl font-extrabold text-white">{children}</T>;

export default function ZaFirme() {
  const col = useC();
  const t = useT(TEXT);
  const start = () => router.push('/registracija');
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 48 }}>
        <V cls="self-start rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1">
          <T cls="text-xs font-semibold text-emerald-400">{t.badge}</T>
        </V>
        <T display cls="mt-4 text-[36px] font-extrabold text-white" style={{ lineHeight: 40 }}>{t.title}</T>
        <T display cls="text-[36px] font-extrabold text-indigo-300" style={{ lineHeight: 40 }}>{t.title2}</T>
        <T cls="mt-4 text-base leading-6 text-slate-400">{t.sub}</T>
        <P onPress={start} cls="mt-7 items-center rounded-2xl bg-blue-600 py-4">
          <T cls="text-base font-bold text-white">{t.cta}</T>
        </P>

        <V cls="mt-10 flex flex-row rounded-2xl border border-white/10 bg-white/[0.03] py-5">
          {t.stats.map((s) => (
            <V key={s.l} cls="flex-1 items-center">
              <T cls="text-xl font-extrabold text-white">{s.v}</T>
              <T cls="mt-1 text-center text-xs text-slate-400">{s.l}</T>
            </V>
          ))}
        </V>

        <H2>{t.stepsTitle}</H2>
        <V cls="mt-5 gap-3">
          {t.steps.map((s, i) => (
            <V key={s.title} cls="flex flex-row gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <V cls="h-8 w-8 items-center justify-center rounded-lg bg-blue-700"><T cls="text-sm font-extrabold text-white">{i + 1}</T></V>
              <V cls="min-w-0 flex-1">
                <T cls="font-bold text-white">{s.title}</T>
                <T cls="mt-1 text-sm text-slate-400">{s.desc}</T>
              </V>
            </V>
          ))}
        </V>

        <H2>{t.whyTitle}</H2>
        <V cls="mt-5 gap-3">
          {t.cards.map((c) => (
            <V key={c.title} cls="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <T cls="font-bold text-white">{c.title}</T>
              <T cls="mt-1 text-sm leading-5 text-slate-400">{c.desc}</T>
            </V>
          ))}
        </V>

        {HIDE_PRICING ? null : (
          <>
            <H2>{t.plansTitle}</H2>
            <T cls="mt-2 text-sm leading-5 text-slate-400">{t.plansSub}</T>
            <V cls="mt-5 gap-4">
              {t.plans.map((p, i) => (
                <V key={p.name} cls={`rounded-3xl border p-6 ${i === 1 ? 'border-blue-500/60 bg-blue-500/[0.06]' : 'border-white/10 bg-white/[0.04]'}`}>
                  <V cls="flex flex-row items-center justify-between">
                    <T cls="text-xl font-extrabold text-white">{p.name}</T>
                    {i === 1 ? <V cls="rounded-full bg-blue-600 px-3 py-1"><T cls="text-xs font-bold text-white">{t.popular}</T></V> : null}
                  </V>
                  <T cls="mt-4"><T cls="text-4xl font-extrabold text-white">{p.km}</T><T cls="text-slate-400"> {t.perMonth}</T></T>
                  <T cls="mt-1 text-sm text-slate-500">{t.perYear.replace('{y}', String(p.year))}</T>
                  <V cls="mt-5 gap-2">
                    {p.items.map((it) => (
                      <V key={it} cls="flex flex-row gap-2">
                        <T cls="text-sm text-emerald-400">✓</T>
                        <T cls="text-sm text-slate-300">{it}</T>
                      </V>
                    ))}
                  </V>
                </V>
              ))}
            </V>
          </>
        )}

        <LG colors={['#1e3a8a', '#4c1d95']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginTop: 48, borderRadius: 24, padding: 24 }}>
          <T display cls="text-2xl font-extrabold text-white">{t.endTitle}</T>
          {HIDE_PRICING ? null : <T cls="mt-2 text-indigo-200">{t.endSub}</T>}
          <P onPress={start} cls="mt-5 self-start rounded-xl bg-white px-5 py-3">
            <T cls="font-bold text-[#0b1020]">{t.cta}</T>
          </P>
        </LG>
      </ScrollView>
    </View>
  );
}
