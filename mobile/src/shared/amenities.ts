// Sadržaji usluge (WiFi, parking, klima...): gotova lista po djelatnosti + vlastiti sadržaji firme.
// Čuva se u services.details (jsonb). Bez uvoza drugih modula (testovi ga učitavaju direktno).
// Isti fajl je u mobile/src/shared/amenities.ts (provjerava ga mobilni workflow).

export const AMENITY_ICONS = [
  'wifi', 'park', 'snow', 'kitch', 'tv', 'wash', 'balc', 'plane', 'bath', 'paw', 'smoke', 'key', 'bed', 'area', 'people',
  'pool', 'hottub', 'coffee', 'view', 'fire', 'child', 'access', 'car', 'seat', 'vac', 'rug', 'shine', 'drop', 'leaf',
  'home', 'clock', 'card', 'shield', 'tool', 'shower', 'ball', 'bolt', 'sun', 'check', 'star', 'heart', 'gift',
] as const;
export type AmenityIcon = (typeof AMENITY_ICONS)[number];

export type Amenity = { key: string; label: string; en: string; icon: AmenityIcon };
export type AmenityGroup = { label: string; en: string; items: Amenity[] };

const a = (key: string, label: string, en: string, icon: AmenityIcon = key as AmenityIcon): Amenity => ({ key, label, en, icon });

const STAY: AmenityGroup[] = [
  { label: 'Osnovno', en: 'Basics', items: [a('wifi', 'Besplatan WiFi', 'Free WiFi'), a('park', 'Parking', 'Parking'), a('snow', 'Klima', 'Air conditioning'), a('tv', 'TV', 'TV'), a('key', 'Samostalna prijava', 'Self check-in'), a('smoke', 'Nepušači', 'Non-smoking')] },
  { label: 'Kuhinja i kupatilo', en: 'Kitchen and bathroom', items: [a('kitch', 'Kuhinja', 'Kitchen'), a('coffee', 'Aparat za kafu', 'Coffee machine'), a('wash', 'Veš mašina', 'Washing machine'), a('bath', 'Vlastito kupatilo', 'Private bathroom'), a('linen', 'Peškiri i posteljina', 'Towels and linen', 'shower')] },
  { label: 'Vani i pogled', en: 'Outdoors and view', items: [a('balc', 'Balkon ili terasa', 'Balcony or terrace'), a('pool', 'Bazen', 'Pool'), a('hottub', 'Jacuzzi', 'Hot tub'), a('view', 'Pogled', 'View'), a('grill', 'Roštilj', 'Barbecue', 'fire')] },
  { label: 'Ostalo', en: 'Other', items: [a('plane', 'Prijevoz s aerodroma', 'Airport shuttle'), a('paw', 'Kućni ljubimci', 'Pets allowed'), a('child', 'Za djecu', 'Family friendly'), a('access', 'Pristupačno', 'Accessible')] },
];

const CAR: AmenityGroup[] = [
  { label: 'Unutrašnjost', en: 'Interior', items: [a('vac', 'Usisavanje', 'Vacuuming'), a('seat', 'Pranje sjedišta', 'Seat cleaning'), a('rug', 'Tepisi i plafon', 'Carpets and headliner'), a('shine', 'Sjaj plastike', 'Plastic shine'), a('scent', 'Osvježavanje mirisa', 'Odour refresh', 'leaf')] },
  { label: 'Vanjsko', en: 'Exterior', items: [a('drop', 'Vanjsko pranje', 'Exterior wash'), a('polish', 'Poliranje', 'Polishing', 'star')] },
  { label: 'Usluga', en: 'Service', items: [a('home', 'Dolazak na adresu', 'We come to you'), a('clock', 'Gotovo isti dan', 'Same-day'), a('card', 'Kartično plaćanje', 'Card payment')] },
];

const BEAUTY: AmenityGroup[] = [
  { label: 'Salon', en: 'Salon', items: [a('wifi', 'Besplatan WiFi', 'Free WiFi'), a('coffee', 'Kafa za klijente', 'Coffee for clients'), a('park', 'Parking', 'Parking'), a('snow', 'Klima', 'Air conditioning'), a('access', 'Pristupačno', 'Accessible')] },
  { label: 'Rad', en: 'Work', items: [a('shield', 'Sterilizacija alata', 'Sterilised tools'), a('leaf', 'Prirodna kozmetika', 'Natural products'), a('child', 'Dječije šišanje', 'Kids welcome'), a('card', 'Kartično plaćanje', 'Card payment'), a('gift', 'Poklon bonovi', 'Gift vouchers')] },
];

const SPORT: AmenityGroup[] = [
  { label: 'Objekat', en: 'Venue', items: [a('shower', 'Tuševi', 'Showers'), a('key', 'Svlačionice', 'Changing rooms'), a('park', 'Parking', 'Parking'), a('bolt', 'Rasvjeta', 'Floodlights'), a('coffee', 'Kafić', 'Café')] },
  { label: 'Ostalo', en: 'Other', items: [a('ball', 'Rekviziti', 'Equipment'), a('wifi', 'Besplatan WiFi', 'Free WiFi'), a('card', 'Kartično plaćanje', 'Card payment'), a('child', 'Za djecu', 'Kids welcome')] },
];

const HEALTH: AmenityGroup[] = [
  { label: 'Ordinacija', en: 'Practice', items: [a('park', 'Parking', 'Parking'), a('access', 'Pristupačno', 'Accessible'), a('snow', 'Klima', 'Air conditioning'), a('wifi', 'Besplatan WiFi', 'Free WiFi')] },
  { label: 'Usluga', en: 'Service', items: [a('shield', 'Licencirano', 'Licensed'), a('home', 'Kućne posjete', 'Home visits'), a('clock', 'Termini vikendom', 'Weekend hours'), a('card', 'Kartično plaćanje', 'Card payment')] },
];

