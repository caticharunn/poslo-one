// Da li je stranica otvorena u instaliranoj aplikaciji (Android/iPhone), a ne u pregledniku.
// Klasu app-mode postavlja skripta u <head> prije prvog crtanja.
export function isInstalledApp() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('app-mode');
}

// "Probaj 30 dana besplatno": u aplikaciji odmah na registraciju (bez cijena), na sajtu na cjenovnik.
export const startFreeHref = () => (isInstalledApp() ? '/registracija' : '/cjenovnik');

// Javlja Android aplikaciji da je stranica nacrtana, pa ona skloni početni ekran s ikonom.
// Tako se ikona vidi samo jednom, bez praznog ekrana i bez drugog ekrana s logom.
export function nativeReady() {
  try {
    const n = (window as unknown as { PosloNative?: { ready?: () => void } }).PosloNative;
    if (n && typeof n.ready === 'function') requestAnimationFrame(() => n.ready!());
  } catch {
    /* nije aplikacija */
  }
}
