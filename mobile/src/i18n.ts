// Jedno mjesto za jezike aplikacije: bosanski, hrvatski, srpski (latinica), engleski.
// Tekstovi se pišu na bosanskom i engleskom; hrvatski i srpski nastaju iz bosanskog
// zamjenom riječi koje se razlikuju (rječnik ispod). Sadržaj korisnika se NIKAD ne prevodi:
// pretvaraju se samo tekstovi aplikacije (useT).
export type AppLang = 'bs' | 'hr' | 'sr' | 'en';
export const APP_LANGS: { code: AppLang; label: string; name: string }[] = [
  { code: 'bs', label: 'BS', name: 'Bosanski' },
  { code: 'hr', label: 'HR', name: 'Hrvatski' },
  { code: 'sr', label: 'SR', name: 'Srpski' },
  { code: 'en', label: 'EN', name: 'English' },
];

// Jezik uređaja (npr. "hr-HR") u jezik aplikacije. Ostali ex-YU jezici idu na bosanski, sve drugo na engleski.
export function langFromLocale(locale: string): AppLang {
  const l = locale.toLowerCase();
  if (/^hr\b/.test(l)) return 'hr';
  if (/^sr\b/.test(l)) return 'sr';
  if (/^(bs|sh|cnr|me|sl|mk)\b/.test(l)) return 'bs';
  return 'en';
}

export function deviceLang(): AppLang {
  try {
    return langFromLocale(Intl.DateTimeFormat().resolvedOptions().locale || '');
  } catch {
    return 'bs';
  }
}

// Riječi (ili početak riječi, ako završava s "*") koje se razlikuju od bosanskog.
const HR: [string, string][] = [
  ['ove sedmice', 'ovog tjedna'], ['ova sedmica', 'ovaj tjedan'], ['ovu sedmicu', 'ovaj tjedan'], ['ovoj sedmici', 'ovom tjednu'],
  ['prošle sedmice', 'prošlog tjedna'], ['sljedeće sedmice', 'sljedećeg tjedna'], ['iduće sedmice', 'idućeg tjedna'],
  ['cjenovnik*', 'cjenik*'], ['cjenovnic*', 'cjenic*'],
  ['rezervišite', 'rezervirajte'], ['rezerviši', 'rezerviraj'], ['rezervis*', 'rezervir*'],
  ['sedmica', 'tjedan'], ['sedmicu', 'tjedan'], ['sedmice', 'tjedna'], ['sedmici', 'tjednu'], ['sedmično', 'tjedno'], ['sedmični', 'tjedni'],
  ['uposlenik*', 'zaposlenik*'], ['uposlenic*', 'zaposlenic*'], ['uposleni', 'zaposleni'],
  ['hiljad*', 'tisuć*'], ['kafa', 'kava'], ['kafe', 'kave'], ['opštin*', 'općin*'], ['opšt*', 'opć*'],
  ['tačno', 'točno'], ['tačan', 'točan'], ['tačk*', 'točk*'], ['historij*', 'povijest'],
  ['uslov*', 'uvjet*'], ['izaber*', 'odaber*'], ['izabran*', 'odabran*'],
  ['sačuvaj', 'spremi'], ['sačuvajte', 'spremite'], ['sačuvano', 'spremljeno'], ['sačuvan', 'spremljen'], ['sačuvati', 'spremiti'],
  ['šta', 'što'], ['ko', 'tko'], ['neko', 'netko'], ['niko', 'nitko'], ['ljekar*', 'liječnik*'],
  ['januar', 'siječanj'], ['februar', 'veljača'], ['mart', 'ožujak'], ['april', 'travanj'], ['maj', 'svibanj'], ['juni', 'lipanj'], ['juli', 'srpanj'],
  ['august', 'kolovoz'], ['septembar', 'rujan'], ['oktobar', 'listopad'], ['novembar', 'studeni'], ['decembar', 'prosinac'],
  ['lahko', 'lako'], ['polahko', 'polako'],
];
const SR: [string, string][] = [
  ['korišten*', 'korišćen*'],
  ['uposlenik*', 'radnik*'], ['uposlenic*', 'radnic*'], ['uposleni', 'zaposleni'], ['historij*', 'istorij*'], ['lahko', 'lako'], ['polahko', 'polako'],
  ['sljedeć*', 'sledeć*'], ['mjesec*', 'mesec*'], ['mjeseč*', 'meseč*'], ['mjest*', 'mest*'], ['vrijeme', 'vreme'], ['vrijeme*', 'vreme*'],
  ['uvijek', 'uvek'], ['gdje', 'gde'], ['negdje', 'negde'], ['ovdje', 'ovde'], ['cijen*', 'cen*'], ['cjenovnik*', 'cenovnik*'], ['cjenovnic*', 'cenovnic*'],
  ['djelatnost*', 'delatnost*'], ['nedjelj*', 'nedelj*'], ['srijed*', 'sred*'], ['obavještenj*', 'obaveštenj*'],
  ['obavijest', 'obaveštenje'], ['obavijesti', 'obaveštenja'], ['obavijestima', 'obaveštenjima'],
  ['promjen*', 'promen*'], ['izmjen*', 'izmen*'], ['vidjeti', 'videti'], ['dijel*', 'del*'], ['dio', 'deo'], ['dijeli*', 'deli*'], ['podijeli*', 'podeli*'],
  ['lijep*', 'lep*'], ['bijel*', 'bel*'], ['riječ*', 'reč*'], ['poslije', 'posle'], ['prije', 'pre'], ['zahtjev*', 'zahtev*'], ['mjer*', 'mer*'],
  ['svijet', 'svet'], ['svjet*', 'svet*'], ['bilješk*', 'belešk*'], ['uspješn*', 'uspešn*'], ['vjerovatno', 'verovatno'], ['posjet*', 'poset*'],
  ['unijeti', 'uneti'], ['ocjen*', 'ocen*'], ['vrijedi', 'vredi'], ['dvije', 'dve'], ['pjesm*', 'pesm*'], ['vijest*', 'vest*'], ['odjeć*', 'odeć*'],
  ['mijenja*', 'menja*'], ['primjer*', 'primer*'], ['smjer*', 'smer*'], ['zamjen*', 'zamen*'], ['provjer*', 'prover*'], ['savjet*', 'savet*'],
  ['dijete', 'dete'], ['djec*', 'dec*'], ['tijel*', 'tel*'], ['cijel*', 'cel*'], ['sjedišt*', 'sedišt*'], ['pojedinosti', 'detalji'],
];

