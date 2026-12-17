import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import SiteShell from "../components/site/SiteShell";
import { THEME_BOOT } from "../utils/colorMode";

export const metadata: Metadata = {
  metadataBase: new URL("https://poslo.one"),
  title: "POSLO ONE – online zakazivanje termina za male firme",
  description:
    "POSLO ONE – online zakazivanje termina za male firme u BiH. Klijenti zakazuju sami, ti dobiješ obavijest. 30 dana besplatno.",
  openGraph: {
    title: "POSLO ONE – online zakazivanje termina za male firme",
    description: "Klijenti zakazuju sami, a ti dobiješ obavijest. Za frizere, salone, auto-praonice, apartmane i druge male firme u BiH. 30 dana besplatno.",
    url: "https://poslo.one",
    siteName: "POSLO ONE",
    locale: "bs_BA",
    type: "website",
    images: [{ url: "/poslo.one.png", width: 1254, height: 1254, alt: "POSLO ONE" }],
  },
  // iPhone (Safari): Appleova traka "Otvori / Preuzmi" za aplikaciju na vrhu stranice.
  itunes: { appId: '6845128889' },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // iPhone: env(safe-area-inset-*) dobija stvarne vrijednosti, pa donja traka ne ide ispod linije za povratak.
  viewportFit: "cover",
  themeColor: "#030712",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="bs"
      data-scroll-behavior="smooth"
      className="antialiased"
      suppressHydrationWarning
    >
      <head>
        {/* Tema (svijetla/tamna/sistem) i boja pozadine od prvog bajta: na sporim telefonima nema bljeska dok se CSS ne učita. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        {/* Ako je izabran engleski, sakrij sadržaj na tren dok se tekst ne prebaci (bez bljeska bosanskog). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var l=localStorage.getItem('poslo_one_lang');if(l!=='bs'&&l!=='en'){var n=((navigator.languages&&navigator.languages[0])||navigator.language||'').slice(0,2).toLowerCase();l=(n===''||['bs','hr','sr','sh','sl','mk','me','cn'].indexOf(n)>=0)?'bs':'en'}if(l==='en'){var d=document.documentElement;d.classList.add('lang-pending');d.lang='en';setTimeout(function(){d.classList.remove('lang-pending')},1500)}}catch(e){}`,
          }}
        />
        {/* Potvrda e-maila iz Android aplikacije (/nalog?app=1): vrati korisnika u aplikaciju. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{(function(){if(location.pathname!=='/nalog'||!/[?&]app=1(&|$)/.test(location.search)||/PosloOneApp/.test(navigator.userAgent))return;var q=location.search.replace(/([?&])app=1(&|$)/,function(m,a,b){return b?a:''}).replace(/[?&]$/,'');var u=encodeURIComponent((q||'?')+location.hash);var t='intent://auth?u='+u+'#Intent;scheme=one.poslo.app;package=one.poslo.app;end';window.__appReturn=t;location.replace(t);document.addEventListener('DOMContentLoaded',function(){var a=document.createElement('a');a.href=t;a.textContent='Vrati se u aplikaciju POSLO ONE';a.style.cssText='position:fixed;z-index:99999;left:16px;right:16px;bottom:32px;padding:18px;border-radius:16px;background:#2563eb;color:#fff;font:700 17px sans-serif;text-align:center;text-decoration:none';document.body.appendChild(a)})})()}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#030712] text-white">
        <SiteShell>{children}</SiteShell>

        {/* Google Analytics */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-SSML2RS1LZ"
          strategy="afterInteractive"
        />

        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){window.dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-SSML2RS1LZ');
          `}
        </Script>

        {/* Web više nije aplikacija: stari service worker se odjavljuje. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.getRegistrations().then(function(rs) { rs.forEach(function(r) { r.unregister(); }); }).catch(function() {});
                });
              }
            `,
          }}
        />
        {/* Vercel Web Analytics (radi kad je uključen u Vercel projektu) */}
        <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}