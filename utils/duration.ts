// Trajanje usluge iz teksta koji firma upiše ("45 min", "1h", "1h 30min", "1,5h", "1:30", "90").
// Isti fajl je u mobile/src/shared/duration.ts (provjerava ga mobilni workflow).

export function parseDurationMinutes(text: unknown): number | null {
  const s = String(text ?? '').trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(s);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const h = /(\d+(?:\.\d+)?)\s*(?:h|sat|sata|sati|hr|hour|hours)\b/.exec(s) || /(\d+(?:\.\d+)?)\s*h(?=\s*\d)/.exec(s);
  const m = /(\d+(?:\.\d+)?)\s*(?:min|mins|minuta|minute|m)\b/.exec(s);
  if (h || m) {
    let total = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
    if (h && !m) {
      const tail = /h\s*(\d{1,2})$/.exec(s); // "1h30"
      if (tail) total += Number(tail[1]);
    }
    return Number.isFinite(total) && total > 0 ? Math.round(total) : null;
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

// Trajanje termina u minutama za zauzimanje kalendara. Baza (poslo_duration_minutes) ne prima manje od 30,
// pa se kraće usluge (npr. 20 min) računaju kao 30 umjesto ranijih 120. Nepoznato ili predugo: 120, kao do sada.
export function bookingMinutes(text: unknown, fallback = 120): number {
  const n = parseDurationMinutes(text);
  if (n === null || n > 720) return fallback;
  return Math.max(30, n);
}

// Koliko usluga zauzme u kalendaru kad trajanje nije poznato unaprijed ("Ovisno o stanju").
// Vlasnik to upiše u panelu (services.details.block, u minutama); kupci vide samo tekst trajanja.
export function blockMinutes(details: unknown): number | null {
  const v = details && typeof details === 'object' ? (details as Record<string, unknown>).block : null;
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 30 && n <= 720 ? n : null;
}

export function serviceMinutes(duration: unknown, details: unknown, fallback = 120): number {
  return blockMinutes(details) ?? bookingMinutes(duration, fallback);
}
