// Djelatnosti (iste kao na poslo.one, utils/catalog.ts).
export type Cat = { slug: string; title: string; icon: string };

export const CATS: Cat[] = [
  { slug: 'beauty-saloni', title: 'Frizeri i beauty', icon: 'cut-outline' },
  { slug: 'dubinsko-ciscenje', title: 'Dubinsko i autopraonice', icon: 'car-outline' },
  { slug: 'solarni-sistemi', title: 'Solari i elektro', icon: 'sunny-outline' },
  { slug: 'agencije-za-ciscenje', title: 'Čišćenje', icon: 'sparkles-outline' },
  { slug: 'vile-apartmani', title: 'Vile i apartmani', icon: 'home-outline' },
  { slug: 'sport-i-rekreacija', title: 'Sport i rekreacija', icon: 'football-outline' },
  { slug: 'zdravlje-i-terapije', title: 'Zdravlje i terapije', icon: 'heart-outline' },
  { slug: 'gradjevina-i-radovi', title: 'Građevina i radovi', icon: 'hammer-outline' },
  { slug: 'ostale-usluge', title: 'Ostale usluge', icon: 'business-outline' },
];

export const catTitle = (slug: string) => CATS.find((c) => c.slug === slug)?.title || 'Ostale usluge';

// Firme koje rade po ponudi ili po noćenju: u aplikaciji (zasad) idu na web stranicu firme.
export const isStay = (slug: string) => slug === 'vile-apartmani';
export const isInquiry = (slug: string) => slug === 'gradjevina-i-radovi' || slug === 'solarni-sistemi';

// Isti ključ kao na webu: kategorija iz upisane djelatnosti.
const KEYWORDS: Record<string, string[]> = {
  'beauty-saloni': ['frizer', 'beauty', 'salon', 'kozmet', 'nokt', 'barber', 'brij', 'šminka', 'sminka', 'masaž', 'masaz', 'trepav'],
  'dubinsko-ciscenje': ['dubinsk', 'autopraon', 'praonica', 'detailing', 'auto ', 'vozil', 'pranje'],
  'solarni-sistemi': ['solar', 'elektro', 'energet', 'instalac'],
  'agencije-za-ciscenje': ['čišćenj', 'ciscenj', 'cistac', 'čistač', 'higijen'],
  'vile-apartmani': ['apartman', 'vila', 'smještaj', 'smjestaj', 'noćenj', 'nocenj', 'hostel', 'hotel'],
  'sport-i-rekreacija': ['teren', 'fudbal', 'futsal', 'padel', 'tenis', 'sportsk', 'rekreac', 'balon', 'kuglan', 'bowling', 'squash', 'košark', 'kosark'],
  'zdravlje-i-terapije': ['fizio', 'terap', 'stomatol', 'zubar', 'dental', 'dentist', 'ordinac', 'klinik', 'psiholog', 'nutricion', 'logoped', 'ortoped', 'kiropr', 'rehabil'],
  'gradjevina-i-radovi': ['građevin', 'gradjevin', 'gradevin', 'gradnj', 'iskop', 'adaptac', 'fasad', 'zidar', 'keramič', 'keramic', 'krovop', 'rušenj', 'rusenj', 'bager', 'tesar', 'armirač', 'betonir'],
};

export function categoryOf(value: unknown): string {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'ostale-usluge';
  if (CATS.some((c) => c.slug === raw)) return raw;
  for (const [slug, words] of Object.entries(KEYWORDS)) if (words.some((k) => raw.includes(k))) return slug;
  return 'ostale-usluge';
}
