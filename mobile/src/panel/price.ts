// Cijena iz rezervacije ("25 KM", "1.200 KM", "12,5", "Na upit"): broj za zbrajanje i tekst za prikaz.
export function parsePrice(value: unknown): number {
  let n = String(value ?? '').replace(/[^\d,.-]/g, '');
  if (n.includes(',')) n = n.replace(/\./g, '').replace(',', '.');
  else n = n.replace(/\.(?=\d{3}$)/, '');
  const p = Number.parseFloat(n);
  return Number.isFinite(p) ? p : 0;
}
export function priceLabel(value: unknown, empty = ''): string {
  const s = String(value ?? '').trim();
  if (!s) return empty;
  return /^[\d.,\s]+$/.test(s) ? `${s} KM` : s;
}
