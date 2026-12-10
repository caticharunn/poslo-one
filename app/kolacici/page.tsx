import type { Metadata } from 'next';
import LegalPage from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Politika kolačića | POSLO ONE',
  description: 'Koje kolačiće i lokalnu pohranu POSLO ONE koristi, zašto i kako ih možete obrisati.',
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Politika kolačića"
      updated="10. decembar 2026."
      intro={
        <p>
          Kolačići su male datoteke koje preglednik sprema na vaš uređaj. POSLO ONE (poslo.one, Harun Ćatić, Mostar, Bosna i
          Hercegovina) koristi kolačiće i lokalnu pohranu preglednika samo koliko je potrebno da sajt radi i da znamo kako se
          koristi. Ne koristimo kolačiće za oglašavanje.
        </p>
      }
      sections={[
        {
          title: '1. Neophodni kolačići',
          body: (
            <>
              <p><b className="text-white">Prijava:</b> drže vas prijavljenim na nalog dok se ne odjavite (Supabase).</p>
              <p><b className="text-white">Postavke:</b> pamte izabrani jezik i to da ste vidjeli obavijest o kolačićima.</p>
              <p>Bez njih se ne biste mogli prijaviti ni zakazati termin, pa za njih ne tražimo posebnu saglasnost.</p>
            </>
          ),
        },
        {
          title: '2. Statistika posjeta',
          body: (
            <p>
              Koristimo Google Analytics i Vercel statistiku da vidimo koliko ljudi posjeti sajt i koje stranice koriste.
              Podaci su zbirni i ne služe za oglašavanje niti za praćenje na drugim sajtovima.
            </p>
          ),
        },
        {
          title: '3. Koliko traju',
          body: (
            <p>
              Kolačići za prijavu traju dok ste prijavljeni. Postavke ostaju dok ih ne obrišete. Google Analytics kolačići
              traju najviše 2 godine.
            </p>
          ),
        },
        {
          title: '4. Kako ih obrisati',
          body: (
            <p>
              Kolačiće možete obrisati ili blokirati u postavkama svog preglednika (Chrome, Safari, Firefox, Edge). Ako
              blokirate neophodne kolačiće, prijava i zakazivanje neće raditi.
            </p>
          ),
        },
        {
          title: '5. Više informacija',
          body: (
            <p>
              Kako obrađujemo lične podatke, pročitajte u <a className="text-blue-400 hover:text-blue-300" href="/privatnost">Politici privatnosti</a>.
              Pitanja: <a className="text-blue-400 hover:text-blue-300" href="mailto:info@poslo.one">info@poslo.one</a>.
            </p>
          ),
        },
      ]}
      englishTitle="Cookie Policy (English)"
      englishSections={[
        { title: 'Essential cookies', body: <p>Keep you signed in (Supabase) and remember your language and that you have seen the cookie notice. The site cannot work without them.</p> },
        { title: 'Analytics', body: <p>Google Analytics and Vercel Analytics show us, in aggregate, how the site is used. We do not use cookies for advertising.</p> },
        { title: 'Duration', body: <p>Sign-in cookies last while you are signed in, settings until you delete them, Google Analytics cookies up to 2 years.</p> },
        { title: 'Managing cookies', body: <p>You can delete or block cookies in your browser settings. Blocking essential cookies stops sign-in and booking from working. Questions: info@poslo.one.</p> },
      ]}
    />
  );
}
