"use client";

import Icon, { type IconName } from "./Icon";
import { useT } from "./site/LangProvider";
interface AdvantageItem {
  title: string;
  desc: string;
}

const icons: IconName[] = ["phone", "check", "smartphone", "handshake", "shield", "banknote"];

const ITEMS_EN: AdvantageItem[] = [
  { title: "Fewer calls and messages", desc: "Clients don't have to call to ask if you're free. They see it and book, and you don't stop working to answer the phone." },
  { title: "No double bookings", desc: "The system never allows two clients at the same time. Your calendar is always accurate." },
  { title: "Everything from your phone", desc: "Manage bookings from your phone, and add POSLO ONE to your home screen like an app." },
  { title: "Ready in a few minutes", desc: "Enter your services, prices and hours, and your page is ready. No computer skills needed." },
  { title: "Your data is protected", desc: "Every business's data is kept separate. Only you see your bookings and clients." },
  { title: "Clear pricing", desc: "Starter 15 KM, Pro 50 KM per month, or 149 / 495 KM per year (−10%). The first 30 days are free on both plans." },
];

const ITEMS_BS: AdvantageItem[] = [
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

const TEXT = {
  bs: { items: ITEMS_BS, why: "Zašto", sub: "Napravljen za male firme koje rade po terminima i nemaju vremena za komplikovane programe." },
  en: { items: ITEMS_EN, why: "Why", sub: "Built for small businesses that work by appointment and have no time for complicated software." },
};

export default function Comparison() {
  const t = useT(TEXT);
  return (
    <section className="py-12 px-5 sm:py-28 sm:px-8 bg-[#030712] relative z-25 overflow-hidden">
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[500px] w-[500px] rounded-full bg-blue-600/[0.06] blur-[140px]" />

      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-16">
          <h2 className="text-3xl md:text-5xl font-extrabold text-white mb-4 tracking-tight">
            {t.why}{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-400 to-blue-500">
              POSLO ONE?
            </span>
          </h2>
          <p className="text-gray-400 text-sm sm:text-base md:text-lg">
            {t.sub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-8 items-stretch">
          {t.items.map((item, index) => (
            <div
              key={index}
              className="group relative overflow-hidden rounded-[24px] border border-blue-500/15 bg-[#080d1c]/80 p-4 sm:p-8 shadow-xl backdrop-blur-xl transition-all duration-300 hover:border-blue-500/40 hover:bg-[#0b1329] hover:shadow-[0_10px_30px_rgba(37,99,235,0.1)] flex flex-col justify-between"
            >
              <div className="flex flex-row items-start gap-4 sm:block">
                <div className="w-11 h-11 sm:w-14 sm:h-14 flex-shrink-0 flex items-center justify-center rounded-xl sm:rounded-2xl bg-blue-500/10 border border-blue-500/25 sm:mb-6 text-blue-300 group-hover:scale-110 transition-transform duration-300 shadow-inner">
                  <Icon name={icons[index]} className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[17px] leading-snug sm:text-2xl font-bold text-white mb-1 sm:mb-3">{item.title}</h3>
                  <p className="text-slate-300 leading-relaxed text-[13.5px] sm:text-base">{item.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
