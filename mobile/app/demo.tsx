import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { Input, LG, P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';

// Demo stranica izmišljene firme: prepisano iz app/demo/page.tsx. Radi kao prava stranica za zakazivanje, ali ništa ne šalje i ne sprema.

const SERVICES_EN = [
  { id: 'sisanje', tag: 'Most popular', name: 'Haircut + blow-dry', price: 30, minutes: 45, desc: 'Wash, tailored haircut and blow-dry.' },
  { id: 'bojanje', tag: 'Premium', name: 'Hair colouring', price: 60, minutes: 90, desc: 'Full-length colour with conditioning care.' },
  { id: 'musko', tag: 'Quick', name: "Men's haircut", price: 15, minutes: 30, desc: 'Classic or modern, with a wash.' },
  { id: 'pramenovi', tag: 'New', name: 'Highlights', price: 80, minutes: 120, desc: 'Highlights with toning and blow-dry.' },
  { id: 'manikir', tag: 'Care', name: 'Manicure', price: 25, minutes: 45, desc: 'Nail shaping and polish.' },
  { id: 'feniranje', tag: 'Quick', name: 'Blow-dry', price: 15, minutes: 30, desc: 'Wash and blow-dry for every day.' },
];
const SERVICES_BS = [
  { id: 'sisanje', tag: 'Najtraženije', name: 'Šišanje + feniranje', price: 30, minutes: 45, desc: 'Pranje, šišanje po mjeri i feniranje.' },
  { id: 'bojanje', tag: 'Premium', name: 'Bojanje kose', price: 60, minutes: 90, desc: 'Bojanje cijele dužine uz njegu.' },
  { id: 'musko', tag: 'Brzo', name: 'Muško šišanje', price: 15, minutes: 30, desc: 'Klasično ili moderno, uz pranje.' },
  { id: 'pramenovi', tag: 'Novo', name: 'Pramenovi', price: 80, minutes: 120, desc: 'Pramenovi s toniranjem i feniranjem.' },
  { id: 'manikir', tag: 'Njega', name: 'Manikir', price: 25, minutes: 45, desc: 'Uređivanje i lakiranje noktiju.' },
  { id: 'feniranje', tag: 'Brzo', name: 'Feniranje', price: 15, minutes: 30, desc: 'Pranje i feniranje za svaki dan.' },
];
const TIMES = ['09:00', '09:45', '10:30', '11:15', '12:00', '13:00', '13:45', '14:30', '15:15', '16:00', '16:45', '17:30', '18:15'];
const DAY_NAMES = { bs: ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };

const TEXT = {
  bs: {
    demoBold: 'Ovo je demo.', demoText: 'Isprobajte kako klijenti zakazuju kod vas. Ništa se ne šalje i ne sprema.', wantPage: 'Želim ovakvu stranicu',
    kind: 'Frizerski salon', hours: 'Pon – Sub: 09:00 – 19:00',
    step1: 'Izaberite uslugu', step2: 'Izaberite termin', pickService: 'Prvo izaberite uslugu, da znamo koliko traje termin.',
    freeFor: 'Slobodni termini za', free: (n: number) => `${n} slobodno`, pickDay: 'Izaberite dan da vidite slobodne termine.',
    step3: 'Vaši podaci', name: 'Ime i prezime', namePh: 'npr. Ana Kovač', phone: 'Broj telefona', noService: 'Niste još izabrali uslugu',
    when: (d: string, t: string) => `Termin: ${d} u ${t}h`, pickDateTime: 'Odaberite datum i vrijeme iznad.', confirm: 'Potvrdi i rezerviši termin',
    qTitle: 'Imate pitanje?', qText: 'Klijenti mogu poslati i upit, bez rezervacije termina.', qSent: 'Upit je poslan. U pravoj stranici bi ga firma odmah vidjela u svom panelu.',
    qMessage: 'Kako vam možemo pomoći?', qSend: 'Pošalji upit',
    ctaTitle: 'Ovakva stranica za vašu firmu', ctaText: '30 dana besplatno. Upišite usluge i cijene i stranica je spremna za par minuta.', ctaStart: 'Probaj 30 dana besplatno', ctaMore: 'Saznaj više',
    doneTitle: 'Termin je zakazan', doneText: 'U pravoj stranici firma bi odmah dobila obavijest, a klijent potvrdu na e-mail.', service: 'Usluga', slot: 'Termin', at: 'u',
    again: 'Probaj ponovo', wantForMine: 'Želim ovakvu stranicu za svoju firmu',
  },
  en: {
    demoBold: 'This is a demo.', demoText: 'See how clients would book with you. Nothing is sent or saved.', wantPage: 'I want a page like this',
    kind: 'Hair salon', hours: 'Mon – Sat: 09:00 – 19:00',
    step1: 'Choose a service', step2: 'Choose a time', pickService: 'Choose a service first, so we know how long the appointment takes.',
    freeFor: 'Free slots for', free: (n: number) => `${n} free`, pickDay: 'Pick a day to see free slots.',
    step3: 'Your details', name: 'Full name', namePh: 'e.g. Anna Smith', phone: 'Phone number', noService: "You haven't chosen a service yet",
    when: (d: string, t: string) => `Appointment: ${d} at ${t}`, pickDateTime: 'Choose a date and time above.', confirm: 'Confirm booking',
    qTitle: 'Have a question?', qText: 'Clients can also send a question without booking.', qSent: 'Question sent. On a real page, the business would see it in their panel right away.',
    qMessage: 'How can we help you?', qSend: 'Send question',
    ctaTitle: 'A page like this for your business', ctaText: '30 days free. Enter your services and prices and your page is ready in minutes.', ctaStart: 'Try 30 days free', ctaMore: 'Learn more',
    doneTitle: 'Appointment booked', doneText: 'On a real page, the business would be notified right away and the client would get an email confirmation.', service: 'Service', slot: 'Appointment', at: 'at',
    again: 'Try again', wantForMine: 'I want a page like this for my business',
  },
};

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pretty = (k: string) => { const [y, m, d] = k.split('-'); return `${d}.${m}.${y}.`; };
// Isti "zauzeti" termini za isti dan, da demo djeluje stvarno (isto kao na webu).
const BUSY_BY_DAY = [0, 0.25, 0.3, 0.38, 0.42, 0.55, 0.6];
const hash = (text: string) => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};
const timesFor = (day: string) => (new Date(`${day}T12:00:00`).getDay() === 6 ? TIMES.filter((t) => t < '15:00') : TIMES);
const isTaken = (day: string, time: string) => {
  const date = new Date(`${day}T${time}:00`);
  if (date.getTime() < Date.now() + 30 * 60000) return true;
  const hour = Number(time.slice(0, 2));
  const peak = hour >= 10 && hour <= 13 ? 0.12 : hour >= 17 ? 0.08 : 0;
  return hash(day + time) < BUSY_BY_DAY[date.getDay()] + peak;
};

