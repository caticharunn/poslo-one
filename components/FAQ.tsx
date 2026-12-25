"use client";

import { useState } from "react";
import { useT } from "./site/LangProvider";

const FAQS_EN = [
  {
    q: "What is POSLO ONE?",
    a: "POSLO ONE is online appointment booking for small businesses. Your clients choose a service and a free slot themselves in the POSLO ONE app, and you get notified and see everything in your panel.",
  },
  {
    q: "How can I add my business?",
    a: "Register your business in the POSLO ONE app and your panel opens right away. Once you add services and working hours, your business shows in the app and clients can find it.",
  },
  {
    q: "How much does it cost?",
    a: "Starter is 15 KM and Pro is 50 KM per month, or 149 KM / 495 KM per year (10% off). The first 30 days are free on both plans. You pay in advance by bank transfer, with no automatic charges. Payment instructions are sent to your e-mail.",
  },
  {
    q: "What do I get with the Pro plan?",
    a: "With Pro you can change services, prices, working hours and other settings in your panel whenever you like. On Starter you set them up at the start and they stay that way.",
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
    q: "Kako mogu dodati svoju firmu?",
    a: "Registruješ firmu u aplikaciji POSLO ONE i panel ti se otvara odmah. Kad dodaš usluge i radno vrijeme, firma se vidi u aplikaciji i klijenti je mogu pronaći.",
  },
  {
    q: "Koliko košta?",
    a: "Starter je 15 KM, a Pro 50 KM mjesečno, ili 149 KM / 495 KM godišnje (10% popusta). Prvih 30 dana je besplatno za oba paketa. Plaćaš unaprijed uplatom na račun, bez automatske naplate. Uputstvo za uplatu dobiješ na e-mail.",
  },
  {
    q: "Šta dobijam s Pro paketom?",
    a: "S Pro paketom u panelu sam mijenjaš usluge, cijene, radno vrijeme i ostale postavke kad god želiš. Na Starter paketu ih postaviš na početku, pa ostaju tako podešene.",
  },
  {
    q: "Kako funkcionišu rezervacije?",
    a: "Klijent odabere uslugu, datum i slobodan termin. Termin se odmah upiše u tvoj kalendar, pa ga niko drugi ne može zauzeti, a ti dobiješ obavijest.",
  },
  {
    q: "Može li POSLO ONE automatski odgovarati mojim klijentima?",
    a: "Automatsko odgovaranje putem AI-ja nije uključeno u osnovne pakete. Po dogovoru možemo dodatno povezati AI asistenta s kanalima poput Instagrama, kalendarom i sistemom rezervacija.",
  },
  {
    q: "Mogu li kasnije dodati dodatne funkcije?",
    a: "Da. Dodatne integracije i automatizacije mogu se dogovoriti naknadno, u zavisnosti od potreba tvog biznisa.",
  },
];

export default function FAQ() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const t = useT({ bs: { title: "Često postavljana pitanja", faqs: FAQS_BS }, en: { title: "Frequently asked questions", faqs: FAQS_EN } });

  return (
    <section
      id="faq"
      className="py-10 px-4 sm:py-24 sm:px-8 bg-[#030712] relative"
    >
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6 sm:mb-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
            {t.title}
          </h2>
        </div>

        <div className="space-y-4">
          {t.faqs.map((faq, index) => {
            const isOpen = activeIndex === index;

            return (
              <div
                key={index}
                className={`border rounded-2xl transition-all duration-300 overflow-hidden backdrop-blur-md ${
                  isOpen
                    ? "border-blue-500/40 bg-[#080d1c]/90 shadow-lg shadow-blue-500/5"
                    : "border-gray-800 bg-gray-900/40 hover:border-blue-500/20"
                }`}
              >
                <button
                  onClick={() =>
                    setActiveIndex(isOpen ? null : index)
                  }
                  aria-expanded={isOpen}
                  className="w-full p-6 flex justify-between items-center text-left cursor-pointer focus:outline-none"
                >
                  <h3
                    className={`text-base sm:text-lg font-bold pr-4 transition-colors ${
                      isOpen
                        ? "text-blue-400"
                        : "text-white"
                    }`}
                  >
                    {faq.q}
                  </h3>

                  {/* CENTRIRANA + / X ANIMACIJA */}
                  <div
                    className={`relative w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                      isOpen
                        ? "bg-blue-600 text-white"
                        : "bg-gray-800 text-gray-400"
                    }`}
                  >
                    <span
                      className={`relative block w-4 h-4 transition-transform duration-300 ${
                        isOpen ? "rotate-45" : "rotate-0"
                      }`}
                    >
                      <span className="absolute left-1/2 top-1/2 h-[2px] w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" />
                      <span className="absolute left-1/2 top-1/2 h-4 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" />
                    </span>
                  </div>
                </button>

                {/* Odgovor se glatko otvori i zatvori. */}
                <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <div className="overflow-hidden">
                    <div className="px-6 pb-6 text-gray-300 text-sm sm:text-base leading-relaxed border-t border-gray-800/60 pt-4">
                      {faq.a}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}