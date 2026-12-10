// Opis usluge: redovi koji počinju s "-", "•", "*", "✓" ili brojem ("1.") postaju stavke s kvačicom.
// Ako nijedan red nema oznaku, a opis ima više redova, prvi red je uvod, a ostali su stavke.
// Isti fajl je u mobile/src/shared/serviceDesc.ts (provjerava ga mobilni workflow).
const BULLET = /^\s*(?:[-•*✓✔·]|\d+[.)])\s*/;

export function splitDesc(desc: string | null | undefined, extra: string[] = []): { intro: string; items: string[] } {
  const lines = String(desc || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const marked = lines.some((l) => BULLET.test(l));
  let intro: string[] = [];
  let items: string[] = [];
  if (marked) {
    for (const l of lines) (BULLET.test(l) ? items : intro).push(l.replace(BULLET, '').trim());
  } else if (lines.length > 1) {
    intro = [lines[0]];
    items = lines.slice(1);
  } else {
    intro = lines;
  }
  items = items.filter(Boolean);
  return { intro: intro.join(' '), items: [...items, ...extra.filter((f) => f && !items.includes(f))] };
}