const LETTER = 'A-Za-zČĆŽŠĐčćžšđ';
type Rule = { re: RegExp; to: string; stem: boolean };
const compile = (list: [string, string][]): Rule[] =>
  list
    .filter(([a, b]) => a !== b)
    .sort((x, y) => y[0].length - x[0].length)
    .map(([from, to]) => {
      const stem = from.endsWith('*');
      const base = stem ? from.slice(0, -1) : from;
      return { re: new RegExp(`(^|[^${LETTER}])(${base})${stem ? `([${LETTER}]*)` : ''}(?![${LETTER}])`, 'gi'), to: stem ? to.slice(0, -1) : to, stem };
    });
const RULES: Record<'hr' | 'sr', Rule[]> = { hr: compile(HR), sr: compile(SR) };

// Zadržava veliko početno slovo ("Sačuvaj" -> "Spremi").
const matchCase = (src: string, out: string) => (src[0] && src[0] !== src[0].toLowerCase() ? out[0].toUpperCase() + out.slice(1) : out);

export function convertText(text: string, lang: 'hr' | 'sr'): string {
  let out = text;
  for (const r of RULES[lang]) out = out.replace(r.re, (_m, pre: string, word: string, rest = '') => pre + matchCase(word, r.to) + (r.stem ? rest : ''));
  return out;
}

// Pretvara cijeli objekat s tekstovima (stringovi, nizovi, ugniježđeni objekti, funkcije koje vraćaju tekst).
export function convertDeep<T>(value: T, lang: 'hr' | 'sr'): T {
  if (typeof value === 'string') return convertText(value, lang) as T;
  if (typeof value === 'function') {
    const fn = value as unknown as (...a: unknown[]) => unknown;
    return ((...a: unknown[]) => convertDeep(fn(...a), lang)) as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => convertDeep(v, lang)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = convertDeep(v, lang);
    return out as T;
  }
  return value;
}
