// Vrijeme termina je uvijek po Mostaru (Europe/Sarajevo), bez obzira gdje je telefon.

/** "2026-12-28T10:00" (po Mostaru) → stvarni trenutak. */
export function sarajevoInstant(wall: string): Date | null {
  const m = String(wall || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!m) return null;
  const asUtc = Date.parse(`${m[1]}T${m[2]}:00Z`);
  if (Number.isNaN(asUtc)) return null;
  const shown = (at: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
    const g = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    return Date.parse(`${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}:00Z`);
  };
  // Dva koraka, da bude tačno i oko pomjeranja sata.
  let at = asUtc - (shown(asUtc) - asUtc);
  at -= shown(at) - asUtc;
  return new Date(at);
}

/** Broj dana od danas do datuma termina (oba "GGGG-MM-DD"). */
export function daysBetween(today: string, date: string): number {
  return Math.round((Date.parse(`${date.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today.slice(0, 10)}T00:00:00Z`)) / 86400000);
}

/** "Danas", "Sutra", "Za 2 dana", "Za 21 dan". */
export function inDays(n: number, lang: 'bs' | 'en'): string {
  if (n <= 0) return lang === 'en' ? 'Today' : 'Danas';
  if (n === 1) return lang === 'en' ? 'Tomorrow' : 'Sutra';
  if (lang === 'en') return `In ${n} days`;
  return `Za ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'dan' : 'dana'}`;
}

/** Adresa i grad za prikaz; grad se ne ponavlja kad je već u adresi ("Mostar, Mostar"). */
export function placeOf(address: string | null | undefined, city: string | null | undefined): string {
  const a = String(address || '').trim(), c = String(city || '').trim();
  if (!a || !c) return a || c;
  return a.toLowerCase().split(/[\s,]+/).join(' ').includes(c.toLowerCase()) ? a : `${a}, ${c}`;
}
