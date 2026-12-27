// E-mail dobrodošlice po djelatnosti: prvi koraci i savjeti kako da firma dovede klijente (bez importa, da se može testirati).
export type WelcomeGuide = { steps: [string, string, string]; title: string; most: string; tips: [string, string][]; more: string };

const STEPS: WelcomeGuide['steps'] = ['Moj panel → Usluge: dodajte usluge, cijene i slike', 'Podesite radno vrijeme', 'Podijelite svoj link klijentima'];
const JOB_STEPS: WelcomeGuide['steps'] = ['Moj panel → Usluge i cijene: dodajte usluge i slike', 'Popunite podatke o firmi i radno vrijeme', 'Podijelite svoj link klijentima'];

const GUIDES: Record<string, WelcomeGuide> = {
  'beauty-saloni': {
    steps: STEPS, title: 'Kako da vam se termini popune', most: 'najviše termina dolazi', more: 'termina',
    tips: [
      ['Stavite link u opis Instagrama', 'jer vas klijenti tu prvo traže'],
      ['Uz svaku sliku svog rada', 'napišite „Termin preko linka u opisu”'],
      ['Stavite QR poster', '(Moj panel → QR poster) na ogledalo ili pult'],
      ['Kad klijent plaća', 'recite mu da sljedeći termin zakaže preko linka'],
    ],
  },
  'dubinsko-ciscenje': {
    steps: STEPS, title: 'Kako da dobijete više termina', most: 'najviše termina dolazi', more: 'termina',
    tips: [
      ['Objavljujte slike prije i poslije', 'uz link za zakazivanje'],
      ['Pošaljite link dosadašnjim klijentima', 'na WhatsApp ili Viber'],
      ['Kad završite posao', 'dajte klijentu link za sljedeći put'],
      ['Zamolite zadovoljnog klijenta', 'da vas preporuči prijateljima'],
    ],
  },
  'agencije-za-ciscenje': {
    steps: STEPS, title: 'Kako da dobijete stalne klijente', most: 'najviše posla dolazi', more: 'termina',
    tips: [
      ['Pošaljite link klijentima za koje već radite', 'stanarima, firmama i vlasnicima apartmana'],
      ['Objavite link u lokalnim Facebook grupama', 'gdje je to dozvoljeno'],
      ['Poslije čišćenja', 'predložite klijentu redovan termin'],
      ['Zamolite zadovoljnog klijenta', 'da vas preporuči komšijama'],
    ],
  },
  'zdravlje-i-terapije': {
    steps: ['Moj panel → Usluge: dodajte preglede, terapije i cijene', STEPS[1], 'Podijelite svoj link pacijentima'],
    title: 'Kako da pacijenti lakše dođu do termina', most: 'najviše termina dolazi', more: 'termina',
    tips: [
      ['Stavite link na Google profil', 'i na svoje društvene mreže'],
      ['Stavite QR poster u čekaonicu', '(Moj panel → QR poster)'],
      ['Poslije pregleda', 'uputite pacijenta da sljedeći termin zakaže preko linka'],
    ],
  },
  'sport-i-rekreacija': {
    steps: ['Moj panel → Usluge: dodajte terene, cijene i slike', STEPS[1], 'Podijelite svoj link igračima'],
    title: 'Kako da popunite slobodne termine', most: 'najviše termina dolazi', more: 'termina',
    tips: [
      ['Pošaljite link ekipama koje već igraju kod vas', 'da ga podijele u svojoj grupi'],
      ['Stavite QR poster', '(Moj panel → QR poster) na ulaz i u svlačionicu'],
      ['Objavite story', 'kad imate slobodan termin'],
    ],
  },
  'vile-apartmani': {
    steps: ['Moj panel → Smještajne jedinice: dodajte smještaj, cijene i slike', 'Popunite podatke o smještaju', 'Podijelite svoj link gostima'],
    title: 'Kako da dobijete direktne rezervacije', most: 'direktne rezervacije najčešće dolaze', more: 'rezervacija',
    tips: [
      ['Dodajte što više lijepih slika', 'jer gost prvo gleda njih'],
      ['Pošaljite link dosadašnjim gostima', 'da sljedeći put rezervišu direktno kod vas'],
      ['Stavite link u opis', 'Instagram i Facebook profila'],
      ['Ostavite QR poster u smještaju', '(Moj panel → QR poster)'],
    ],
  },
  'gradjevina-i-radovi': {
    steps: JOB_STEPS, title: 'Kako da vam stižu upiti za poslove', most: 'najviše upita dolazi', more: 'upita',
    tips: [
      ['Dodajte slike završenih radova', 'jer to klijenta najviše uvjeri'],
      ['Pošaljite link ljudima za koje ste već radili', 'i zamolite ih za preporuku'],
      ['Stavite QR poster', '(Moj panel → QR poster) na vozilo i gradilište'],
      ['Na upit odgovorite isti dan', 'jer posao često dobije onaj ko se prvi javi'],
    ],
  },
  'solarni-sistemi': {
    steps: JOB_STEPS, title: 'Kako da vam stižu upiti', most: 'najviše upita dolazi', more: 'upita',
    tips: [
      ['Dodajte slike svojih radova', 'a kod solarnih sistema napišite i snagu'],
      ['Pošaljite link dosadašnjim klijentima', 'jer ih komšije često pitaju ko im je radio'],
      ['Stavite link u opis', 'Facebook i Instagram profila'],
      ['Na upit odgovorite isti dan', 'i dogovorite izlazak na teren'],
    ],
  },
  'ostale-usluge': {
    steps: STEPS, title: 'Kako da vas ljudi lakše nađu', most: 'najviše posla dolazi', more: 'klijenata',
    tips: [
      ['Dodajte slike svojih radova', 'da ljudi vide šta radite'],
      ['Pošaljite link dosadašnjim klijentima', 'na WhatsApp ili Viber'],
      ['Stavite QR poster', '(Moj panel → QR poster) na radionicu, vrata ili vozilo'],
      ['Zamolite zadovoljnog klijenta', 'da podijeli vaš link'],
    ],
  },
};

export const welcomeGuide = (categorySlug: string): WelcomeGuide => GUIDES[categorySlug] || GUIDES['ostale-usluge'];
export const GUIDE_CATEGORIES = Object.keys(GUIDES);