const CLEANING: AmenityGroup[] = [
  { label: 'Usluga', en: 'Service', items: [a('home', 'Dolazak na adresu', 'We come to you'), a('leaf', 'Eko sredstva', 'Eco products'), a('tool', 'Vlastita oprema', 'Own equipment'), a('shield', 'Osigurano', 'Insured'), a('clock', 'Radimo vikendom', 'Weekends'), a('card', 'Kartično plaćanje', 'Card payment')] },
];

const WORKS: AmenityGroup[] = [
  { label: 'Usluga', en: 'Service', items: [a('home', 'Besplatan izlazak na teren', 'Free site visit'), a('shield', 'Garancija', 'Warranty'), a('tool', 'Vlastiti alat', 'Own tools'), a('check', 'Ugovor', 'Written contract'), a('clock', 'Hitne intervencije', 'Emergency call-outs'), a('card', 'Kartično plaćanje', 'Card payment')] },
];

const SOLAR: AmenityGroup[] = [
  { label: 'Usluga', en: 'Service', items: [a('home', 'Besplatan izlazak na teren', 'Free site visit'), a('sun', 'Projekat i proračun', 'Design and estimate'), a('bolt', 'Priključenje na mrežu', 'Grid connection'), a('shield', 'Garancija', 'Warranty'), a('tool', 'Održavanje', 'Maintenance')] },
];

const OTHER: AmenityGroup[] = [
  { label: 'Usluga', en: 'Service', items: [a('wifi', 'Besplatan WiFi', 'Free WiFi'), a('park', 'Parking', 'Parking'), a('access', 'Pristupačno', 'Accessible'), a('home', 'Dolazak na adresu', 'We come to you'), a('clock', 'Radimo vikendom', 'Weekends'), a('shield', 'Garancija', 'Warranty'), a('card', 'Kartično plaćanje', 'Card payment')] },
];

const BY_CATEGORY: Record<string, AmenityGroup[]> = {
  'vile-apartmani': STAY, 'dubinsko-ciscenje': CAR, 'beauty-saloni': BEAUTY, 'sport-i-rekreacija': SPORT,
  'zdravlje-i-terapije': HEALTH, 'agencije-za-ciscenje': CLEANING, 'gradjevina-i-radovi': WORKS, 'solarni-sistemi': SOLAR,
};

export function amenityGroups(category: string | null | undefined): AmenityGroup[] {
  return BY_CATEGORY[String(category || '')] || OTHER;
}

/** Vlastiti sadržaj firme: naziv koji je sama upisala i ikonica koju je izabrala. */
export type CustomAmenity = { t: string; i: AmenityIcon };
export type ServiceDetails = { a?: (string | CustomAmenity)[]; area?: number; guests?: number; beds?: string };

export const MAX_AMENITIES = 40;
const ICONS = new Set<string>(AMENITY_ICONS);
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Provjera i čišćenje onoga što pošalje aplikacija (server ga koristi prije spremanja). */
export function normalizeDetails(raw: unknown): ServiceDetails {
  const b = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const out: ServiceDetails = {};
  const seen = new Set<string>();
  const list: (string | CustomAmenity)[] = [];
  for (const item of Array.isArray(b.a) ? b.a : []) {
    if (list.length >= MAX_AMENITIES) break;
    if (typeof item === 'string') {
      const key = item.trim().slice(0, 30);
      if (/^[a-z]+$/.test(key) && !seen.has(key)) { seen.add(key); list.push(key); }
    } else if (item && typeof item === 'object') {
      const t = clean((item as Record<string, unknown>).t, 40);
      const i = String((item as Record<string, unknown>).i || '');
      const id = 'c:' + t.toLocaleLowerCase('bs');
      if (t && !seen.has(id)) { seen.add(id); list.push({ t, i: (ICONS.has(i) ? i : 'check') as AmenityIcon }); }
    }
  }
  if (list.length) out.a = list;
  const area = Math.round(Number(b.area));
  if (Number.isFinite(area) && area >= 1 && area <= 100000) out.area = area;
  const guests = Math.round(Number(b.guests));
  if (Number.isFinite(guests) && guests >= 1 && guests <= 500) out.guests = guests;
  const beds = clean(b.beds, 80);
  if (beds) out.beds = beds;
  return out;
}

/** Sadržaji za prikaz (gotovi po ključu, vlastiti kako su upisani). Nepoznat ključ se preskače. */
export function amenityList(details: ServiceDetails | null | undefined, category: string | null | undefined, en = false): { label: string; icon: AmenityIcon }[] {
  const all = new Map<string, Amenity>();
  for (const g of amenityGroups(category)) for (const it of g.items) all.set(it.key, it);
  const out: { label: string; icon: AmenityIcon }[] = [];
  for (const item of normalizeDetails(details).a || []) {
    if (typeof item === 'string') {
      const it = all.get(item);
      if (it) out.push({ label: en ? it.en : it.label, icon: it.icon });
    } else out.push({ label: item.t, icon: item.i });
  }
  return out;
}

/** Opis kao običan tekst: prva rečenica se ističe, ostatak ide ispod. Oznake "-", "•" na početku reda se uklanjaju. */
export function descriptionParts(desc: string | null | undefined): { lead: string; rest: string } {
  const text = String(desc || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*✓✔·]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .map((l) => (/[.!?:…]$/.test(l) ? l : l + '.'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return { lead: '', rest: '' };
  const m = text.match(/^(.{12,160}?[.!?])\s+(.+)$/);
  if (!m) return { lead: text, rest: '' };
  return { lead: m[1], rest: m[2] };
}
