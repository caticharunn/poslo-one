import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { useT } from '../src/lang';
import { SITE } from '../src/theme';

// Sponzorstva (nacrt B, 20.12.2026): kratko i iskreno objašnjenje + upit (isti API kao Kontakt, stiže na Telegram).
// Bez cijena: trajanje, cijena i plaćanje se uvijek dogovaraju direktno.
const TEXT = {
  bs: {
    chip: 'Sponzorstva', title: 'Budite prvi u svojoj djelatnosti',
    sub: 'Sponzorisana firma stoji na vrhu svoje djelatnosti u aplikaciji, pa je klijenti vide prvu.',
    seeAs: 'Ovako vas klijenti vide:', yourFirm: 'Vaša firma', badge: 'Sponzorisano',
    points: ['Prvo mjesto u vašoj djelatnosti', 'Zlatna oznaka i okvir', 'Mi uključujemo i gasimo, vi ništa ne podešavate'],
    howTitle: 'Kako se dogovaramo',
    how: 'Sve dogovaramo direktno s vama: koliko traje sponzorstvo, cijenu i način plaćanja. Nema automatske naplate ni obaveze. Kad se sponzorstvo završi, oznaka se sama ugasi.',
    formTitle: 'Pošaljite upit', firm: 'Naziv firme', firmPh: 'Npr. Salon Lana', phone: 'Telefon', phonePh: 'Npr. 061 123 456',
    email: 'E-mail (nije obavezno)', emailPh: 'Npr. info@firma.ba', note: 'Poruka (nije obavezno)', notePh: 'Npr. zanima me sponzorstvo za februar',
    send: 'Pošalji upit', sending: 'Šaljem...', need: 'Upišite naziv firme i telefon ili e-mail.',
    thanks: 'Hvala, upit je poslan!', thanksSub: 'Javit ćemo vam se da se dogovorimo.', close: 'Zatvori', error: 'Slanje nije uspjelo. Pokušajte ponovo.',
  },
  en: {
    chip: 'Sponsorships', title: 'Be first in your category',
    sub: 'A sponsored business is shown at the top of its category in the app, so clients see it first.',
    seeAs: 'This is how clients see you:', yourFirm: 'Your business', badge: 'Sponsored',
    points: ['First place in your category', 'Gold badge and frame', 'We switch it on and off, you set up nothing'],
    howTitle: 'How we agree',
    how: 'We agree everything directly with you: how long the sponsorship lasts, the price and how you pay. No automatic charges and no commitment. When the sponsorship ends, the badge switches off by itself.',
    formTitle: 'Send an inquiry', firm: 'Business name', firmPh: 'e.g. Salon Lana', phone: 'Phone', phonePh: 'e.g. +387 61 123 456',
    email: 'E-mail (optional)', emailPh: 'e.g. info@business.com', note: 'Message (optional)', notePh: 'e.g. interested in February',
    send: 'Send inquiry', sending: 'Sending...', need: 'Enter the business name and a phone or e-mail.',
    thanks: 'Thanks, your inquiry was sent!', thanksSub: 'We will get back to you to agree the details.', close: 'Close', error: 'Sending failed. Please try again.',
  },
};
const field = 'w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white';
const Label = ({ children }: { children: React.ReactNode }) => <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">{children}</T>;

export default function Sponzorstva() {
  const col = useC();
  const t = useT(TEXT);
  const [firm, setFirm] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (sending) return;
    if (!firm.trim() || (!phone.trim() && !email.trim())) return setError(t.need);
    setSending(true); setError('');
    try {
      const res = await fetch(`${SITE}/api/send-lead`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: firm.trim(), email: email.trim(), phone: phone.trim(), package: 'Sponzorstvo', message: note.trim() || 'Upit za sponzorstvo.' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || t.error);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t.error);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <V cls="self-start rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1">
            <T cls="text-[11px] font-bold uppercase tracking-widest text-amber-300">{t.chip}</T>
          </V>
          <T display cls="mt-3 text-3xl font-black tracking-tight text-white">{t.title}</T>
          <T cls="mt-2 text-sm leading-relaxed text-gray-400">{t.sub}</T>

          <T cls="mt-6 text-xs font-semibold text-slate-400">{t.seeAs}</T>
          <V cls="mt-2 rounded-3xl border border-amber-500/50 bg-[#0b0f19] p-5">
            <V cls="self-start rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1">
              <T cls="text-[10px] font-bold uppercase tracking-wider text-amber-300">{t.badge}</T>
            </V>
            <V cls="mt-4 flex-row items-center gap-3">
              <V cls="h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06]"><Icon name="building" size={22} color="#cbd5e1" /></V>
              <T cls="text-lg font-extrabold text-white">{t.yourFirm}</T>
            </V>
          </V>

          <V cls="mt-5 gap-2.5">
            {t.points.map((p) => (
              <V key={p} cls="flex-row items-center gap-3">
                <V cls="h-6 w-6 items-center justify-center rounded-full bg-amber-500/15"><Icon name="check" size={14} color="#fcd34d" strokeWidth={2.5} /></V>
                <T cls="flex-1 text-sm text-slate-200">{p}</T>
              </V>
            ))}
          </V>

          <V cls="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <T cls="text-base font-bold text-white">{t.howTitle}</T>
            <T cls="mt-1.5 text-sm leading-relaxed text-slate-300">{t.how}</T>
          </V>

          <V cls="mt-6 rounded-3xl border border-white/10 bg-[#0b0f19] p-5">
            {sent ? (
              <V cls="items-center py-6">
                <V cls="mb-4 h-14 w-14 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/15"><Icon name="check" size={28} color="#fcd34d" strokeWidth={2.5} /></V>
                <T cls="text-center text-xl font-black text-white">{t.thanks}</T>
                <T cls="mt-1 text-center text-sm text-gray-400">{t.thanksSub}</T>
                <P onPress={() => router.back()} cls="mt-6 rounded-2xl bg-blue-600 px-6 py-3"><T cls="font-bold text-white">{t.close}</T></P>
              </V>
            ) : (
              <V cls="space-y-4">
                <T cls="text-lg font-extrabold text-white">{t.formTitle}</T>
                <V><Label>{t.firm}</Label><Input value={firm} onChangeText={setFirm} placeholder={t.firmPh} maxLength={80} cls={field} /></V>
                <V><Label>{t.phone}</Label><Input value={phone} onChangeText={setPhone} placeholder={t.phonePh} keyboardType="phone-pad" maxLength={30} cls={field} /></V>
                <V><Label>{t.email}</Label><Input value={email} onChangeText={setEmail} placeholder={t.emailPh} keyboardType="email-address" autoCapitalize="none" maxLength={120} cls={field} /></V>
                <V><Label>{t.note}</Label><Input value={note} onChangeText={setNote} placeholder={t.notePh} multiline maxLength={600} cls={field} style={{ minHeight: 90, textAlignVertical: 'top' }} /></V>
                {error ? <T cls="text-sm text-red-400">{error}</T> : null}
                <P onPress={submit} disabled={sending} cls={`w-full items-center rounded-2xl bg-blue-600 py-4 ${sending ? 'opacity-50' : ''}`}><T cls="font-bold text-white">{sending ? t.sending : t.send}</T></P>
              </V>
            )}
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
