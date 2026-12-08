import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { useT } from '../src/lang';
import { SITE } from '../src/theme';

// Kontakt: prepisano iz components/ContactModal.tsx (isti API /api/send-lead).
const TEXT = {
  bs: {
    close: 'Zatvori', thanks: 'Hvala na zahtjevu!', received: 'Vaš zahtjev je uspješno zaprimljen. Uskoro će vam se javiti neko iz', team: 'tima.',
    title: 'Javi nam se', sub: 'Pošalji nam svoje pitanje ili se prijavi za POSLO ONE paket. Tu smo da ti pomognemo!',
    name: 'Ime', namePh: 'Npr. Marko', surname: 'Prezime', surnamePh: 'Npr. Marković', email: 'Email adresa', emailPh: 'Npr. info@biznis.com',
    phone: 'Broj telefona', phonePh: 'Npr. 061 123 456', message: 'Poruka', messagePh: 'Napiši nam ukratko šta ti je potrebno...',
    sending: 'Šaljem...', send: 'Pošalji zahtjev', noMessage: 'Nema dodatne poruke.', sendError: 'Došlo je do greške prilikom slanja zahtjeva.', error: 'Došlo je do greške. Molimo pokušajte ponovo.',
  },
  en: {
    close: 'Close', thanks: 'Thanks for reaching out!', received: "We've received your request. Someone from the", team: 'team will get back to you soon.',
    title: 'Get in touch', sub: "Send us your question or sign up for a POSLO ONE plan. We're here to help!",
    name: 'First name', namePh: 'e.g. John', surname: 'Last name', surnamePh: 'e.g. Smith', email: 'Email address', emailPh: 'e.g. info@business.com',
    phone: 'Phone number', phonePh: 'e.g. +387 61 123 456', message: 'Message', messagePh: 'Tell us briefly what you need...',
    sending: 'Sending...', send: 'Send request', noMessage: 'No additional message.', sendError: 'Something went wrong while sending your request.', error: 'Something went wrong. Please try again.',
  },
};
const field = 'w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white';
const Label = ({ children }: { children: React.ReactNode }) => <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">{children}</T>;

export default function Kontakt() {
  const col = useC();
  const t = useT(TEXT);
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setSending(true); setError('');
    try {
      const res = await fetch(`${SITE}/api/send-lead`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${name} ${surname}`.trim(), email, phone, package: 'Opšta pitanja / Konsultacije', message: message || t.noMessage }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || t.sendError);
      setSuccess(true);
    } catch (e: any) {
      setError(e?.message || t.error);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingVertical: 24 }} keyboardShouldPersistTaps="handled">
          <V cls="rounded-3xl border border-white/10 bg-[#030712] p-6">
            {success ? (
              <V cls="items-center px-4 py-10">
                <V cls="mb-6 h-16 w-16 items-center justify-center rounded-full border border-blue-500/30 bg-blue-600/15"><Icon name="check" size={32} color="#60a5fa" strokeWidth={2.5} /></V>
                <T cls="mb-3 text-center text-2xl font-black tracking-tight text-white">{t.thanks}</T>
                <T cls="text-center text-sm leading-relaxed text-gray-400">{t.received} <T cls="font-semibold text-white">POSLO ONE</T> {t.team}</T>
                <P onPress={() => router.back()} cls="mt-8 rounded-2xl bg-blue-600 px-6 py-3"><T cls="font-bold text-white">{t.close}</T></P>
              </V>
            ) : (
              <>
                <V cls="mb-6">
                  <T cls="mb-2 text-2xl font-black tracking-tight text-white">{t.title}</T>
                  <T cls="text-xs text-gray-400">{t.sub}</T>
                </V>
                <V cls="space-y-4">
                  <V cls="flex flex-row gap-4">
                    <V cls="flex-1"><Label>{t.name}</Label><Input value={name} onChangeText={setName} placeholder={t.namePh} cls={field} /></V>
                    <V cls="flex-1"><Label>{t.surname}</Label><Input value={surname} onChangeText={setSurname} placeholder={t.surnamePh} cls={field} /></V>
                  </V>
                  <V><Label>{t.email}</Label><Input value={email} onChangeText={setEmail} placeholder={t.emailPh} keyboardType="email-address" autoCapitalize="none" cls={field} /></V>
                  <V><Label>{t.phone}</Label><Input value={phone} onChangeText={setPhone} placeholder={t.phonePh} keyboardType="phone-pad" cls={field} /></V>
                  <V><Label>{t.message}</Label><Input value={message} onChangeText={setMessage} placeholder={t.messagePh} multiline cls={field} style={{ minHeight: 110, textAlignVertical: 'top' }} /></V>
                  {error ? <T cls="text-sm text-red-400">{error}</T> : null}
                  <P onPress={submit} disabled={sending} cls={`w-full items-center rounded-2xl bg-blue-600 py-4 ${sending ? 'opacity-50' : ''}`}><T cls="font-bold text-white">{sending ? t.sending : t.send}</T></P>
                </V>
              </>
            )}
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
