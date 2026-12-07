import React from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import Icon, { type IconName } from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { P, T, V } from '../src/ui';
import { useT } from '../src/lang';
import { SITE } from '../src/theme';

// Za firme: prepisano iz app/za-firme/page.tsx (Hero, Features, Comparison, CTASection), isti tekstovi.

type F_Item = { title: string; desc: string };
type C_Item = { title: string; desc: string };

const H_TEXT = {
  bs: {
    badge: "Online zakazivanje za male firme",
    h1a: "Manje poziva.",
    h1b: "Više termina.",
    lead: "Klijenti sami zakazuju preko tvoje stranice, a ti odmah dobiješ obavijest. Bez poruka u 11 navečer i bez duplih termina.",
    who: "Za salone, servise, autopraonice i sve koji rade po terminima.",
    start: "Probaj 30 dana besplatno",
    how: "Pogledaj kako radi",
    demo: "Isprobaj demo stranicu kao klijent →",
    benefits: ["30 dana besplatno", "Spremno za par minuta", "Od 15 KM mjesečno"],
    video: "Kako klijent zakaže termin preko POSLO ONE",
  },
  en: {
    badge: "Online booking for small businesses",
    h1a: "Fewer calls.",
    h1b: "More bookings.",
    lead: "Clients book on their own through your page, and you get notified right away. No messages at 11 PM and no double bookings.",
    who: "For salons, repair shops, car washes and anyone who works by appointment.",
    start: "Try 30 days free",
    how: "See how it works",
    demo: "Try the demo page as a client →",
    benefits: ["30 days free", "Ready in a few minutes", "From 15 KM per month"],
    video: "How a client books through POSLO ONE",
  },
};


const F_icons: IconName[] = ["link", "calendar", "bell", "clock"];

const F_ITEMS_EN: F_Item[] = [
  {
    title: "You get your own booking page",
    desc: "Enter your services, prices and working hours in a few minutes. You get a link and a QR code to put on Instagram, WhatsApp, Google or your shop door.",
  },
  {
    title: "The client picks a time",
    desc: "They see services, prices and free slots and book in seconds, at any time of day. Taken slots can't be double booked.",
  },
  {
    title: "You get notified right away",
    desc: "A new booking arrives by email and on your phone and is saved right away. The client gets a confirmation email automatically.",
  },
  {
    title: "Reminders and fair cancellation",
    desc: "The client gets a reminder 24 hours before. They can cancel up to 2 hours ahead, so the slot opens up for someone else.",
  },
];

const F_ITEMS_BS: F_Item[] = [
  {
    title: "Dobiješ svoju stranicu za zakazivanje",
    desc: "Upišeš svoje usluge, cijene i radno vrijeme za par minuta. Dobiješ link i QR kod koji staviš na Instagram, WhatsApp, Google ili vrata radnje.",
  },
  {
    title: "Klijent sam izabere termin",
    desc: "Vidi usluge, cijene i slobodne termine i zakaže za par sekundi, u bilo koje doba. Zauzeti termini se ne mogu duplo zakazati.",
  },
  {
    title: "Ti odmah dobiješ obavijest",
    desc: "Nova rezervacija stiže na e-mail i telefon i odmah je upisana. Klijent automatski dobije e-mail s potvrdom.",
  },
  {
    title: "Podsjetnik i pošteno otkazivanje",
    desc: "Klijent dobije podsjetnik 24 sata prije termina. Može otkazati najkasnije 2 sata ranije, pa se termin oslobađa za nekog drugog.",
  },
];

const F_TEXT = {
  bs: { items: F_ITEMS_BS, how: "Kako", works: "radi?", sub: "Četiri koraka, i sve radi samo." },
  en: { items: F_ITEMS_EN, how: "How does it", works: "work?", sub: "Four steps, and everything runs on its own." },
};


const C_icons: IconName[] = ["phone", "check", "smartphone", "handshake", "shield", "banknote"];

const C_ITEMS_EN: C_Item[] = [
  { title: "Fewer calls and messages", desc: "Clients don't have to call to ask if you're free. They see it and book, and you don't stop working to answer the phone." },
  { title: "No double bookings", desc: "The system never allows two clients at the same time. Your calendar is always accurate." },
  { title: "Everything from your phone", desc: "Manage bookings from your phone, and add POSLO ONE to your home screen like an app." },
  { title: "Ready in a few minutes", desc: "Enter your services, prices and hours, and your page is ready. No computer skills needed." },
  { title: "Your data is protected", desc: "Every business's data is kept separate. Only you see your bookings and clients." },
  { title: "Clear pricing", desc: "Starter 15 KM, Pro 50 KM per month, or 149 / 495 KM per year (−10%). The first 30 days are free on both plans." },
];

