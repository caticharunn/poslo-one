import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { useT } from '../src/lang';
import { HIDE_PRICING } from '../src/store';

// Česta pitanja: prepisano iz components/FAQ.tsx (pitanja i odgovori isti).
const FAQS_EN = [
  {
    q: "What is POSLO ONE?",
    a: "POSLO ONE is online appointment booking for small businesses. Your clients choose a service and a free slot themselves in the POSLO ONE app, and you get notified and see everything in your panel.",
  },
  {
    q: "How can I add my business to the POSLO ONE catalog?",
    a: "Sign up your business and send us some basic information. Once it's processed, your business can be listed in the POSLO ONE catalog, where potential clients can find it.",
  },
  {
    q: "How much does it cost?",
    a: "Starter is 15 KM and Pro is 50 KM per month, or 149 KM / 495 KM per year (10% off). The first 30 days are free on both plans. You pay in advance by bank transfer, with no automatic charges. Payment instructions are sent to your e-mail.",
  },
  {
    q: "What do I get with the Pro plan?",
    a: "Pro gives you your own dashboard where you can manage your business information yourself: prices, services, working hours and other settings.",
  },
  {
    q: "How do bookings work?",
    a: "The client picks a service, a date and a free slot. The booking is saved in the system and linked to the business calendar, which makes scheduling easier and prevents double bookings.",
  },
  {
    q: "Can POSLO ONE reply to my clients automatically?",
    a: "Automatic AI replies are not included in the basic plans. By arrangement, we can connect an AI assistant to channels like Instagram, your calendar and the booking system.",
  },
  {
    q: "Can I add more features later?",
    a: "Yes. Extra integrations and automations can be arranged later, depending on what your business needs.",
  },
];

const FAQS_BS = [
  {
    q: "Šta je POSLO ONE?",
    a: "POSLO ONE je online zakazivanje termina za male firme. Tvoji klijenti u aplikaciji POSLO ONE sami biraju uslugu i slobodan termin, a ti dobiješ obavijest i sve vidiš u svom panelu.",
  },
  {
    q: "Kako mogu dodati svoj biznis u POSLO ONE katalog?",
    a: "Prijaviš svoj biznis, dostaviš osnovne informacije o poslovanju i nakon obrade tvoj biznis može biti predstavljen u POSLO ONE katalogu, gdje ga potencijalni klijenti mogu pronaći.",
  },
  {
    q: "Koliko košta?",
    a: "Starter je 15 KM, a Pro 50 KM mjesečno, ili 149 KM / 495 KM godišnje (10% popusta). Prvih 30 dana je besplatno za oba paketa. Plaćaš unaprijed uplatom na račun, bez automatske naplate. Uputstvo za uplatu dobiješ na e-mail.",
  },
  {
    q: "Šta dobijam sa Pro paketom?",
    a: "Pro paket ti daje pristup vlastitom dashboardu iz kojeg možeš samostalno upravljati svojim poslovnim informacijama, mijenjati cijene, usluge, radno vrijeme i druge postavke svog biznisa.",
  },
  {
    q: "Kako funkcionišu rezervacije?",
    a: "Klijent odabire uslugu, datum i slobodan termin. Rezervacija se evidentira u sistemu i povezuje s kalendarom biznisa, čime se olakšava organizacija termina i smanjuje mogućnost duplog zakazivanja.",
  },
  {
    q: "Da li POSLO ONE može automatski odgovarati mojim klijentima?",
    a: "Automatsko odgovaranje putem AI-ja nije uključeno u osnovne pakete. Po dogovoru možemo dodatno povezati AI asistenta sa kanalima poput Instagrama, kalendarom i sistemom rezervacija.",
  },
  {
    q: "Mogu li kasnije dodati dodatne funkcije?",
    a: "Da. Dodatne integracije i automatizacije mogu se dogovoriti naknadno, u zavisnosti od potreba tvog biznisa.",
  },
];


export default function Faq() {
  const col = useC();
  const [active, setActive] = useState<number | null>(null);
  const t = useT({ bs: { title: 'Često postavljana pitanja', faqs: FAQS_BS }, en: { title: 'Frequently asked questions', faqs: FAQS_EN } });
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 40 }}>
        <T display cls="mb-6 text-center text-3xl font-extrabold text-white">{t.title}</T>
        <V cls="space-y-4">
          {t.faqs.filter((faq) => !(HIDE_PRICING && /KM/.test(faq.a))).map((faq, i) => {
            const open = active === i;
            return (
              <V key={i} cls={`overflow-hidden rounded-2xl border ${open ? 'border-blue-500/40 bg-[#080d1c]/90' : 'border-gray-800 bg-gray-900/40'}`}>
                <P onPress={() => setActive(open ? null : i)} cls="w-full flex-row items-center justify-between p-6">
                  <T cls={`flex-1 pr-4 text-base font-bold ${open ? 'text-blue-400' : 'text-white'}`}>{faq.q}</T>
                  <V cls={`h-8 w-8 shrink-0 items-center justify-center rounded-full ${open ? 'bg-blue-600' : 'bg-gray-800'}`}>
                    <View style={{ width: 16, height: 16, transform: [{ rotate: open ? '45deg' : '0deg' }] }}>
                      <View style={{ position: 'absolute', left: 0, top: 7, width: 16, height: 2, borderRadius: 1, backgroundColor: open ? '#fff' : '#9ca3af' }} />
                      <View style={{ position: 'absolute', left: 7, top: 0, width: 2, height: 16, borderRadius: 1, backgroundColor: open ? '#fff' : '#9ca3af' }} />
                    </View>
                  </V>
                </P>
                {open ? (
                  <V cls="border-t border-gray-800/60 px-6 pb-6 pt-4">
                    <T cls="text-sm leading-relaxed text-gray-300">{faq.a}</T>
                  </V>
                ) : null}
              </V>
            );
          })}
        </V>
      </ScrollView>
    </View>
  );
}
