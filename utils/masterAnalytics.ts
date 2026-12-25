// Analitika za Master panel: čista logika bez vanjskih importa (testabilna s `node --test`).
const DAY = 86400000;

const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit' });

// Ponedjeljak sedmice po sarajevskom vremenu, kao 'YYYY-MM-DD'.
export function weekKey(ms: number): string {
  const [y, m, d] = localDate.format(new Date(ms)).split('-').map(Number);
  const day = Date.UTC(y, m - 1, d);
  return new Date(day - ((new Date(day).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
}

// Broj događaja po sedmici, zadnjih `count` sedmica; zadnja je tekuća.
export function weekly(times: number[], now: number, count = 8): { week: string; count: number }[] {
  const last = Date.parse(`${weekKey(now)}T00:00:00Z`);
  const rows = Array.from({ length: count }, (_, i) => ({ week: new Date(last - (count - 1 - i) * 7 * DAY).toISOString().slice(0, 10), count: 0 }));
  const index = new Map(rows.map((r, i) => [r.week, i]));
  for (const t of times) {
    const i = index.get(weekKey(t));
    if (i !== undefined) rows[i].count++;
  }
  return rows;
}

// Isti račun s dodatkom (ime+test@gmail.com) pripada istoj osobi.
export const baseEmail = (email: unknown) => String(email || '').trim().toLowerCase().replace(/\+[^@]*@/, '@');

export type FirmFacts = {
  own: boolean; // firma vlasnika platforme / trajno besplatna: ne ide na listu za pozive
  createdAt: number;
  services: number;
  recent: number; // termini i upiti u zadnjih 30 dana
  lastSeen: number | null;
  app: boolean; // uključene obavijesti u aplikaciji (aplikacija može biti instalirana i bez njih)
  until: number | null; // null = bez isteka
};
export type Reason = { level: 'red' | 'amber'; short: string; text: string };

const days = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'dan' : 'dana'}`;

// Zašto firmu treba nazvati; najvažnije prvo. Prazno = nema razloga.
export function callReasons(f: FirmFacts, now: number): Reason[] {
  if (f.own) return [];
  const out: Reason[] = [];
  const left = f.until === null ? null : Math.ceil((f.until - now) / DAY);
  if (left !== null && left <= 0) out.push({ level: 'red', short: 'Isteklo', text: 'Pristup je istekao.' });
  else if (left !== null && left <= 7) out.push({ level: 'red', short: 'Uskoro ističe', text: `Pristup ističe za ${days(left)}.` });
  if (f.services === 0) out.push({ level: 'red', short: 'Nema usluga', text: 'Nema nijednu uslugu, pa klijenti ne mogu zakazati.' });
  const away = f.lastSeen === null ? null : Math.floor((now - f.lastSeen) / DAY);
  if (away === null) out.push({ level: 'amber', short: 'Nije ulazio', text: 'Još nije ulazio u panel.' });
  else if (away >= 7) out.push({ level: 'amber', short: 'Dugo nije ulazio', text: `Nije ulazio u panel ${days(away)}.` });
  if (!f.app) out.push({ level: 'amber', short: 'Bez obavijesti', text: 'Ne dobija obavijesti na telefon: nisu uključene u aplikaciji ili aplikacija nije instalirana.' });
  if (f.services > 0 && f.recent === 0 && now - f.createdAt >= 14 * DAY) {
    out.push({ level: 'amber', short: 'Nema termina', text: 'Bez ijednog termina i upita u zadnjih 30 dana.' });
  }
  return out;
}

// Broj za WhatsApp: domaći 06x postaje 3876x. Null ako broj nije upotrebljiv.
export function waNumber(phone: unknown): string | null {
  let d = String(phone || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');
  if (/^0\d+$/.test(d)) d = `387${d.slice(1)}`;
  return /^\d{10,15}$/.test(d) ? d : null;
}