const C_ITEMS_BS: C_Item[] = [
  {
    title: "Manje poziva i poruka",
    desc: "Klijenti ne moraju zvati da pitaju ima li slobodno. Vide sami i zakažu, a ti ne prekidaš posao zbog telefona.",
  },
  {
    title: "Nema duplih termina",
    desc: "Sistem ne dozvoljava dva klijenta u isto vrijeme. Kalendar je uvijek tačan.",
  },
  {
    title: "Sve s mobitela",
    desc: "Rezervacije vodiš s mobitela, a POSLO ONE možeš dodati na početni ekran kao aplikaciju.",
  },
  {
    title: "Spremno za par minuta",
    desc: "Upišeš usluge, cijene i radno vrijeme i stranica je spremna. Ne trebaš znati ništa o računarima.",
  },
  {
    title: "Tvoji podaci su zaštićeni",
    desc: "Podaci svake firme su odvojeni. Tvoje rezervacije i klijente vidiš samo ti.",
  },
  {
    title: "Jasna cijena",
    desc: "Starter 15 KM, Pro 50 KM mjesečno, ili 149 / 495 KM godišnje (−10%). Prvih 30 dana besplatno za oba paketa.",
  },
];

const C_TEXT = {
  bs: { items: C_ITEMS_BS, why: "Zašto", sub: "Napravljen za male firme koje rade po terminima i nemaju vremena za komplikovane programe." },
  en: { items: C_ITEMS_EN, why: "Why", sub: "Built for small businesses that work by appointment and have no time for complicated software." },
};


const A_TEXT = {
  bs: {
    title: "Probaj POSLO ONE 30 dana besplatno",
    text: "Pošalji nam svoje usluge i cijene, a mi ti pripremimo stranicu za zakazivanje. Ako ti se ne svidi, ne plaćaš ništa.",
    start: "Započni besplatno",
    contact: "Kontakt",
  },
  en: {
    title: "Try POSLO ONE free for 30 days",
    text: "Send us your services and prices, and we'll prepare your booking page. If you don't like it, you pay nothing.",
    start: "Start for free",
    contact: "Contact",
  },
};


function DemoVideo() {
  const player = useVideoPlayer(`${SITE}/video/poslo-one-demo-v3.mp4`, (p) => { p.loop = true; p.muted = true; p.play(); });
  return (
    <View style={{ width: '100%', maxWidth: 300, alignSelf: 'center', borderRadius: 30, borderWidth: 1, borderColor: 'rgba(96,165,250,0.25)', backgroundColor: '#020617', padding: 6 }}>
      <VideoView player={player} nativeControls={false} contentFit="cover" style={{ width: '100%', aspectRatio: 780 / 1220, borderRadius: 24, overflow: 'hidden' }} />
    </View>
  );
}

