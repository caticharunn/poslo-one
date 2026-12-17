// NE MIJENJATI RUČNO: napravljeno iz app/uslovi/page.tsx (scripts/gen-mobile-legal.py).
import React from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { T } from '../ui';
import LegalPage from './LegalPage';

export default function Uslovi() {
  return (
    <LegalPage
      title="Uslovi korištenja"
      updated="5. novembar 2026."
      intro={
        <T>
          Ovi uslovi vrijede za korištenje platforme POSLO ONE (poslo.one). Platformu vodi Harun Ćatić iz Mostara, Bosna i
          Hercegovina (u daljem tekstu: „POSLO ONE”, „mi”). Korištenjem platforme prihvatate ove uslove.
        </T>
      }
      sections={[
        {
          title: '1. Šta je POSLO ONE',
          body: (
            <T>
              POSLO ONE je softver za online zakazivanje termina namijenjen malim firmama (saloni, servisi, autopraonice i
              slično). Firma dobija svoju stranicu za zakazivanje i panel za upravljanje terminima, a njeni klijenti zakazuju
              termine i šalju upite preko te stranice.
            </T>
          ),
        },
        {
          title: '2. Nalozi',
          body: (
            <>
              <T>
                Firma otvara nalog registracijom i odgovorna je za tačnost podataka koje unese (naziv, kontakt, usluge,
                cijene, radno vrijeme) i za čuvanje svoje lozinke. Nalog firme aktiviramo nakon provjere.
              </T>
              <T>
                Klijenti firmi mogu se prijaviti da bi zakazali termin. Termin je dogovor između klijenta i firme; POSLO ONE
                nije strana u tom dogovoru i ne odgovara za izvršenje usluge.
              </T>
            </>
          ),
        },
        {
          title: '3. Paketi, probni period i plaćanje',
          body: (
            <>
              <T>
                Paketi su opisani u aplikaciji POSLO ONE (Moj panel → Paket).
                Nova firma dobija 30 dana besplatnog korištenja. Nakon toga paket se plaća unaprijed, za 1 mjesec ili za 12
                mjeseci (godišnje, uz popust). Jednokratna uplata se ne obnavlja automatski; prije isteka šaljemo podsjetnik.
              </T>
              <T>
                Online plaćanje karticom (bez PayPal naloga) i PayPalom obrađuje PayPal. Podatke o kartici ne vidimo i ne čuvamo.
                Online se naplaćuje u eurima, u iznosu koji odgovara cijeni u KM. Uz PayPal nalog može se uključiti i automatsko
                mjesečno plaćanje, koje se obnavlja dok ga ne otkažete. Paket se može platiti i uplatnicom na račun naveden na
                stranici Paket, uz poziv na broj firme.
              </T>
              <T>
                Ako paket nije plaćen, zakazivanje preko stranice firme i panel se privremeno zaključavaju. Podaci se ne brišu
                i sve se vraća nakon uplate.
              </T>
            </>
          ),
        },
        {
          title: '4. Pravila korištenja',
          body: (
            <T>
              Zabranjeno je koristiti platformu za nezakonite djelatnosti, slanje neželjenih poruka, lažno predstavljanje,
              pokušaje neovlaštenog pristupa ili ometanje rada platforme. Nalog koji krši ova pravila možemo suspendovati.
            </T>
          ),
        },
        {
          title: '5. Dostupnost i odgovornost',
          body: (
            <T>
              Trudimo se da platforma radi bez prekida, ali ne možemo garantovati neprekidan rad. POSLO ONE ne odgovara za
              izgubljenu zaradu ili indirektnu štetu nastalu korištenjem platforme. Naša ukupna odgovornost ograničena je na
              iznos koji je firma platila u posljednja tri mjeseca.
            </T>
          ),
        },
        {
          title: '6. Otkazivanje',
          body: (
            <T>
              Jednokratna uplata se ne obnavlja sama, pa je ne treba otkazivati. Automatsko mjesečno plaćanje možete otkazati u
              bilo kojem trenutku; paket vrijedi do kraja plaćenog perioda. Detalji su na stranici{' '}
              <T cls="text-blue-400" onPress={() => router.push("/povrat-novca")}>Povrat novca i otkazivanje</T>.
            </T>
          ),
        },
        {
          title: '7. Izmjene i kontakt',
          body: (
            <T>
              O bitnim izmjenama uslova obavijestit ćemo firme emailom. Za pitanja pišite na{' '}
              <T cls="text-blue-400" onPress={() => Linking.openURL("mailto:info@poslo.one")}>info@poslo.one</T> ili nazovite
              060 30 50 153.
            </T>
          ),
        },
      ]}
      englishTitle="Terms of Service (English)"
      englishSections={[
        { title: 'Service', body: <T>POSLO ONE (poslo.one) is online booking software (SaaS) for small businesses, operated by Harun Ćatić, Mostar, Bosnia and Herzegovina. Businesses get a booking page and a dashboard; their customers book appointments and send inquiries through that page.</T> },
        { title: 'Accounts', body: <T>Businesses are responsible for the accuracy of their data and for keeping their credentials safe. Appointments are agreements between the customer and the business; POSLO ONE is not a party to them.</T> },
        { title: 'Plans and billing', body: <T>Plans are listed on the Pricing page. New businesses get a 30-day free trial, after which the plan is paid in advance for 1 month or 12 months (yearly, discounted). One-time payments do not renew automatically; we send a reminder before expiry. Card payments (no PayPal account needed) and PayPal payments are processed by PayPal and charged in EUR. With a PayPal account, automatic monthly billing can be enabled and renews until cancelled. Plans can also be paid by bank transfer to the account shown on the Plan page. Unpaid plans are paused (no data is deleted) until payment.</T> },
        { title: 'Acceptable use', body: <T>Illegal activity, spam, impersonation, unauthorized access attempts and disrupting the service are prohibited and may lead to suspension.</T> },
        { title: 'Liability', body: <T>The service is provided as is. Our total liability is limited to the amount paid by the business in the last three months.</T> },
        { title: 'Contact', body: <T>info@poslo.one · +387 60 30 50 153</T> },
      ]}
    />
  );
}
