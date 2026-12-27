import type { EmailContent } from './marketingEmail';
import type { DefaultSequence, SequenceAudience } from './marketingSequences';

// Podsjetnici novim firmama (2, 5. i 10. dan) prilagođeni djelatnosti. Firma dobija samo e-mailove svoje djelatnosti.
type Mail = { subject: string; preheader: string; heading: string; body: string };
type Trio = { 2: Mail; 5: Mail; 10: Mail };

const HI = 'Pozdrav {{ime}},\n\n';
const LINK = '\n\nSvoj link nađete u aplikaciji: Moj panel.';
const POSTER = '\n\nPoster je već spreman: Moj panel → QR poster. Odštampajte ga ili pošaljite PDF u štampariju.';
const WHERE = '\n\nSve se podešava jednom: Moj panel → Podaci o firmi → Više klijenata i recenzija.';
const m = (subject: string, preheader: string, heading: string, body: string): Mail => ({ subject, preheader, heading, body: HI + body });

const GUIDES: Record<string, Trio> = {
  'beauty-saloni': {
    2: m('Kako da vam klijenti prestanu pisati „Ima li termina?”', 'Neka slobodne termine vide sami.', 'Neka termin biraju sami',
      'dok radite, telefon zvoni i poruke se gomilaju. Uradite ovo i dio tih poruka nestaje:\n- **WhatsApp Business:** u automatski odgovor stavite svoj link\n- **Instagram:** kad neko pita za termin, pošaljite mu link umjesto dopisivanja\n- **Google profil:** dodajte link kao stranicu za zakazivanje\n\nKlijent vidi slobodne termine i zakaže u aplikaciji, i navečer kad salon ne radi.' + LINK),
    5: m('QR poster za ogledalo u vašem salonu', 'Klijent zakaže sljedeći termin prije nego što ustane.', 'Ogledalo vam može puniti termine',
      'klijent kod vas sjedi i po sat vremena, i cijelo vrijeme gleda u ogledalo. Zato je to najbolje mjesto za QR poster:\n- **Na ogledalo:** skenira dok čeka\n- **Na pult:** zakaže kad plaća\n- **Na vrata:** zakaže i kad je zatvoreno' + POSTER),
    10: m('Kako da se klijenti vraćaju sami', 'Podsjetnik poslije nekoliko sedmica, bez vašeg truda.', 'Klijent koji se vraća vrijedi najviše',
      'POSLO ONE može umjesto vas:\n- **Pozvati klijenta ponovo:** izaberete, na primjer, 4 sedmice i ko do tada ne zakaže, dobije e-mail\n- **Zamoliti za recenziju:** poslije termina klijent dobije molbu, a ako upišete Google link, i dugme za Google recenziju' + WHERE),
  },
  'dubinsko-ciscenje': {
    2: m('Kako da dobijete termine i dok radite', 'Neka slobodan termin vide bez poziva.', 'Ne možete se javiti dok perete',
      'ruke su vam zauzete, a klijent koji ne dobije odgovor zove drugog. Zato link stavite tamo gdje vas traže:\n- **WhatsApp Business:** u automatski odgovor\n- **Google profil:** kao stranicu za zakazivanje\n- **Facebook i Instagram:** ispod svake slike prije i poslije\n\nKlijent izabere uslugu i termin u aplikaciji, a vama stigne obavijest.' + LINK),
    5: m('Gdje staviti QR poster da vam donese posao', 'Dva dobra mjesta koja vas ne koštaju ništa.', 'Neka vaš rad sam zove klijente',
      'čist auto ili namještaj je najbolja reklama, samo ljudi moraju znati gdje da zakažu:\n- **Na ulaz ili pult:** klijent zakaže dok čeka\n- **Na vozilo:** ako idete na adresu, neka vas vide i komšije' + POSTER),
    10: m('Neka se klijent javi i sljedeći put', 'Podsjetnik i recenzije idu sami.', 'Čisto ne ostaje čisto zauvijek',
      'klijent često zaboravi da je prošlo nekoliko mjeseci. POSLO ONE može umjesto vas:\n- **Podsjetiti ga:** izaberete, na primjer, 12 sedmica i ko do tada ne zakaže, dobije e-mail\n- **Zamoliti za recenziju:** poslije termina klijent dobije molbu, a ako upišete Google link, i dugme za Google recenziju' + WHERE),
  },
  'agencije-za-ciscenje': {
    2: m('Kako do prvih klijenata za čišćenje', 'Tri mjesta gdje vas ljudi već traže.', 'Budite tu kad im zatreba',
      'ljudi čišćenje obično traže kad im treba brzo: selidba, gosti, kraj radova. Zato vaš link treba biti na dohvat ruke:\n- **Google profil:** kao stranica za zakazivanje\n- **WhatsApp Business:** u automatskom odgovoru\n- **Vlasnicima apartmana:** pošaljite im link, njima čišćenje treba stalno\n\nKlijent izabere uslugu i termin u aplikaciji, a vama stigne obavijest.' + LINK),
    5: m('QR poster koji vam nalazi klijente u zgradi', 'Jedan stan često dovede i komšije.', 'Gdje ste jednom čistili, tu vas trebaju opet',
      'kad očistite jedan stan, komšije su vam najbliži sljedeći klijenti:\n- **Na oglasnu ploču zgrade:** uz dozvolu predstavnika\n- **U poslovne prostore koje čistite:** uz dogovor s vlasnikom\n- **Na vaše vozilo:** vide ga svuda gdje radite' + POSTER),
    10: m('Kako jednokratno čišćenje postaje redovno', 'Podsjetnik klijentu ide sam.', 'Stalan klijent je najbolji klijent',
      'poslije prvog čišćenja klijent je najzadovoljniji. POSLO ONE može umjesto vas:\n- **Pozvati ga ponovo:** izaberete, na primjer, 4 sedmice i ko do tada ne zakaže, dobije e-mail\n- **Zamoliti za recenziju:** poslije termina klijent dobije molbu, a ako upišete Google link, i dugme za Google recenziju' + WHERE),
  },
  'zdravlje-i-terapije': {
    2: m('Manje poziva, više vremena za pacijente', 'Neka slobodne termine vide sami.', 'Pacijent zakaže bez poziva',
      'dok ste s pacijentom, ne možete se javljati na telefon. Stavite link tamo gdje vas ljudi traže:\n- **Google profil:** kao stranicu za zakazivanje\n- **WhatsApp Business:** u automatski odgovor\n- **Vaša web stranica i društvene mreže:** na vidno mjesto\n\nPacijent vidi slobodne termine i zakaže u aplikaciji, i van radnog vremena.' + LINK),
    5: m('QR poster za vašu čekaonicu', 'Sljedeći termin zakažu dok čekaju.', 'Čekaonica je pravo mjesto',
      'pacijent u čekaonici ima vremena i telefon u ruci:\n- **U čekaonicu:** zakaže ili pogleda ostale usluge\n- **Na prijemni pult:** odmah uzme sljedeći termin\n- **Na ulazna vrata:** zakaže i kad ne radite' + POSTER),
    10: m('Neka pacijenti ne zaborave na sljedeći dolazak', 'Podsjetnik ide sam.', 'Redovan dolazak, bez zvanja',
      'POSLO ONE može umjesto vas:\n- **Pozvati pacijenta ponovo:** izaberete razmak od 2 do 26 sedmica i ko do tada ne zakaže, dobije e-mail\n- **Zamoliti za recenziju:** poslije termina pacijent dobije molbu, a ako upišete Google link, i dugme za Google recenziju' + WHERE),
  },
  'sport-i-rekreacija': {
    2: m('Kako da popunite prazne termine', 'Ekipe neka same vide kad je slobodno.', 'Slobodan termin neka vide svi',
      'prazan termin ne možete nadoknaditi. Zato neka ekipe same vide kad je slobodno:\n- **Grupe ekipa:** zamolite kapitena da link zakači u WhatsApp ili Viber grupu\n- **WhatsApp Business:** stavite link u automatski odgovor\n- **Google profil:** kao stranicu za zakazivanje\n\nIgrači izaberu termin u aplikaciji, a vama stigne obavijest.' + LINK),
    5: m('QR poster za ulaz i svlačionicu', 'Ekipa zakaže sljedeći termin prije nego što ode.', 'Sljedeći termin dok su još tu',
      'poslije igre se uvijek postavi isto pitanje: „Kad igramo opet?” Neka odgovor bude na zidu:\n- **U svlačionicu:** ekipa je na okupu\n- **Na ulaz:** vidi ga svako ko dođe\n- **Na pult ili kafić:** ako ga imate' + POSTER),
    10: m('Neka se ekipe vraćaju same', 'Podsjetnik i recenzije, bez vašeg truda.', 'Stalna ekipa puni termine',
      'POSLO ONE može umjesto vas:\n- **Pozvati igrače ponovo:** izaberete, na primjer, 2 sedmice i ko do tada ne zakaže, dobije e-mail\n- **Zamoliti za recenziju:** poslije termina dobiju molbu, a ako upišete Google link, i dugme za Google recenziju' + WHERE),
  },
  'vile-apartmani': {
    2: m('Kako do prve direktne rezervacije', 'Gost rezerviše kod vas, bez posrednika.', 'Neka gost dođe pravo kod vas',
      'gosti vas često prvo potraže na Googleu ili Instagramu, pa neka tu nađu vaš link:\n- **Google profil:** kao stranicu za rezervaciju\n- **Instagram i Facebook:** u opisu profila i uz slike smještaja\n- **WhatsApp Business:** u automatskom odgovoru na upit\n\nU Moj panel → Kalendar zauzetosti držite datume tačnim, da gost odmah vidi kad je slobodno.' + LINK),
    5: m('QR poster za vaš smještaj', 'Gost koji je zadovoljan rado dolazi opet.', 'Najlakše je vratiti gosta koji je već tu',
      'dok gost boravi kod vas, pokažite mu gdje sljedeći put može rezervisati direktno:\n- **U smještaj:** pored informacija i lozinke za internet\n- **Na ulaz ili recepciju:** vidi ga i prolaznik\n- **Uz ključeve:** kad ga dočekate ili ispratite' + POSTER),
    10: m('Više recenzija od vaših gostiju', 'Molba ide sama poslije boravka.', 'Gosti vjeruju drugim gostima',
      'recenzija je često ono što presudi. POSLO ONE može umjesto vas:\n- **Zamoliti za recenziju:** poslije boravka gost dobije molbu, a ako upišete Google link, i dugme za Google recenziju\n- **Pozvati gosta ponovo:** izaberete razmak, na primjer 26 sedmica, i gost dobije e-mail' + WHERE),
  },
  'gradjevina-i-radovi': {
    2: m('Kako do prvog upita za posao', 'Neka vam klijent sve napiše odmah.', 'Dok ste na gradilištu, upiti stižu',
      'na gradilištu ne možete uvijek podići telefon. Neka vam klijent pošalje upit, a vi odgovorite kad stignete:\n- **WhatsApp Business:** stavite link u automatski odgovor\n- **Google profil:** dodajte link, tu ljudi traže izvođače\n- **Facebook:** uz svaku sliku završenog posla stavite link\n\nUpit vam stigne u aplikaciju, sve na jednom mjestu.' + LINK),
    5: m('QR poster za gradilište i vozilo', 'Vaš posao gledaju svi koji prođu.', 'Gradilište je vaša najbolja reklama',
      'svako ko prođe vidi šta radite, samo mu recite kako da vas nađe:\n- **Na ogradu gradilišta:** uz dogovor s investitorom\n- **Na vozilo ili mašinu:** vidi se svuda gdje radite\n- **U prodavnicu građevinskog materijala:** gdje vas poznaju, uz dozvolu' + POSTER),
    10: m('Završen posao neka dovede sljedeći', 'Jedan dodir i klijent dobije molbu za recenziju.', 'Dobra riječ donosi posao',
      'ko gradi ili renovira, prvo pita druge kakav je izvođač. Zato:\n- **Upišite link za Google recenzije:** Moj panel → Podaci o firmi → Više klijenata i recenzija\n- **Kad završite posao:** otvorite ga u panelu i jednim dodirom pošaljite klijentu molbu za recenziju\n- **Dodajte slike tog posla:** Moj panel → Usluge i cijene\n\nMolba se šalje samo kad vi izaberete, jednom po poslu.'),
  },
  'solarni-sistemi': {
    2: m('Kako do prvog upita', 'Ljudi već traže ko im to može uraditi.', 'Neka vas nađu kad odluče',
      'ljudi za solare i elektroinstalacije porede više firmi. Neka do vas dođu lako:\n- **Google profil:** dodajte link, tu najčešće traže\n- **WhatsApp Business:** stavite link u automatski odgovor\n- **Facebook:** uz sliku svakog završenog posla stavite link\n\nUpit vam stigne u aplikaciju, pa odgovorite kad siđete s krova.' + LINK),
    5: m('QR poster za vozilo i teren', 'Komšije uvijek pitaju ko je to radio.', 'Jedan krov dovede cijelu ulicu',
      'kad radite na jednoj kući, gleda vas cijela ulica. Iskoristite to:\n- **Na vozilo:** dok stoji ispred kuće\n- **Na ogradu za vrijeme radova:** uz dogovor s vlasnikom\n- **U prodavnicu elektromaterijala:** gdje vas poznaju, uz dozvolu' + POSTER),
    10: m('Završen posao neka dovede sljedeći', 'Jedan dodir i klijent dobije molbu za recenziju.', 'Ljudi vjeruju tuđem iskustvu',
      'prije većeg ulaganja ljudi čitaju recenzije. Zato:\n- **Upišite link za Google recenzije:** Moj panel → Podaci o firmi → Više klijenata i recenzija\n- **Kad završite posao:** otvorite ga u panelu i jednim dodirom pošaljite klijentu molbu za recenziju\n- **Dodajte slike tog posla:** Moj panel → Usluge i cijene\n\nMolba se šalje samo kad vi izaberete, jednom po poslu.'),
  },
  'ostale-usluge': {
    2: m('Kako do prvih klijenata preko linka', 'Stavite ga tamo gdje vas već traže.', 'Neka vas lako nađu',
      'dok radite, ne možete se uvijek javiti na telefon. Neka link odgovara umjesto vas:\n- **WhatsApp Business:** u automatskom odgovoru\n- **Google profil:** kao stranica za zakazivanje\n- **Facebook i Instagram:** u opisu profila i uz slike radova\n\nKlijent izabere uslugu i termin u aplikaciji, a vama stigne obavijest.' + LINK),
    5: m('QR poster za radionicu, vrata ili vozilo', 'Klijent zakaže i kad je zatvoreno.', 'Poster koji radi umjesto vas',
      'stavite ga tamo gdje ga ljudi vide:\n- **Na vrata:** klijent zakaže i kad ne radite\n- **Na pult ili u radionicu:** zakaže dok čeka\n- **Na vozilo:** ako idete na teren' + POSTER),
    10: m('Više recenzija i klijenata koji se vraćaju', 'Oboje ide samo kad jednom uključite.', 'Neka zadovoljan klijent dovede drugog',
      'POSLO ONE može umjesto vas:\n- **Zamoliti za recenziju:** poslije termina klijent dobije molbu, a ako upišete Google link, i dugme za Google recenziju\n- **Pozvati klijenta ponovo:** izaberete razmak od 2 do 26 sedmica i ko do tada ne zakaže, dobije e-mail' + WHERE),
  },
};

export const FOLLOWUP_CATEGORIES = Object.keys(GUIDES);
export const FOLLOWUP_DAYS = [2, 5, 10] as const;

// Tekst za djelatnost firme. Ako je korak ručno izmijenjen u master panelu, važi taj izmijenjeni tekst.
export function contentForCategory<T extends EmailContent & { delay_days: number }>(audience: SequenceAudience, step: T, categorySlug: string, defaults: DefaultSequence[]): T {
  if (audience !== 'trial') return step;
  const original = defaults.find((s) => s.audience === 'trial')?.steps.find((s) => s.delay_days === step.delay_days);
  if (!original || original.body !== step.body || original.subject !== step.subject || original.heading !== step.heading) return step;
  const mail = (GUIDES[categorySlug] || GUIDES['ostale-usluge'])[step.delay_days as 2 | 5 | 10];
  return mail ? { ...step, ...mail } : step;
}