const CARD = 'rounded-3xl border border-white/10 bg-[#0b0f19] p-5';
const INPUT = 'mt-2 w-full rounded-xl border border-white/10 bg-[#030712] px-4 py-3 text-base text-white';

function Step({ n, title }: { n: number; title: string }) {
  return (
    <V cls="mb-4 mt-10 flex flex-row items-center gap-3">
      <V cls="h-8 w-8 items-center justify-center rounded-full bg-blue-600"><T cls="text-sm font-bold text-white">{n}</T></V>
      <T cls="text-xl font-bold">{title}</T>
    </V>
  );
}

export default function Demo() {
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const SERVICES = lang === 'en' ? SERVICES_EN : SERVICES_BS;
  const [service, setService] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);

  const days = useMemo(() => {
    const out: { key: string; label: string; num: number; closed: boolean }[] = [];
    const now = new Date();
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      out.push({ key: key(d), label: DAY_NAMES[lang][d.getDay()], num: d.getDate(), closed: d.getDay() === 0 });
    }
    return out;
  }, [lang]);
  const selected = SERVICES.find((s) => s.id === service);
  const canBook = Boolean(selected && day && time && name.trim() && phone.trim());
  const reset = () => { setDone(false); setService(''); setDay(''); setTime(''); setName(''); setPhone(''); };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <V cls="mb-6 gap-3 rounded-2xl border border-blue-500/25 bg-blue-500/[0.07] p-4">
          <T cls="text-sm text-blue-100"><T cls="font-semibold">{t.demoBold}</T> {t.demoText}</T>
          <P onPress={() => router.push('/registracija')} cls="items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5"><T cls="text-sm font-semibold text-white">{t.wantPage}</T></P>
        </V>

        <V cls={CARD}>
          <V cls="self-start rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1"><T cls="text-[11px] font-bold uppercase tracking-wider text-blue-300">{t.kind}</T></V>
          <T display cls="mt-4 text-4xl font-bold tracking-tight">Studio Lana</T>
          <V cls="mt-4 flex flex-row flex-wrap gap-2">
            <V cls="flex flex-row items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5"><Icon name="mapPin" size={14} color="#60a5fa" /><T cls="text-xs text-gray-300">Ferhadija 12, Sarajevo</T></V>
            <V cls="flex flex-row items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5"><Icon name="phone" size={14} color="#60a5fa" /><T cls="text-xs text-gray-300">+387 61 234 567</T></V>
            <V cls="flex flex-row items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5"><Icon name="clock" size={14} color="#93c5fd" /><T cls="text-xs text-blue-300">{t.hours}</T></V>
          </V>
        </V>

        <Step n={1} title={t.step1} />
        <V cls="gap-3">
          {SERVICES.map((s) => {
            const active = s.id === service;
            const body = (
              <>
                <V cls="min-w-0 flex-1">
                  <V cls="self-start rounded-md border border-blue-500/25 px-2 py-0.5"><T cls="text-[10px] font-bold uppercase tracking-wider text-blue-300">{s.tag}</T></V>
                  <T display cls="mt-2 text-lg font-bold">{s.name}</T>
                  <T cls="mt-1 text-xs text-gray-400">{s.desc}</T>
                  <V cls="mt-2 flex flex-row items-center gap-1"><Icon name="clock" size={14} color="#9ca3af" /><T cls="text-[11px] font-semibold text-gray-400">{s.minutes} min</T></V>
                </V>
                <V cls="items-end gap-3">
                  <T display cls="text-2xl font-bold text-blue-400">{s.price} KM</T>
                  <V cls={`h-6 w-6 items-center justify-center rounded-full border ${active ? 'border-blue-500 bg-blue-500' : 'border-white/20'}`}>{active ? <Icon name="check" size={16} color="#fff" /> : null}</V>
                </V>
              </>
            );
            return (
              <P key={s.id} onPress={() => { setService(s.id); setTime(''); }} cls={`overflow-hidden rounded-3xl border ${active ? 'border-blue-500' : 'border-white/10 bg-[#0b0f19]'}`}>
                {active ? <LG colors={['rgba(30,58,138,0.2)', '#0b0f19']} style={{ flexDirection: 'row', gap: 16, padding: 20 }}>{body}</LG> : <V cls="flex flex-row gap-4 p-5">{body}</V>}
              </P>
            );
          })}
        </V>

        <Step n={2} title={t.step2} />
        <V cls={CARD}>
          {!selected ? (
            <V cls="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3"><T cls="text-center text-xs font-semibold text-amber-300">{t.pickService}</T></V>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
                {days.map((d) => (
                  <P key={d.key} disabled={d.closed} onPress={() => { setDay(d.key); setTime(''); }}
                    cls={`w-14 items-center rounded-xl border py-2 ${day === d.key ? 'border-blue-400 bg-blue-600' : 'border-white/10 bg-[#030712]'} ${d.closed ? 'opacity-30' : ''}`}>
                    <T cls={`text-[10px] font-semibold uppercase ${day === d.key ? 'text-white' : 'text-gray-300'}`}>{d.label}</T>
                    <T display cls={`text-lg font-bold ${day === d.key ? 'text-white' : 'text-gray-300'}`}>{d.num}</T>
                  </P>
                ))}
              </ScrollView>
              {day ? (
                <V cls="mt-4 border-t border-white/10 pt-4">
                  <T cls="mb-3 text-xs font-bold uppercase tracking-wider text-gray-400">{t.freeFor} <T cls="text-blue-400">{pretty(day)}</T> <T cls="normal-case tracking-normal text-gray-500">({t.free(timesFor(day).filter((x) => !isTaken(day, x)).length)})</T></T>
                  <V cls="flex flex-row flex-wrap justify-between gap-y-2">
                    {timesFor(day).map((slot) => {
                      const taken = isTaken(day, slot);
                      const on = time === slot;
                      return (
                        <P key={slot} disabled={taken} onPress={() => setTime(slot)} cls={`w-[31.5%] items-center rounded-xl border py-2 ${on ? 'border-blue-400 bg-blue-600' : taken ? 'border-white/5 bg-gray-900/50 opacity-40' : 'border-white/10 bg-[#030712]'}`}>
                          <T cls={`text-xs font-bold ${on ? 'text-white' : taken ? 'text-gray-600 line-through' : 'text-gray-300'}`}>{slot}</T>
                        </P>
                      );
                    })}
                  </V>
                </V>
              ) : <T cls="mt-3 text-center text-xs italic text-gray-500">{t.pickDay}</T>}
            </>
          )}
        </V>

        <Step n={3} title={t.step3} />
        <V cls={`${CARD} gap-4`}>
          <V><T cls="text-xs font-bold uppercase tracking-wider text-gray-400">{t.name}</T><Input value={name} onChangeText={setName} placeholder={t.namePh} cls={INPUT} /></V>
          <V><T cls="text-xs font-bold uppercase tracking-wider text-gray-400">{t.phone}</T><Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="061 123 456" cls={INPUT} /></V>
          <V cls="rounded-xl border border-white/5 bg-[#030712] p-4">
            <T cls="font-semibold">{selected ? `${selected.name} — ${selected.price} KM (${selected.minutes} min)` : t.noService}</T>
            <T cls="mt-1 text-xs text-gray-400">{day && time ? t.when(pretty(day), time) : t.pickDateTime}</T>
          </V>
          <P disabled={!canBook} onPress={() => setDone(true)} cls={`w-full items-center rounded-xl bg-blue-600 py-4 ${canBook ? '' : 'opacity-40'}`}>
            <T cls="text-sm font-extrabold uppercase tracking-wider text-white">{t.confirm}</T>
          </P>
        </V>

        <V cls={`${CARD} mt-10`}>
          <T cls="text-xl font-bold">{t.qTitle}</T>
          <T cls="mt-1 text-sm text-gray-400">{t.qText}</T>
          {inquirySent ? (
            <V cls="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4"><T cls="text-sm text-emerald-200">{t.qSent}</T></V>
          ) : (
            <V cls="mt-4 gap-3">
              <Input placeholder={t.name} cls={INPUT} />
              <Input placeholder={t.qMessage} multiline textAlignVertical="top" cls={`${INPUT} min-h-[90px]`} />
              <P onPress={() => setInquirySent(true)} cls="min-h-11 w-full items-center justify-center rounded-xl bg-blue-600"><T cls="text-sm font-bold text-white">{t.qSend}</T></P>
            </V>
          )}
        </V>

        <V cls="mt-10 overflow-hidden rounded-3xl border border-blue-500/25">
          <LG colors={['rgba(30,58,138,0.25)', '#0b0f19']} style={{ padding: 24, alignItems: 'center' }}>
            <T display cls="text-center text-3xl font-bold tracking-tight">{t.ctaTitle}</T>
            <T cls="mt-2 text-center text-sm text-slate-300">{t.ctaText}</T>
            <V cls="mt-6 w-full gap-2">
              <P onPress={() => router.push('/registracija')} cls="items-center rounded-xl bg-blue-600 px-6 py-3.5"><T cls="text-sm font-bold text-white">{t.ctaStart}</T></P>
              <P onPress={() => router.navigate('/')} cls="items-center rounded-xl border border-white/10 px-6 py-3.5"><T cls="text-sm font-semibold text-slate-200">{t.ctaMore}</T></P>
            </V>
          </LG>
        </V>
      </ScrollView>

      <Modal visible={done && !!selected} transparent animationType="fade" onRequestClose={reset}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: col('rgba(3,7,18,0.9)') }}>
          {selected ? (
            <V cls="w-full items-center rounded-3xl border border-emerald-500/30 bg-[#0b0f19] p-6" style={{ maxWidth: 384 }}>
              <V cls="h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10"><Icon name="check" size={28} color="#34d399" /></V>
              <T display cls="mt-4 text-center text-2xl font-bold">{t.doneTitle}</T>
              <T cls="mt-2 text-center text-sm text-slate-300">{t.doneText}</T>
              <V cls="mt-4 w-full gap-2 rounded-2xl border border-white/5 bg-[#060a14] p-4">
                <V cls="flex flex-row justify-between gap-3"><T cls="text-sm text-slate-400">{t.service}</T><T cls="flex-1 text-right text-sm font-bold text-white">{selected.name}</T></V>
                <V cls="flex flex-row justify-between gap-3"><T cls="text-sm text-slate-400">{t.slot}</T><T cls="text-sm font-bold text-blue-400">{pretty(day)} {t.at} {time}</T></V>
              </V>
              <P onPress={reset} cls="mt-5 w-full items-center rounded-xl bg-blue-600 py-3"><T cls="text-sm font-bold text-white">{t.again}</T></P>
              <P onPress={() => { reset(); router.push('/registracija'); }} cls="mt-2"><T cls="text-sm font-semibold text-blue-300">{t.wantForMine}</T></P>
            </V>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
