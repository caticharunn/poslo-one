// Bosanska množina: 1 firma, 2 firme, 5 firmi, 21 firma, 12 firmi.
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(Math.trunc(n)) % 100;
  const b = a % 10;
  if (b === 1 && a !== 11) return one;
  if (b >= 2 && b <= 4 && (a < 12 || a > 14)) return few;
  return many;
}
export const count = (n: number, one: string, few: string, many: string) => `${n} ${plural(n, one, few, many)}`;
