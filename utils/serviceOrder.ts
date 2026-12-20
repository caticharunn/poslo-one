// Redoslijed usluga koji vlasnik sam postavi u panelu (strelice gore/dolje).
// Čuva se kao niz id-eva u businesses.dashboard_prefs['service-order'] (id-evi odvojeni zarezom).
// Usluge kojih nema u nizu (npr. nove) idu na kraj, redom kojim su stigle.
export const SERVICE_ORDER_KEY = 'service-order';
export const MAX_ORDERED = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Iz spremljenog teksta (ili niza) napravi čist niz id-eva, bez duplikata. */
export function parseServiceOrder(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const out: string[] = [];
  for (const p of parts) {
    const id = typeof p === 'string' ? p.trim().toLowerCase() : '';
    if (UUID.test(id) && !out.includes(id)) out.push(id);
    if (out.length >= MAX_ORDERED) break;
  }
  return out;
}

/** Poreda usluge po vlasnikovom redoslijedu; ostale zadrže svoj redoslijed i idu iza. */
export function applyServiceOrder<T extends { id: string }>(list: T[], raw: unknown): T[] {
  const order = parseServiceOrder(raw);
  if (!order.length) return list;
  const pos = new Map(order.map((id, i) => [id, i]));
  return list
    .map((s, i) => ({ s, i, p: pos.get(String(s.id).toLowerCase()) }))
    .sort((a, b) => (a.p ?? MAX_ORDERED + a.i) - (b.p ?? MAX_ORDERED + b.i))
    .map((x) => x.s);
}
