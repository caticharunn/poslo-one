import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { Input, P, T, V } from '../ui';
import { sendInquiry } from '../api';
import { useAuth } from '../auth';
import { profileContact } from '../shared/customerContact';
import type { BookingText } from '../shared/bookingText';

// Upit firmi: prepisano iz components/InquiryForm.tsx (šalje na /api/business-inquiry).
export default function Inquiry({ businessSlug, t, service, services, messagePlaceholder }: {
  businessSlug: string; t: BookingText; service?: string; services?: string[]; messagePlaceholder?: string;
}) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [chosen, setChosen] = useState(service || '');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  // Izabrana usluga s liste iznad; upisani tekst ostaje netaknut.
  useEffect(() => { if (service) setChosen(service); }, [service]);
  // Prijavljenom klijentu se ime, telefon i e-mail popune iz profila (samo prazna polja).
  useEffect(() => {
    if (!user) return;
    const c = profileContact(user);
    setName((v) => v || c.name || '');
    setPhone((v) => v || c.phone || '');
    setEmail((v) => v || c.email || '');
  }, [user]);
  const input = 'w-full rounded-xl border border-white/10 bg-[#030712] px-4 py-3 text-base text-white';

  const submit = async () => {
    if (sending || sent) return;
    setError('');
    if (name.trim().length < 2) return setError(t.qErrName);
    if (!/^[+\d][\d\s()/.-]{5,}$/.test(phone.trim())) return setError(t.qErrPhone);
    if (message.trim().length < 5) return setError(t.qErrMessage);
    setSending(true);
    try {
      const result = await sendInquiry({ business_slug: businessSlug, name, phone, email, message, website: '', ...(chosen ? { service: chosen } : {}) });
      if (result?.success) setSent(true);
      else setError(result?.error || t.qErrSend);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t.qErrNet);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <V cls="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
        <T cls="text-sm text-emerald-300">{t.qThanks}</T>
      </V>
    );
  }
  return (
    <V cls="space-y-3">
      <Input cls={input} placeholder={t.qName} value={name} onChangeText={setName} maxLength={100} autoComplete="name" />
      <Input cls={input} placeholder={t.qPhone} value={phone} onChangeText={setPhone} maxLength={40} keyboardType="phone-pad" autoComplete="tel" />
      <Input cls={input} placeholder={t.qEmail} value={email} onChangeText={setEmail} maxLength={120} keyboardType="email-address" autoCapitalize="none" />
      {services && services.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {services.map((s) => (
            <P key={s} onPress={() => setChosen(chosen === s ? '' : s)} cls={`rounded-xl border px-4 py-3 ${chosen === s ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-[#030712]'}`}>
              <T cls={`text-sm font-semibold ${chosen === s ? 'text-white' : 'text-gray-300'}`}>{s}</T>
            </P>
          ))}
        </ScrollView>
      ) : null}
      <Input cls={input} placeholder={messagePlaceholder || t.qMessage} value={message} onChangeText={setMessage} maxLength={2000} multiline style={{ minHeight: 110, textAlignVertical: 'top' }} />
      {error ? <T cls="text-sm text-red-400">{error}</T> : null}
      <P onPress={submit} disabled={sending} cls={`min-h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 ${sending ? 'opacity-50' : ''}`}>
        <T cls="text-sm font-bold text-white">{sending ? t.qSending : t.qSend}</T>
      </P>
    </V>
  );
}
