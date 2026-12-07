// NE MIJENJATI RUČNO: napravljeno iz app/povrat-novca/page.tsx (scripts/gen-mobile-legal.py).
import React from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { T } from '../ui';
import LegalPage from './LegalPage';

export default function PovratNovca() {
  return (
    <LegalPage
      title="Povrat novca i otkazivanje"
      updated="5. novembar 2026."
      intro={<T>Želimo da plaćate samo ako vam POSLO ONE zaista koristi. Zato su pravila jednostavna.</T>}
      sections={[
        {
          title: '1. 30 dana besplatno',
          body: <T>Svaka nova firma prvih 30 dana koristi POSLO ONE besplatno. Ako vam ne odgovara, ne plaćate ništa.</T>,
        },
        {
          title: '2. Bez automatske naplate',
          body: (
            <T>
              Mjesečna i godišnja uplata su jednokratne i ne obnavljaju se same, pa ih ne treba otkazivati. Ako ste uključili
              automatsko mjesečno plaćanje preko PayPal naloga, možete ga otkazati kad god želite na stranici Paket, u svom
              PayPal nalogu ili javljanjem na info@poslo.one. Nakon otkazivanja nema novih naplata, a paket vrijedi do kraja
              već plaćenog perioda.
            </T>
          ),
        },
        {
          title: '3. Povrat novca',
          body: (
            <>
              <T>
                Ako ste nezadovoljni, u roku od <T cls="font-bold text-white">14 dana od prve uplate</T> vraćamo cijeli iznos te uplate,
                bez dodatnih pitanja. Isto važi za <T cls="font-bold text-white">godišnju uplatu</T>: u roku od 14 dana od uplate
                vraćamo cijeli iznos.
              </T>
              <T>
                Za kasnije mjesečne uplate povrat ne vršimo za već započeti mjesec. Ako
                platforma zbog naše greške nije radila duže vrijeme, javite nam se i dogovorit ćemo umanjenje ili povrat.
              </T>
            </>
          ),
        },
        {
          title: '4. Kako se vraća novac',
          body: (
            <T>
              Povrat ide na istu karticu ili PayPal nalog s kojeg je plaćeno, preko PayPala, obično u roku od 5 do 10 radnih
              dana, zavisno od banke. Uplate uplatnicom vraćamo na račun s kojeg su stigle.
            </T>
          ),
        },
        {
          title: '5. Kontakt',
          body: (
            <T>
              <T cls="text-blue-400" onPress={() => Linking.openURL("mailto:info@poslo.one")}>info@poslo.one</T> · 060 30 50 153
            </T>
          ),
        },
      ]}
      englishTitle="Refund and Cancellation Policy (English)"
      englishSections={[
        { title: 'Free trial', body: <T>New businesses get a 30-day free trial.</T> },
        { title: 'Cancellation', body: <T>Monthly and yearly payments are one-time and do not renew automatically. Automatic monthly billing via a PayPal account can be cancelled anytime on the Plan page, in your PayPal account or at info@poslo.one; the plan stays active until the end of the paid period.</T> },
        { title: 'Refunds', body: <T>Full refund of the first payment, or of a yearly payment, if requested within 14 days of that payment. Later monthly payments are not refunded for a month already started, except in case of extended service outages caused by us. Refunds are issued via PayPal to the original card or PayPal account within 5–10 business days.</T> },
        { title: 'Contact', body: <T>info@poslo.one · +387 60 30 50 153</T> },
      ]}
    />
  );
}
