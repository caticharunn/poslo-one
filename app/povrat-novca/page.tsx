import type { Metadata } from 'next';
import LegalPage from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Povrat novca i otkazivanje | POSLO ONE',
  description: 'Pravila otkazivanja pretplate i povrata novca za POSLO ONE.',
};

export default function RefundPage() {
  return (
    <LegalPage
      title="Povrat novca i otkazivanje"
      updated="5. novembar 2026."
      intro={<p>Želimo da plaćate samo ako vam POSLO ONE zaista koristi. Zato su pravila jednostavna.</p>}
      sections={[
        {
          title: '1. 30 dana besplatno',
          body: <p>Svaka nova firma prvih 30 dana koristi POSLO ONE besplatno. Ako vam ne odgovara, ne plaćate ništa.</p>,
        },
        {
          title: '2. Bez automatske naplate',
          body: (
            <p>
              Mjesečna i godišnja uplata su jednokratne i ne obnavljaju se same, pa ih ne treba otkazivati. Ako ste uključili
              automatsko mjesečno plaćanje preko PayPal naloga, možete ga otkazati kad god želite na stranici Paket, u svom
              PayPal nalogu ili javljanjem na info@poslo.one. Nakon otkazivanja nema novih naplata, a paket vrijedi do kraja
              već plaćenog perioda.
            </p>
          ),
        },
        {
          title: '3. Povrat novca',
          body: (
            <>
              <p>
                Ako ste nezadovoljni, u roku od <b className="text-white">14 dana od prve uplate</b> vraćamo cijeli iznos te uplate,
                bez dodatnih pitanja. Isto važi za <b className="text-white">godišnju uplatu</b>: u roku od 14 dana od uplate
                vraćamo cijeli iznos.
              </p>
              <p>
                Za kasnije mjesečne uplate povrat ne vršimo za već započeti mjesec. Ako
                platforma zbog naše greške nije radila duže vrijeme, javite nam se i dogovorit ćemo umanjenje ili povrat.
              </p>
            </>
          ),
        },
        {
          title: '4. Kako se vraća novac',
          body: (
            <p>
              Povrat ide na istu karticu ili PayPal nalog s kojeg je plaćeno, preko PayPala, obično u roku od 5 do 10 radnih
              dana, zavisno od banke. Uplate uplatnicom vraćamo na račun s kojeg su stigle.
            </p>
          ),
        },
        {
          title: '5. Kontakt',
          body: (
            <p>
              <a className="text-blue-400 hover:text-blue-300" href="mailto:info@poslo.one">info@poslo.one</a> · 060 30 50 153
            </p>
          ),
        },
      ]}
      englishTitle="Refund and Cancellation Policy (English)"
      englishSections={[
        { title: 'Free trial', body: <p>New businesses get a 30-day free trial.</p> },
        { title: 'Cancellation', body: <p>Monthly and yearly payments are one-time and do not renew automatically. Automatic monthly billing via a PayPal account can be cancelled anytime on the Plan page, in your PayPal account or at info@poslo.one; the plan stays active until the end of the paid period.</p> },
        { title: 'Refunds', body: <p>Full refund of the first payment, or of a yearly payment, if requested within 14 days of that payment. Later monthly payments are not refunded for a month already started, except in case of extended service outages caused by us. Refunds are issued via PayPal to the original card or PayPal account within 5–10 business days.</p> },
        { title: 'Contact', body: <p>info@poslo.one · +387 60 30 50 153</p> },
      ]}
    />
  );
}
