import { NextResponse, type NextRequest } from 'next/server';

// Od 17.12.2026 web je samo promocija. Stranice za zakazivanje, profil i panel vode na /preuzmi (linkovi za aplikaciju).
// API (/api/...) se ne dira: aplikacija ga koristi.
const TO_APP = ['/dashboard', '/termini', '/profil', '/uposlenik', '/promijeni-lozinku', '/zaboravljena-lozinka', '/app'];
const TO_HOME = ['/demo', '/cjenovnik'];
const TO_TERMS = ['/povrat-novca'];

const under = (path: string, base: string) => path === base || path.startsWith(base + '/');

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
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
