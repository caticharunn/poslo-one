// NE MIJENJATI RUČNO: napravljeno iz app/privatnost/page.tsx (scripts/gen-mobile-legal.py).
import React from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { T } from '../ui';
import LegalPage from './LegalPage';

export default function Privatnost() {
  return (
    <LegalPage
      title="Politika privatnosti"
      updated="5. novembar 2026."
      intro={
        <T>
          Ova politika objašnjava koje podatke POSLO ONE (poslo.one, Harun Ćatić, Mostar, Bosna i Hercegovina) prikuplja,
          zašto i kako ih štitimo.
        </T>
      }
      sections={[
        {
          title: '1. Koje podatke prikupljamo',
          body: (
            <>
              <T><T cls="font-bold text-white">Firme:</T> naziv, djelatnost, grad, adresa, telefon, email, ime vlasnika, usluge, cijene i radno vrijeme.</T>
              <T><T cls="font-bold text-white">Klijenti firmi:</T> ime i prezime, telefon, email, odabrana usluga i termin, te sadržaj upita koji pošalju.</T>
              <T><T cls="font-bold text-white">Tehnički podaci:</T> osnovni podaci o posjetama (stranica, uređaj, približna lokacija) za statistiku i zaštitu od zloupotrebe.</T>
              <T><T cls="font-bold text-white">Lokacija u aplikaciji:</T> samo kad sami dodirnete filter „U blizini”, aplikacija na telefonu pročita vašu približnu lokaciju da firme poreda po udaljenosti od vašeg grada. Lokacija se obrađuje samo na uređaju, ne šalje se na naše servere i ne čuva se.</T>
            </>
          ),
        },
        {
          title: '2. Zašto ih koristimo',
          body: (
            <T>
              Da bi zakazivanje radilo: prikaz slobodnih termina, slanje potvrda, podsjetnika i obavijesti firmi i klijentu,
              molbe za recenziju i poziva na novi termin (samo ako ih firma uključi), naplata pretplate i podrška. Podatke ne
              prodajemo i ne koristimo za oglašavanje trećih strana.
            </T>
          ),
        },
        {
          title: '3. Ko još obrađuje podatke',
          body: (
            <T>
              Koristimo provjerene servise: Supabase (baza podataka), Vercel (hosting i statistika posjeta), Resend (slanje
              emailova), PayPal (plaćanje; podatke o kartici vidi samo PayPal) i Google Analytics (statistika posjeta).
              Podaci svake firme su odvojeni i firma vidi samo svoje termine i klijente.
            </T>
          ),
        },
        {
          title: '4. Koliko dugo čuvamo podatke',
          body: (
            <T>
              Dok je nalog firme aktivan i koliko je potrebno zbog zakonskih obaveza. Na zahtjev brišemo podatke, osim onih
              koje moramo čuvati po zakonu.
            </T>
          ),
        },
        {
          title: '5. Vaša prava',
          body: (
            <T>
              Možete zatražiti uvid, ispravku ili brisanje svojih podataka, kao i odjavu od emailova koji nisu nužni za termin.
              Klijent firme se za svoje termine može obratiti i direktno firmi.
            </T>
          ),
        },
        {
          title: '6. Kontakt',
          body: (
            <T>
              Za sva pitanja o privatnosti: <T cls="text-blue-400" onPress={() => Linking.openURL("mailto:info@poslo.one")}>info@poslo.one</T> · 060 30 50 153.
            </T>
          ),
        },
      ]}
      englishTitle="Privacy Policy (English)"
      englishSections={[
        { title: 'Data we collect', body: <T>Business details (name, contact, services, prices, hours); customer details needed for bookings (name, phone, email, booked service and time, inquiry text); basic analytics data.</T> },
        { title: 'Purpose', body: <T>To run bookings, send confirmations, reminders and notifications, optional review and rebooking emails enabled by the business, billing and support. We do not sell personal data.</T> },
        { title: 'Processors', body: <T>Supabase (database), Vercel (hosting, analytics), Resend (email), PayPal (payments, card data handled only by PayPal), Google Analytics.</T> },
        { title: 'Your rights', body: <T>You may request access, correction or deletion of your data at info@poslo.one.</T> },
      ]}
    />
  );
}
