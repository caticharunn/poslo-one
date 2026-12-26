// Baza po jednom upitu vraća najviše oko 1000 redova. Gdje treba cijela lista (zauzeti termini, klijenti),
// čita se stranica po stranica, da firmi s puno termina ništa ne "nestane". Upit mora imati stalan redoslijed (order).
type Page = { data: unknown[] | null; error: unknown };

export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Page>, size = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    rows.push(...((data || []) as T[]));
    if (!data || data.length < size) return rows;
  }
}
