"use client";

import { useState, useEffect, useCallback, useMemo, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import Icon, { type IconName } from "./_components/icons";
import { BusinessContext, normalizeBusiness, type DashboardBusiness } from "./_lib/business-context";
import PartnerLogo from "../../components/PartnerLogo";
import { PARTNER_LOGOS } from "../../utils/partnerLogos";
import NotificationBell from "./_components/NotificationBell";
import InstallButton from "../../components/InstallButton";
import { categoryOf } from "../../utils/catalog";
import { panelModeOf, type PanelMode } from "../../utils/panelMode";
import ThemeSwitch from "../../components/ThemeSwitch";
import { DEFAULT_THEME, THEME_EVENT, loadTheme, themeVars, type ThemeSettings } from "./_lib/theme";
import { MODE_EVENT, currentResolved } from "../../utils/colorMode";
import { useSwipeMenu } from "./_lib/useSwipeMenu";
import { pullPrefs } from "./_lib/prefs";
import { readQuick, writeQuick } from "../../utils/quickCache";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key"
);

const getToken = async () => (await supabase.auth.getSession()).data.session?.access_token ?? null;

type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };

const BOTTOM_NAV: NavItem[] = [
  { href: "/dashboard", label: "Danas", icon: "home", exact: true },
  { href: "/dashboard/reservations", label: "Termini", icon: "calendar" },
  { href: "/dashboard/inquiries", label: "Upiti", icon: "message" },
  { href: "/dashboard/customers", label: "Klijenti", icon: "users" },
];

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Osnovno",
    items: [
      { href: "/dashboard", label: "Kontrolna ploča", icon: "dashboard", exact: true },
      { href: "/dashboard/reservations", label: "Rezervacije i kalendar", icon: "calendar" },
      { href: "/dashboard/services", label: "Usluge, cijene i slike", icon: "tag" },
      { href: "/dashboard/uposlenici", label: "Uposlenici", icon: "users" },
      { href: "/dashboard/inquiries", label: "Upiti", icon: "bell" },
      { href: "/dashboard/customers", label: "Klijenti", icon: "users" },
      { href: "/dashboard/obavijesti", label: "Obavijesti klijentima", icon: "message" },
      { href: "/dashboard/recenzije", label: "Recenzije", icon: "star" },
    ],
  },
  {
    title: "Firma",
    items: [
      { href: "/dashboard/settings", label: "Podaci o firmi", icon: "building" },
      { href: "/dashboard/paket", label: "Paket i plaćanje", icon: "wallet" },
      { href: "/dashboard/qr-poster", label: "QR poster za print", icon: "qr" },
      { href: "/dashboard/preporuke", label: "Preporuči i zaradi", icon: "handshake" },
      { href: "/dashboard/izgled", label: "Izgled panela", icon: "palette" },
    ],
  },
];

