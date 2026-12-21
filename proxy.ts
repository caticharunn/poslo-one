import { NextResponse, type NextRequest } from 'next/server';
const APP_STORE_URL = 'https://apps.apple.com/app/poslo-one/id6845128889';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=one.poslo.app';

// Od 17.12.2026 web je samo promocija. Stranice za zakazivanje, profil i panel vode na /preuzmi (linkovi za aplikaciju).
// API (/api/...) se ne dira: aplikacija ga koristi.
const TO_APP = ['/dashboard', '/termini', '/profil', '/uposlenik', '/promijeni-lozinku', '/zaboravljena-lozinka', '/app'];
const TO_HOME = ['/demo', '/cjenovnik'];
const TO_TERMS = ['/povrat-novca'];

const under = (path: string, base: string) => path === base || path.startsWith(base + '/');

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // poslo.one/app je link za dijeljenje (Google kartica, poruke): iPhone ide u App Store, Android u Google Play,
  // a računar i pretraživači na /preuzmi (stranica s oba dugmeta). Sama stranica /preuzmi se ne mijenja.
  if (path === '/app') {
    const ua = request.headers.get('user-agent') || '';
    const bot = /bot|crawl|spider|preview|facebookexternalhit/i.test(ua);
    if (!bot && /iPhone|iPad|iPod/i.test(ua)) return NextResponse.redirect(APP_STORE_URL, 302);
    if (!bot && /Android/i.test(ua)) return NextResponse.redirect(PLAY_URL, 302);
  }
  let target: string | null = null;
  if (TO_APP.some((b) => under(path, b))) target = '/preuzmi';
  else if (TO_HOME.some((b) => under(path, b))) target = '/';
  else if (TO_TERMS.some((b) => under(path, b))) target = '/uslovi';
  // Katalog: lista i stranice po gradu vode na početnu; stranica firme (/katalog/<slug>) ostaje zbog QR kodova.
  else if (path === '/katalog' || path === '/katalog/' || path.split('/').filter(Boolean).length > 2 && path.startsWith('/katalog/')) target = '/';
  if (!target) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = target;
  url.search = '';
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: ['/dashboard/:path*', '/termini/:path*', '/profil/:path*', '/uposlenik/:path*', '/promijeni-lozinku', '/zaboravljena-lozinka', '/app', '/demo', '/cjenovnik/:path*', '/povrat-novca', '/katalog', '/katalog/:slug/:grad*'],
};