export default function ZaFirme() {
  const h = useT(H_TEXT);
  const f = useT(F_TEXT);
  const c = useT(C_TEXT);
  const a = useT(A_TEXT);
  const start = () => router.push('/registracija');
  const scroll = React.useRef<any>(null);
  const demoY = React.useRef(0);
  return (
    <View style={{ flex: 1, backgroundColor: '#030712' }}>
      <AppHeader back />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Hero */}
        <V cls="px-5 pb-10 pt-6">
          <V cls="mb-4 flex flex-row items-center gap-2 self-start rounded-full border border-blue-500/25 bg-blue-500/[0.08] px-3 py-1.5">
            <V cls="h-2 w-2 rounded-full bg-blue-400" />
            <T cls="text-[11px] font-bold uppercase tracking-wider text-blue-300">{h.badge}</T>
          </V>
          <T display cls="text-[44px] font-extrabold text-white" style={{ lineHeight: 44 }}>{h.h1a}</T>
          <T display cls="text-[44px] font-extrabold text-indigo-300" style={{ lineHeight: 48 }}>{h.h1b}</T>
          <T cls="mt-4 text-[15px] leading-6 text-slate-300">{h.lead}</T>
          <T cls="mt-2 text-[13px] leading-5 text-slate-400">{h.who}</T>
          <V cls="mt-6 gap-2.5">
            <P onPress={start} cls="flex flex-row items-center justify-center gap-3 rounded-xl bg-blue-600 px-7 py-3.5">
              <T cls="font-bold text-white">{h.start}</T><T cls="text-xl font-bold text-white">→</T>
            </P>
            <P onPress={() => scroll.current?.scrollTo({ y: demoY.current, animated: true })} cls="flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.035] px-7 py-3">
              <T cls="font-semibold text-white">{h.how}</T>
            </P>
          </V>
          <P onPress={() => Linking.openURL(`${SITE}/demo`)} cls="mt-3 self-start">
            <T cls="text-sm font-semibold text-blue-300">{h.demo}</T>
          </P>
          <V cls="mt-5 flex flex-row flex-wrap gap-x-4 gap-y-2 border-t border-white/[0.07] pt-4">
            {h.benefits.map((b: string) => (
              <V key={b} cls="flex flex-row items-center gap-1.5">
                <V cls="h-4 w-4 items-center justify-center rounded-full border border-blue-500/40 bg-blue-500/10"><T cls="text-[10px] text-blue-400">✓</T></V>
                <T cls="text-[13px] text-slate-300">{b}</T>
              </V>
            ))}
          </V>
          <V cls="mt-8"><DemoVideo /></V>
        </V>

        {/* Kako radi */}
        <View onLayout={(e) => { demoY.current = e.nativeEvent.layout.y; }}>
          <V cls="px-5 py-12">
            <V cls="mb-7 items-center">
              <T display cls="mb-4 text-center text-3xl font-extrabold tracking-tight text-white">{f.how} <T display cls="text-indigo-400">{f.works}</T></T>
              <T cls="text-center text-base text-gray-400">{f.sub}</T>
            </V>
            <V cls="space-y-3">
              {f.items.map((item: { title: string; desc: string }, i: number) => (
                <V key={i} cls="flex flex-row items-start gap-4 rounded-[24px] border border-blue-500/15 bg-[#080d1c]/80 p-4">
                  <V cls="h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10"><Icon name={F_icons[i]} size={20} color="#93c5fd" /></V>
                  <V cls="min-w-0 flex-1">
                    <T cls="mb-1 text-[17px] font-bold leading-snug text-white">{item.title}</T>
                    <T cls="text-[13.5px] leading-relaxed text-slate-300">{item.desc}</T>
                  </V>
                </V>
              ))}
            </V>
          </V>
        </View>

        {/* Zašto POSLO ONE */}
        <V cls="px-5 py-12">
          <V cls="mb-7 items-center">
            <T display cls="mb-4 text-center text-3xl font-extrabold tracking-tight text-white">{c.why} <T display cls="text-indigo-400">POSLO ONE?</T></T>
            <T cls="text-center text-sm text-gray-400">{c.sub}</T>
          </V>
          <V cls="space-y-3">
            {c.items.map((item: { title: string; desc: string }, i: number) => (
              <V key={i} cls="flex flex-row items-start gap-4 rounded-[24px] border border-blue-500/15 bg-[#080d1c]/80 p-4">
                <V cls="h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10"><Icon name={C_icons[i]} size={20} color="#93c5fd" /></V>
                <V cls="min-w-0 flex-1">
                  <T cls="mb-1 text-[17px] font-bold leading-snug text-white">{item.title}</T>
                  <T cls="text-[13.5px] leading-relaxed text-slate-300">{item.desc}</T>
                </V>
              </V>
            ))}
          </V>
        </V>

        {/* Probaj besplatno */}
        <V cls="px-4 py-10">
          <V cls="overflow-hidden rounded-[32px] border border-blue-500/25">
            <LinearGradient colors={['#080d1c', '#040814']} style={{ padding: 24, alignItems: 'center' }}>
              <T display cls="mb-4 text-center text-3xl font-extrabold tracking-tight text-white">{a.title}</T>
              <T cls="mb-7 text-center text-base leading-relaxed text-slate-300">{a.text}</T>
              <V cls="w-full gap-4">
                <P onPress={start} cls="w-full items-center rounded-xl bg-blue-600 px-8 py-4"><T cls="font-semibold text-white">{a.start}</T></P>
                <P onPress={() => router.push('/kontakt')} cls="w-full items-center rounded-xl border border-slate-800 bg-[#080d1c] px-8 py-4"><T cls="font-semibold text-slate-200">{a.contact}</T></P>
              </V>
            </LinearGradient>
          </V>
        </V>
      </ScrollView>
    </View>
  );
}
