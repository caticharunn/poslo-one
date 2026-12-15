"use client";
import { useLang } from "./site/LangProvider";
import Icon from "./Icon";
import { APP_STORE_URL, PLAY_URL } from "./home/StoreButtons";

import { useState, useEffect } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Dugme "Instaliraj aplikaciju". Chrome/Android/desktop: pravi install dijalog.
// iPhone: vodi pravo na App Store (aplikacija je objavljena 11.12.2026). Sakriveno kad je aplikacija već otvorena kao instalirana.
const TEXT = {
  bs: { install: "Instaliraj aplikaciju", store: "Preuzmi na App Storeu", play: "Preuzmi na Google Playu", iphone: "Instalacija na iPhone", app: "Instalacija aplikacije", ok: "Razumijem" },
  en: { install: "Install the app", store: "Download on the App Store", play: "Get it on Google Play", iphone: "Install on iPhone", app: "Install the app", ok: "Got it" },
};

// U dashboardu je uvijek bosanski (alwaysBs).
// hint: kratka rečenica iznad dugmeta; prikazuje se samo kad se prikazuje i dugme.
export default function InstallButton({ mobileOnly = true, alwaysBs = false, hint }: { mobileOnly?: boolean; alwaysBs?: boolean; hint?: string }) {
  const { lang } = useLang();
  const en = !alwaysBs && lang === "en";
  const t = TEXT[en ? "en" : "bs"];
  const [deferredPrompt, setDeferredPrompt] = useState<InstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent.toLowerCase();
    const apple = /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setIsIOS(apple);
    setIsAndroid(/android/.test(ua));

    const standalone =
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches;
    setInstalled(standalone);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  const handleClick = async () => {
    if (isIOS) {
      window.location.href = APP_STORE_URL;
      return;
    }
    // Android: aplikacija je na Google Playu (od 15.12.2026).
    if (isAndroid) {
      window.location.href = PLAY_URL;
      return;
    }
    if (!isIOS && deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") setDeferredPrompt(null);
      return;
    }
    // iPhone ili preglednik bez install dijaloga: prikaži uputu.
    setShowHelp(true);
  };

  return (
    <>
      <div className={mobileOnly ? "store-hidden md:hidden w-full" : "store-hidden w-full"}>
        {hint && <p className="mb-2 text-center text-xs leading-relaxed text-slate-400">{hint}</p>}
        <button
          onClick={handleClick}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-blue-500/30 bg-transparent px-4 text-sm font-semibold text-blue-300 transition-all hover:bg-blue-500/10 active:scale-95"
        >
          <Icon name="download" className="h-4 w-4" /> {isIOS ? t.store : isAndroid ? t.play : t.install}
        </button>
      </div>

      {showHelp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b0f19] p-6 text-center shadow-2xl">
            <h3 className="mb-2 text-lg font-bold text-white">
              {isIOS ? t.iphone : t.app}
            </h3>
            {en ? (
              <p className="mb-4 text-sm text-slate-300">
                {isIOS ? (
                  <>
                    Open <strong className="text-white">poslo.one in Safari</strong>, tap the{" "}
                    <span className="font-bold text-blue-400">Share</span> button (square with an arrow), then{" "}
                    <span className="font-bold text-blue-400">&quot;Add to Home Screen&quot;</span>. On iPhone, notifications only work from the app added to the home screen.
                  </>
                ) : (
                  <>
                    Open the browser menu (⋮) and choose{" "}
                    <span className="font-bold text-blue-400">&quot;Install app&quot;</span> or{" "}
                    <span className="font-bold text-blue-400">&quot;Add to Home screen&quot;</span>. If you don&apos;t see it, the app is probably already installed.
                  </>
                )}
              </p>
            ) : isIOS ? (
              <p className="mb-4 text-sm text-slate-300">
                Otvorite <strong className="text-white">poslo.one u Safariju</strong>, tapnite dugme{" "}
                <span className="font-bold text-blue-400">Podijeli</span> (kvadrat sa strelicom) pa{" "}
                <span className="font-bold text-blue-400">&quot;Dodaj na početni ekran&quot;</span>. Obavijesti na iPhoneu rade
                samo iz aplikacije dodane na početni ekran.
              </p>
            ) : (
              <p className="mb-4 text-sm text-slate-300">
                Otvorite meni preglednika (⋮) i odaberite{" "}
                <span className="font-bold text-blue-400">&quot;Instaliraj aplikaciju&quot;</span> ili{" "}
                <span className="font-bold text-blue-400">&quot;Dodaj na početni ekran&quot;</span>. Ako te opcije nema, aplikacija je
                vjerovatno već instalirana.
              </p>
            )}
            <button
              onClick={() => setShowHelp(false)}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white shadow-lg"
            >
              {t.ok}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