// Firme koje rade na upite (građevina, solari) i smještaj (vile, apartmani) imaju svoj, jednostavniji meni.
const MAIN_BY_MODE: Record<PanelMode, NavItem[]> = {
  termini: SECTIONS[0].items,
  poslovi: [
    { href: "/dashboard", label: "Kontrolna ploča", icon: "dashboard", exact: true },
    { href: "/dashboard/inquiries", label: "Poslovi", icon: "briefcase" },
    { href: "/dashboard/customers", label: "Klijenti", icon: "users" },
    { href: "/dashboard/obavijesti", label: "Obavijesti klijentima", icon: "message" },
    { href: "/dashboard/services", label: "Usluge i cijene", icon: "tag" },
    { href: "/dashboard/recenzije", label: "Recenzije", icon: "star" },
  ],
  smjestaj: [
    { href: "/dashboard", label: "Kontrolna ploča", icon: "dashboard", exact: true },
    { href: "/dashboard/kalendar", label: "Kalendar zauzetosti", icon: "calendar" },
    { href: "/dashboard/reservations", label: "Boravci", icon: "bed" },
    { href: "/dashboard/services", label: "Smještajne jedinice", icon: "home" },
    { href: "/dashboard/customers", label: "Gosti", icon: "users" },
    { href: "/dashboard/obavijesti", label: "Obavijesti gostima", icon: "message" },
    { href: "/dashboard/inquiries", label: "Upiti", icon: "bell" },
    { href: "/dashboard/recenzije", label: "Recenzije", icon: "star" },
  ],
};
const BOTTOM_BY_MODE: Record<PanelMode, NavItem[]> = {
  termini: BOTTOM_NAV,
  poslovi: [
    { href: "/dashboard", label: "Danas", icon: "home", exact: true },
    { href: "/dashboard/inquiries", label: "Poslovi", icon: "briefcase" },
    { href: "/dashboard/customers", label: "Klijenti", icon: "users" },
    { href: "/dashboard/recenzije", label: "Recenzije", icon: "star" },
  ],
  smjestaj: [
    { href: "/dashboard", label: "Danas", icon: "home", exact: true },
    { href: "/dashboard/kalendar", label: "Kalendar", icon: "calendar" },
    { href: "/dashboard/reservations", label: "Boravci", icon: "bed" },
    { href: "/dashboard/customers", label: "Gosti", icon: "users" },
  ],
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [business, setBusiness] = useState<DashboardBusiness>(normalizeBusiness(null));
  // Firme koje rade po upitima vide "Poslovi" umjesto "Upiti".
  const labelOf = (item: NavItem) => (item.href === "/dashboard/inquiries" && business.jobs_enabled ? "Poslovi" : item.label);
  const mode = panelModeOf(categoryOf(business.category), business.jobs_enabled);
  const sections = [{ title: SECTIONS[0].title, items: MAIN_BY_MODE[mode] }, SECTIONS[1]];
  const bottomNav = BOTTOM_BY_MODE[mode];
  const [prefsVersion, setPrefsVersion] = useState(0);
  const [ownerName, setOwnerName] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [accessStatus, setAccessStatus] = useState("none");
  const [theme, setTheme] = useState<ThemeSettings>(DEFAULT_THEME);
  // Svijetla/tamna tema iz Profila (odvojeno od boje akcenta iz "Prilagodi izgled").
  const [light, setLight] = useState(false);
  useEffect(() => {
    setLight(currentResolved() === "light");
    const on = (e: Event) => setLight((e as CustomEvent<string>).detail === "light");
    window.addEventListener(MODE_EVENT, on);
    return () => window.removeEventListener(MODE_EVENT, on);
  }, []);
  const drawerRef = useRef<HTMLElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const drawerScrollRef = useRef<HTMLDivElement>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  // Novi meni: uska traka s ikonama (računar), grupa "Firma", pretraga i meni profila.
  const [collapsed, setCollapsed] = useState(false);
  const [firmaOpen, setFirmaOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);
  const profileRefM = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("poslo_rail") === "1");
      const f = localStorage.getItem("poslo_firma");
      if (f) setFirmaOpen(f === "1");
    } catch {}
    void supabase.auth.getSession().then(({ data }) => setUserEmail(data.session?.user.email || ""));
  }, []);
  const toggleRail = () => setCollapsed((c) => { try { localStorage.setItem("poslo_rail", c ? "0" : "1"); } catch {} return !c; });
  const toggleFirma = () => setFirmaOpen((o) => { try { localStorage.setItem("poslo_firma", o ? "0" : "1"); } catch {} return !o; });
  // Meni profila se zatvara klikom van njega i tipkom Escape.
  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: MouseEvent) => { const t = e.target as Node; if (!profileRef.current?.contains(t) && !profileRefM.current?.contains(t)) setProfileOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setProfileOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [profileOpen]);
  const signOut = async () => { await supabase.auth.signOut(); router.replace("/"); };

  // Administrator (samo dozvoljeni e-mailovi) dobije prečicu do Master panela; server to ponovo provjerava.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const token = await getToken();
      if (!token) return;
      const res = await fetch("/api/master/me", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setIsAdmin(true);
    })();
    return () => { alive = false; };
  }, []);
  const dragX = useSwipeMenu(mobileMenuOpen, setMobileMenuOpen, drawerRef);
  // Otvoren mobilni meni stoji miran: povlačenje gore-dolje ne pomjera ni meni ni stranicu iza njega.
  // Lista se pomjera samo kad stvarno ima više stavki nego što stane (npr. otvorena "Firma").
  useEffect(() => {
    const el = overlayRef.current;
    if (!el || !mobileMenuOpen) return;
    let sy = 0;
    const onStart = (e: TouchEvent) => { sy = e.touches[0]?.clientY ?? 0; };
    const onMove = (e: TouchEvent) => {
      const sc = drawerScrollRef.current;
      const inList = sc && sc.contains(e.target as Node);
      if (!inList || sc.scrollHeight <= sc.clientHeight + 1) { e.preventDefault(); return; }
      const dy = (e.touches[0]?.clientY ?? 0) - sy;
      const atTop = sc.scrollTop <= 0, atEnd = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1;
      if ((dy > 0 && atTop) || (dy < 0 && atEnd)) e.preventDefault();
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    return () => { el.removeEventListener("touchstart", onStart); el.removeEventListener("touchmove", onMove); };
  }, [mobileMenuOpen]);

  // Dok je meni otvoren, stranica ispod se ne pomjera.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [mobileMenuOpen]);

  // Tema: učitaj pri otvaranju i slušaj promjene iz Postavki
  useEffect(() => {
    setTheme(loadTheme());
    const onChange = (event: Event) => setTheme((event as CustomEvent<ThemeSettings>).detail);
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, []);

  const loadBusiness = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setAccessStatus("unauthenticated");
        return;
      }
      // Ponovni ulazak u panel: odmah prikaži zadnje podatke ove firme (samo ovaj tab), a svježe stižu ispod.
      const dashKey = `dash:${session.user.id}`;
      const cached = readQuick<{ business: unknown; ownerName: string }>(dashKey, 30 * 60_000);
      if (cached?.business) {
        setBusiness(normalizeBusiness(cached.business as Parameters<typeof normalizeBusiness>[0]));
        setOwnerName(cached.ownerName || "");
        setAccessStatus("active");
        setCheckingAccess(false);
      }
      // Jedan lagan zahtjev umjesto uzastopnih upita profiles -> businesses.
      const response = await fetch("/api/dashboard?scope=business", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 403) writeQuick(dashKey, null);
      if (response.status === 401) {
        setAccessStatus("unauthenticated");
      } else if (response.status === 403) {
        setAccessStatus(result.code === "pending" ? "pending" : "no-business");
      } else if (!response.ok) {
        throw new Error(result.error || "Podatke nije moguće učitati.");
      } else {
        const loaded = normalizeBusiness(result.business);
        setBusiness(loaded);
        // Postavke panela s naloga (iste na svakom uređaju); ako su drugačije, osvježi prikaz.
        pullPrefs(getToken).then((changed) => {
          if (!changed) return;
          setTheme(loadTheme());
          setPrefsVersion((v) => v + 1);
        });
        setOwnerName(typeof result.ownerName === "string" ? result.ownerName.trim() : "");
        writeQuick(dashKey, { business: result.business, ownerName: typeof result.ownerName === "string" ? result.ownerName.trim() : "" });
        setAccessStatus("active");
      }
    } catch (err) {
      console.error("Greška pri učitavanju layout podataka:", err);
      setAccessStatus("error");
    } finally {
      setCheckingAccess(false);
    }
  }, []);

  // Učitava se jednom po otvaranju dashboarda, ne pri svakoj promjeni stranice.
  useEffect(() => {
    loadBusiness();
  }, [loadBusiness]);

  // Nove firme moraju izabrati paket (kartica ili uplatnica) prije korištenja panela.
  const [needsPlan, setNeedsPlan] = useState(false);
  useEffect(() => {
    if (accessStatus !== "active") return;
    let cancelled = false;
    (async () => {
      const token = await getToken();
      if (!token) return;
      const res = await fetch("/api/billing/status", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
      const json = res?.ok ? await res.json().catch(() => null) : null;
      if (!cancelled) setNeedsPlan(Boolean(json?.requiresPayment));
    })();
    return () => {
      cancelled = true;
    };
  }, [accessStatus, business]);

  useEffect(() => {
    if (needsPlan && pathname && !pathname.startsWith("/dashboard/paket")) router.replace("/dashboard/paket?prvi=1");
  }, [needsPlan, pathname, router]);

  useEffect(() => {
    if (accessStatus === "unauthenticated") {
      router.replace(`/prijava?next=${encodeURIComponent(pathname || "/dashboard")}`);
    }
  }, [accessStatus, pathname, router]);

  const fullName = ownerName && !ownerName.includes("@") ? ownerName : "Vlasnik";
  const businessName = business.name || "Moj Biznis";
  const businessCity = business.city;
  const initials = (() => {
    const source = ownerName && !ownerName.includes("@") ? ownerName : business.name;
    const parts = source.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return source.trim().slice(0, 2).toUpperCase() || "PO";
  })();

  const ctx = useMemo(
    () => ({ business, ownerName, setOwnerName, refresh: loadBusiness }),
    [business, ownerName, loadBusiness],
  );

  if (accessStatus === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4 text-center text-sm text-slate-300">
        Podatke dashboarda trenutno nije moguće učitati. Osvježite stranicu.
      </div>
    );
  }

  if (checkingAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 text-sm text-gray-400">
        Učitavanje...
      </div>
    );
  }

  if (accessStatus === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 text-sm text-gray-400">
        Preusmjeravanje na prijavu...
      </div>
    );
  }

  if (accessStatus === "no-business") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-950 px-4 text-center text-sm text-slate-300">
        <p>Ovaj račun nije povezan s poslovnim dashboardom.</p>
        <a href="/uposlenik" className="rounded-xl border border-blue-500/40 px-4 py-2.5 text-sm font-semibold text-blue-200 hover:bg-blue-500/10">Uposlenik ste? Otvorite Moj raspored</a>
      </div>
    );
  }

  if (accessStatus !== "active") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 px-4">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-amber-500/20 bg-gray-900/60 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-2xl text-amber-400">
            !
          </div>
          <h1 className="text-xl font-bold text-white">Nalog čeka odobrenje</h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Tvoj dashboard još nije aktiviran. Kontaktiraj nas da završimo dogovor oko Pro paketa.
          </p>
          <a
            href="https://wa.me/387603050153"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white transition-all hover:bg-emerald-500"
          >
            Kontaktiraj nas na WhatsApp
          </a>
          <Link href="/" className="block text-xs text-slate-500 transition hover:text-white">
            Nazad na početnu
          </Link>
        </div>
      </div>
    );
  }

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : Boolean(pathname && pathname.startsWith(item.href));

  const currentTitle =
    sections.flatMap((section) => section.items).find(isActive)?.label || "Panel za upravljanje";

  const q = query.trim().toLowerCase();
  const match = (item: NavItem) => !q || labelOf(item).toLowerCase().includes(q);
  const [mainSection, firmaSection] = sections;
  const firmaActive = firmaSection.items.some(isActive);
  const firmaShown = firmaOpen || firmaActive || Boolean(q);

  // rail = uska traka (samo na računaru); u mobilnom meniju je uvijek raširen.
  const brand = (rail: boolean, onClose?: () => void) => (
    <div className={`flex items-center gap-2.5 ${rail ? "flex-col justify-center" : ""} px-1 pb-3 pt-1`}>
      <button
        type="button"
        onClick={onClose ? undefined : toggleRail}
        aria-label={rail ? "Raširi meni" : "Skupi meni"}
        title={rail ? "Raširi meni" : undefined}
        className={`shrink-0 rounded-xl ${onClose ? "pointer-events-none" : ""}`}
      >
        {business.logo_url || PARTNER_LOGOS[business.slug] ? (
          <PartnerLogo slug={business.slug} name={business.name} src={business.logo_url} className="h-10 w-10" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, var(--color-blue-400), var(--color-blue-700))" }}>{initials}</span>
        )}
      </button>
      {rail && (
        <button
          type="button"
          onClick={toggleRail}
          aria-label="Raširi meni"
          className="group relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-gray-300 transition hover:bg-white/[0.08] hover:text-white"
        >
          <Icon name="sidebar" className="h-[18px] w-[18px]" />
          <span className="rail-tip">Raširi meni</span>
        </button>
      )}
      {!rail && (
        <>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold text-white">{businessName}</span>
            <span className="block truncate text-[11.5px] text-gray-400">
              {businessCity || "Panel"} · <span className="font-bold text-blue-300">{business.plan === "starter" ? "STARTER" : "PRO"}</span>
            </span>
          </div>
          {onClose ? (
            <button onClick={onClose} aria-label="Zatvori navigaciju" className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-white/5 hover:text-white">
              <Icon name="close" className="h-5 w-5" />
            </button>
          ) : (
            <button type="button" onClick={toggleRail} aria-label="Skupi meni" title="Skupi meni" className="hidden shrink-0 rounded-lg p-2 text-gray-400 transition hover:bg-white/[0.06] hover:text-white md:block">
              <Icon name="sidebar" className="h-[18px] w-[18px]" />
            </button>
          )}
        </>
      )}
    </div>
  );

  const navLink = (item: NavItem, rail: boolean, i?: number) => {
    const active = isActive(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileMenuOpen(false)}
        aria-current={active ? "page" : undefined}
        aria-label={rail ? labelOf(item) : undefined}
        style={i !== undefined ? ({ "--i": i } as CSSProperties) : undefined}
        className={`nav-item group relative flex h-10 items-center gap-3 rounded-xl text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-blue-400 ${rail ? "justify-center px-0" : "px-3"} ${
          active ? "bg-blue-500/15 font-bold text-blue-300" : "font-medium text-gray-400 hover:bg-white/[0.05] hover:text-white"
        }`}
      >
        <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
        {!rail && <span className="truncate">{labelOf(item)}</span>}
        {rail && <span className="rail-tip">{labelOf(item)}</span>}
      </Link>
    );
  };

  const navContent = (rail: boolean) => (
    <nav aria-label="Glavna navigacija" className="space-y-0.5">
      {!rail && (
        <label className="mb-2 flex h-10 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 text-gray-500 focus-within:border-blue-500/40">
          <Icon name="search" className="h-4 w-4 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pretraži meni"
            aria-label="Pretraži meni"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-white outline-none placeholder:text-gray-500"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Obriši pretragu" className="text-gray-500 hover:text-white">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      )}
      {!rail && !q && <p className="px-3 pb-1.5 pt-2 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-gray-500">{mainSection.title}</p>}
      {mainSection.items.filter(match).map((item) => navLink(item, rail))}

      <button
        type="button"
        onClick={toggleFirma}
        aria-expanded={firmaShown}
        aria-label={rail ? "Firma" : undefined}
        className={`group relative mt-2 flex h-11 w-full items-center gap-3 rounded-xl text-sm font-bold text-gray-200 transition-colors hover:bg-white/[0.05] ${rail ? "justify-center" : "px-3"} ${firmaShown && !rail ? "bg-white/[0.03]" : ""}`}
      >
        <Icon name="building" className="h-[18px] w-[18px] shrink-0 text-gray-400" />
        {!rail && (
          <>
            <span>Firma</span>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-extrabold text-gray-500">{firmaSection.items.length}</span>
            <span className={`ml-auto flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.05] text-gray-400 transition-transform duration-500 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] ${firmaShown ? "rotate-180" : ""}`}>
              <Icon name="chevron" className="h-4 w-4" />
            </span>
          </>
        )}
        {rail && <span className="rail-tip">Firma</span>}
      </button>
      <div className={`nav-sub grid transition-[grid-template-rows] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)] ${firmaShown ? "open grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <div className={`space-y-0.5 py-1 ${rail ? "" : "ml-[21px] border-l-2 border-white/[0.07] pl-3"}`}>
            {firmaSection.items.filter(match).map((item, i) => navLink(item, rail, i))}
          </div>
        </div>
      </div>

      <div className="mx-2 my-2.5 h-px bg-white/[0.06]" />
      {isAdmin && (
        <Link
          href="/master-panel"
          onClick={() => setMobileMenuOpen(false)}
          aria-label={rail ? "Master panel" : undefined}
          className={`group relative flex h-10 items-center gap-3 rounded-xl text-sm font-medium text-gray-400 transition-colors hover:bg-white/[0.05] hover:text-white ${rail ? "justify-center" : "px-3"}`}
        >
          <Icon name="shield" className="h-[18px] w-[18px] shrink-0" />
          {!rail && <span className="truncate">Master panel</span>}
          <span className={`${rail ? "absolute right-2 top-2" : "ml-auto"} h-2 w-2 rounded-full bg-amber-400`} />
          {rail && <span className="rail-tip">Master panel</span>}
        </Link>
      )}
      <a
        href="tel:0603050153"
        aria-label={rail ? "Podrška 060 30 50 153" : undefined}
        className={`group relative flex h-10 items-center gap-3 rounded-xl text-sm font-medium text-gray-400 transition-colors hover:bg-white/[0.05] hover:text-white ${rail ? "justify-center" : "px-3"}`}
      >
        <Icon name="message" className="h-[18px] w-[18px] shrink-0" />
        {!rail && <span className="truncate">Podrška · 060 30 50 153</span>}
        {rail && <span className="rail-tip">Podrška · 060 30 50 153</span>}
      </a>
    </nav>
  );

  const profileMenu = (rail: boolean, mobile = false) => (
    <div ref={mobile ? profileRefM : profileRef} className="relative">
      {profileOpen && (
        <div className={`menu-pop absolute bottom-[calc(100%+8px)] z-50 w-64 rounded-2xl border border-white/[0.08] bg-gray-900/95 p-2 shadow-2xl backdrop-blur-2xl ${rail ? "left-0" : "inset-x-0 w-auto"}`}>
          <Link href="/profil" onClick={() => { setProfileOpen(false); setMobileMenuOpen(false); }} className="flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] font-bold text-gray-100 hover:bg-white/[0.06]">
            <Icon name="user" className="h-[17px] w-[17px]" />Moj profil
          </Link>
          <div className="px-2.5 pb-2.5 pt-2">
            <p className="mb-2 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-gray-500">Tema</p>
            <ThemeSwitch compact />
          </div>
          <Link href="/" onClick={() => { setProfileOpen(false); setMobileMenuOpen(false); }} className="flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] font-bold text-gray-100 hover:bg-white/[0.06]">
            <Icon name="home" className="h-[17px] w-[17px]" />Nazad na početnu
          </Link>
          <button type="button" onClick={signOut} className="flex h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13.5px] font-bold text-red-400 hover:bg-red-500/10">
            <Icon name="logout" className="h-[17px] w-[17px]" />Odjavi se
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => setProfileOpen((o) => !o)}
        aria-expanded={profileOpen}
        aria-label="Moj profil i tema"
        className={`flex w-full items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-2 text-left transition-colors hover:bg-white/[0.07] ${rail ? "justify-center" : ""}`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold text-white" style={{ background: "linear-gradient(135deg, #2F5BFF, #6D4CFF)" }}>{initials}</span>
        {!rail && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-bold text-white">{fullName}</span>
              <span className="block truncate text-[11.5px] text-gray-500">{userEmail}</span>
            </span>
            <Icon name="updown" className="h-4 w-4 shrink-0 text-gray-500" />
          </>
        )}
      </button>
    </div>
  );

  return (
    <div
      style={themeVars(theme, light) as CSSProperties}
      className="dash-ink flex h-dvh w-full min-w-0 overflow-hidden bg-gray-950 text-gray-100"
    >
      {/* DESKTOP SIDEBAR: providan meni koji se sklapa u usku traku s ikonama */}
      <aside className={`glass-side relative z-20 m-3 mr-0 hidden shrink-0 flex-col rounded-[22px] border border-white/[0.07] bg-gray-900/55 p-3 shadow-2xl backdrop-blur-2xl transition-[width] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)] md:flex ${collapsed ? "w-[76px]" : "w-72"}`}>
        {brand(collapsed)}
        <div className={`min-h-0 flex-1 ${collapsed ? "overflow-visible" : "overflow-y-auto overflow-x-hidden"} pb-2`}>{navContent(collapsed)}</div>
        {!collapsed && <div className="pb-2"><InstallButton mobileOnly={false} alwaysBs /></div>}
        {profileMenu(collapsed)}
      </aside>

      {/* MOBILNI MENI: otvara se dugmetom ili povlačenjem prsta udesno, zatvara povlačenjem ulijevo */}
      <div ref={overlayRef} className={`fixed inset-0 z-50 overscroll-none md:hidden ${mobileMenuOpen || dragX !== null ? "" : "pointer-events-none"}`} aria-hidden={!mobileMenuOpen}>
        <div
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          style={{
            opacity: dragX !== null ? dragX / (drawerRef.current?.offsetWidth || 300) : mobileMenuOpen ? 1 : 0,
            transition: dragX !== null ? "none" : "opacity 280ms ease",
          }}
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside
          ref={drawerRef}
          style={{
            ...(themeVars(theme, light) as CSSProperties),
            transform: dragX !== null ? `translateX(calc(${dragX}px - 100%))` : mobileMenuOpen ? "translateX(0)" : "translateX(-100%)",
            transition: dragX !== null ? "none" : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="absolute left-0 top-0 flex h-full w-[min(20rem,calc(100vw-3rem))] flex-col rounded-r-[26px] border-r border-white/[0.07] bg-gray-900 shadow-2xl"
          aria-label="Meni"
          inert={!mobileMenuOpen && dragX === null}
        >
          <div className="ios-top-drawer flex h-full flex-col p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {brand(false, () => setMobileMenuOpen(false))}
            <div ref={drawerScrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-none pb-2">{navContent(false)}</div>
            <div className="pb-2"><InstallButton mobileOnly={false} alwaysBs /></div>
            {profileMenu(false, true)}
          </div>
        </aside>
      </div>

      {/* GLAVNI SADRŽAJ */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-96"
          style={{
            background:
              "radial-gradient(60% 100% at 70% 0%, color-mix(in srgb, var(--color-blue-500) 14%, transparent), transparent)",
          }}
        />
        {/* Dva mutna "svjetla" u boji firme koja polako plutaju iza sadržaja */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="dash-orb absolute -right-24 top-24 h-[28rem] w-[28rem] rounded-full blur-3xl"
            style={{ background: "color-mix(in srgb, var(--color-blue-500) 10%, transparent)" }}
          />
          <div
            className="dash-orb-2 absolute -left-32 bottom-0 h-[24rem] w-[24rem] rounded-full blur-3xl"
            style={{ background: "color-mix(in srgb, var(--color-blue-700) 12%, transparent)" }}
          />
        </div>

        <header className="ios-top-header relative z-10 flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-gray-900 px-3 sm:px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Otvori navigaciju"
              aria-expanded={mobileMenuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-300 hover:bg-white/5 md:hidden"
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <h1 className="truncate font-sans text-[15px] font-bold tracking-normal text-gray-100">{currentTitle}</h1>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell key={prefsVersion} getToken={getToken} businessId={business.id} />
            <Link
              href="/profil"
              aria-label="Moj profil"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/15 text-xs font-bold text-blue-300"
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className={`relative min-h-0 min-w-0 flex-1 overflow-x-hidden overscroll-none p-3 ${mobileMenuOpen ? "overflow-y-hidden" : "overflow-y-auto"} sm:p-4 md:p-8`}>
          <BusinessContext.Provider value={ctx}>
            <div key={`${pathname}:${prefsVersion}`} className="page-in">{children}</div>
          </BusinessContext.Provider>
        </main>

        {/* DONJI MENI (mobitel) */}
        <nav
          aria-label="Brza navigacija"
          className="relative z-10 grid shrink-0 grid-cols-5 border-t border-white/[0.07] bg-gray-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        >
          {bottomNav.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active ? "text-blue-300" : "text-gray-500 hover:text-gray-200"
                }`}
              >
                <Icon name={item.icon} className="h-[22px] w-[22px]" />
                {labelOf(item)}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-gray-200"
          >
            <Icon name="menu" className="h-[22px] w-[22px]" />
            Više
          </button>
        </nav>
      </div>
    </div>
  );
}