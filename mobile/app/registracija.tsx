import React, { useEffect, useRef, useState } from 'react';
import { HIDE_PRICING } from '../src/store';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../src/supabase';
import { SITE } from '../src/theme';
import { CATALOG_CATEGORIES, categoryText } from '../src/shared/catalog';
import { authErrorText } from '../src/shared/authErrors';
import { googleSignIn } from '../src/google';
import { AppleButton, appleSignIn } from '../src/apple';
import GoogleMark from '../src/GoogleMark';
import { useMode } from '../src/mode';

// Registracija firme u dva koraka (nacrt C): prvo nalog (Google, Apple ili e-mail), pa podaci o firmi.
// Isti API kao web: /api/register-business. Ko je već prijavljen, odmah upisuje podatke o firmi.
const TEXT = {
  bs: {
    error: 'Došlo je do greške prilikom registracije.', created: 'Nalog je kreiran!',
    confirm: 'Potvrdite e-mail adresu preko linka koji smo vam poslali, a zatim se prijavite i podesite svoju stranicu: usluge, cijene, radno vrijeme i logo.',
    login: 'Prijavite se u panel', back: 'Nazad na početnu', title: 'Registrujte svoj biznis',
    sub: HIDE_PRICING ? 'Panel vam se otvara odmah nakon registracije, a prvih 30 dana je besplatno.' : 'Panel vam se otvara odmah nakon registracije, a prvih 30 dana je besplatno. Paket birate i plaćate kasnije, kad se odlučite.',
    owner: 'Ime i prezime', business: 'Naziv biznisa', businessPh: 'npr. Frizerski salon Ana', city: 'Grad', phone: 'Telefon', category: 'Djelatnost',
    pickCategory: 'Izaberite djelatnost', password: 'Lozinka', passwordPh: 'Najmanje 6 znakova', email: 'E-mail',
    need: { owner: 'Upišite ime i prezime.', business: 'Upišite naziv biznisa.', category: 'Izaberite djelatnost.', email: 'Upišite e-mail.', password: 'Lozinka mora imati najmanje 6 znakova.' }, creating: 'Otvaramo panel...', create: 'Otvori moj panel',
    step1: 'Korak 1 od 2 · Vaš nalog', step1Text: 'Nalogom ulazite u svoj panel. Ako već imate nalog u aplikaciji, izaberite isti. Vaši termini ostaju.',
    google: 'Nastavi s Googleom', googleHint: 'Bez nove lozinke. Najbrže ako imate Gmail.',
    appleHint: 'Bez nove lozinke. Kad Apple pita, izaberite da podijelite svoj e-mail, da vam obavijesti sigurno stižu.',
    byEmail: 'Nastavi s e-mailom', byEmailHint: 'Upišete svoj e-mail i lozinku.',
    step2: 'Korak 2 od 2 · Vaša firma', step2Text: 'Upišite osnovno. Usluge, cijene, radno vrijeme i slike dodajete poslije u panelu.',
    signedAs: 'Prijavljeni ste kao', other: 'Izaberi drugi način prijave',
    businessHint: 'Ovako će vas klijenti vidjeti u aplikaciji.', categoryHint: 'Po djelatnosti vas klijenti lakše nađu.',
    emailHint: 'Već imate nalog s ovim e-mailom? Upišite lozinku tog naloga.',
    authFailed: 'Prijava nije uspjela. Pokušajte ponovo.',
    confirmTitle: 'Još samo potvrdite e-mail', confirmText: 'Poslali smo vam e-mail na ovu adresu:', confirmWhy: 'Otvorite link u njemu, pa se vratite ovdje. Tako niko drugi ne može koristiti vaš e-mail. Provjerite i Spam.',
    confirmed: 'E-mail je potvrđen, otvori panel', checking: 'Provjeravamo...', resend: 'Pošalji e-mail ponovo', resent: 'E-mail je ponovo poslan.',
  },
  en: {
    error: 'Something went wrong during sign-up.', created: 'Your account is created!',
    confirm: 'Confirm your email address using the link we sent you, then log in and set up your page: services, prices, working hours and logo.',
    login: 'Log in to the panel', back: 'Back to home', title: 'Register your business',
    sub: HIDE_PRICING ? 'Your panel opens right after sign-up, and the first 30 days are free.' : 'Your panel opens right after sign-up, and the first 30 days are free. You choose and pay for a plan later, when you decide.',
    owner: 'Full name', business: 'Business name', businessPh: "e.g. Anna's Hair Salon", city: 'City', phone: 'Phone', category: 'Category',
    pickCategory: 'Choose a category', password: 'Password', passwordPh: 'At least 6 characters', email: 'Email',
    need: { owner: 'Enter your full name.', business: 'Enter the business name.', category: 'Choose a category.', email: 'Enter your email.', password: 'The password must have at least 6 characters.' }, creating: 'Opening your panel...', create: 'Open my panel',
    step1: 'Step 1 of 2 · Your account', step1Text: 'You use this account to open your panel. If you already have an account in the app, choose the same one. Your bookings stay.',
    google: 'Continue with Google', googleHint: 'No new password. Fastest if you have Gmail.',
    appleHint: 'No new password. When Apple asks, choose to share your email so that notifications reach you.',
    byEmail: 'Continue with email', byEmailHint: 'You enter your email and a password.',
    step2: 'Step 2 of 2 · Your business', step2Text: 'Enter the basics. You add services, prices, working hours and photos later in the panel.',
    signedAs: 'You are signed in as', other: 'Choose another way to sign in',
    businessHint: 'This is how clients will see you in the app.', categoryHint: 'The category helps clients find you.',
    emailHint: 'Already have an account with this email? Enter the password of that account.',
    authFailed: 'Sign-in failed. Please try again.',
    confirmTitle: 'Just confirm your email', confirmText: 'We sent an email to this address:', confirmWhy: 'Open the link in it, then come back here. This way nobody else can use your email. Check Spam too.',
    confirmed: 'Email confirmed, open the panel', checking: 'Checking...', resend: 'Send the email again', resent: 'The email was sent again.',
  },
};
const field = 'w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white';
const Label = ({ children }: { children: React.ReactNode }) => <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{children}</T>;
const Hint = ({ children, left }: { children: React.ReactNode; left?: boolean }) => <T cls={`mt-2 text-xs leading-relaxed text-slate-400 ${left ? '' : 'text-center'}`}>{children}</T>;

export default function Registracija() {
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const [ownerName, setOwnerName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState(false);
  const [note, setNote] = useState('');
  const { resolved } = useMode();
  // Prvi korak je izbor naloga; ko je već prijavljen, preskače ga.
  const [step, setStep] = useState<'nalog' | 'firma'>('nalog');
  const [ready, setReady] = useState(false);
  const here = useRef(true);
  // Već prijavljen (npr. Google): e-mail je njegov, lozinka ne treba.
  const [signedInEmail, setSignedInEmail] = useState('');
  // Prijavljen nalog: e-mail i ime se popune sami, a ko već ima firmu ide pravo u panel.
  const useAccount = async (user: User) => {
    const owns = Promise.resolve(supabase.from('profiles').select('business_id').eq('id', user.id).maybeSingle())
      .then(({ data }) => { if (data?.business_id && here.current) { router.replace('/panel'); return true; } return false; }, () => false);
    // Na slaboj vezi se ne čeka duže od 2 sekunde: obrazac se pokaže, a provjera završi u pozadini.
    if (await Promise.race([owns, new Promise<boolean>((done) => { setTimeout(() => done(false), 2000); })])) return;
    const meta = user.user_metadata || {};
    const known = String(meta.poslo_name || meta.full_name || meta.name || '').trim();
    setSignedInEmail(user.email || ''); setEmail(user.email || '');
    if (known) setOwnerName((v) => v || known);
    setStep('firma');
  };
  useEffect(() => {
    let alive = true;
    here.current = true;
    (async () => {
      try {
        const user = (await supabase.auth.getSession()).data.session?.user;
        if (alive && user?.email) await useAccount(user);
      } catch { /* bez veze: ostaje izbor naloga */ }
      if (alive) setReady(true);
    })();
    return () => { alive = false; here.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const continueWith = async (signIn: () => Promise<Session | null>) => {
    if (loading) return;
    setLoading(true); setErrorMsg('');
    try {
      const session = await signIn();
      if (session) await useAccount(session.user);
    } catch (err) {
      setErrorMsg(authErrorText(err, lang, t.authFailed));
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    const missing = !ownerName.trim() ? t.need.owner : !businessName.trim() ? t.need.business : !category ? t.need.category
      : !email.trim() ? t.need.email : !signedInEmail && password.length < 6 ? t.need.password : '';
    if (missing) { setErrorMsg(missing); return; }
    setLoading(true); setErrorMsg('');
    try {
      // Već prijavljen (npr. Google nalog bez lozinke): server prihvata nalog po prijavi.
      const token = signedInEmail ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const response = await fetch(`${SITE}/api/register-business`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ ownerName, businessName, email: email.trim(), password: signedInEmail ? `g-${Date.now()}-session` : password, phone, city, category }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t.error);
      if (signedInEmail) { router.replace('/panel?dobrodoslica=1' as any); return; }
      if (!result.needsEmailConfirmation) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (!error) { router.replace('/panel?dobrodoslica=1' as any); return; }
      }
      setSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message || t.error);
    } finally {
      setLoading(false);
    }
  };

  // Poslije potvrde e-maila panel se otvara istom lozinkom, bez ponovnog upisivanja.
  const openAfterConfirm = async () => {
    setLoading(true); setErrorMsg(''); setNote('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) { setErrorMsg(authErrorText(error, lang, t.authFailed)); return; }
    router.replace('/panel?dobrodoslica=1' as any);
  };
  const resend = async () => {
    setLoading(true); setErrorMsg(''); setNote('');
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: `${SITE}/nalog` } });
    setLoading(false);
    if (error) setErrorMsg(authErrorText(error, lang, t.authFailed)); else setNote(t.resent);
  };

  if (success) {
    return (
      <View style={{ flex: 1, backgroundColor: col('#030712') }}>
        <AppHeader back />
        <V cls="flex-1 justify-center px-4 py-12">
          <V cls="space-y-5 rounded-[28px] border border-emerald-500/30 bg-[#080d1c]/90 p-8 items-center">
            <V cls="h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10"><T cls="text-2xl text-emerald-400">✓</T></V>
            <T display cls="text-center text-2xl font-extrabold text-white">{t.confirmTitle}</T>
            <V cls="gap-2">
              <T cls="text-center text-sm text-slate-400">{t.confirmText}</T>
              <T cls="text-center text-base font-bold text-white">{email.trim()}</T>
              <T cls="text-center text-sm leading-relaxed text-slate-400">{t.confirmWhy}</T>
            </V>
            {errorMsg ? <T cls="text-center text-sm text-red-400">{errorMsg}</T> : null}
            {note ? <T cls="text-center text-sm text-emerald-400">{note}</T> : null}
            <P onPress={openAfterConfirm} disabled={loading} cls={`w-full items-center rounded-xl bg-blue-600 py-3.5 ${loading ? 'opacity-50' : ''}`}><T cls="text-sm font-bold text-[#fffffe]">{loading ? t.checking : t.confirmed}</T></P>
            <P onPress={resend} disabled={loading} cls="py-1"><T cls="text-sm font-semibold text-blue-400">{t.resend}</T></P>
            <P onPress={() => router.replace('/')}><T cls="text-xs text-slate-500">{t.back}</T></P>
          </V>
        </V>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingVertical: 32 }} keyboardShouldPersistTaps="handled">
          <V cls="rounded-[28px] border border-white/10 bg-[#080d1c]/90 p-8">
            <V cls="mb-6">
              <T display cls="mb-2 text-2xl font-extrabold tracking-tight text-white">{t.title}</T>
              <T cls="text-sm text-slate-400">{t.sub}</T>
            </V>
            {!ready ? <ActivityIndicator color={col('#60a5fa')} style={{ paddingVertical: 48 }} /> : <>
            <V cls="mb-6 border-t border-white/10 pt-5">
              <T cls="text-sm font-bold text-blue-400">{step === 'nalog' ? t.step1 : t.step2}</T>
              <T cls="mt-1 text-sm leading-relaxed text-slate-400">{step === 'nalog' ? t.step1Text : t.step2Text}</T>
            </V>
            {step === 'nalog' ? (
              <V cls="gap-5">
                {errorMsg ? <T cls="text-sm text-red-400">{errorMsg}</T> : null}
                <V>
                  <P onPress={() => continueWith(googleSignIn)} disabled={loading} cls={`flex h-14 w-full flex-row items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white ${loading ? 'opacity-60' : ''}`}>
                    <GoogleMark /><T cls="text-[16px] font-bold text-[#0b1020]">{t.google}</T>
                  </P>
                  <Hint>{t.googleHint}</Hint>
                </V>
                {Platform.OS === 'ios' ? <V>
                  <AppleButton onPress={() => continueWith(appleSignIn)} light={resolved === 'light'} />
                  <Hint>{t.appleHint}</Hint>
                </V> : null}
                <V>
                  <P onPress={() => { setErrorMsg(''); setStep('firma'); }} disabled={loading} cls="h-14 w-full items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06]">
                    <T cls="text-[16px] font-bold text-white">{t.byEmail}</T>
                  </P>
                  <Hint>{t.byEmailHint}</Hint>
                </V>
              </V>
            ) : <V cls="space-y-4">
              {signedInEmail ? (
                <V cls="flex flex-row items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                  <Icon name="check" size={18} color={col('#34d399')} />
                  <V cls="flex-1"><T cls="text-xs text-slate-400">{t.signedAs}</T><T cls="text-sm font-semibold text-white">{signedInEmail}</T></V>
                </V>
              ) : null}
              <V><Label>{t.owner}</Label><Input value={ownerName} onChangeText={setOwnerName} autoComplete="name" cls={field} /></V>
              <V><Label>{t.business}</Label><Input value={businessName} onChangeText={setBusinessName} placeholder={t.businessPh} cls={field} /><Hint left>{t.businessHint}</Hint></V>
              <V cls="flex flex-row gap-4">
                <V cls="flex-1"><Label>{t.city}</Label><Input value={city} onChangeText={setCity} placeholder="Mostar" cls={field} /></V>
                <V cls="flex-1"><Label>{t.phone}</Label><Input value={phone} onChangeText={setPhone} placeholder="061 123 456" keyboardType="phone-pad" cls={field} /></V>
              </V>
              <V>
                <Label>{t.category}</Label>
                <V cls="flex flex-row flex-wrap gap-2">
                  {CATALOG_CATEGORIES.map((c) => (
                    <P key={c.slug} onPress={() => setCategory(c.slug)} cls={`rounded-xl border px-3 py-2.5 ${category === c.slug ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-[#0b0f19]'}`}>
                      <T cls={`text-sm font-semibold ${category === c.slug ? 'text-white' : 'text-slate-300'}`}>{categoryText(c, lang).short}</T>
                    </P>
                  ))}
                </V>
                <Hint left>{t.categoryHint}</Hint>
              </V>
              {signedInEmail ? null : <>
                <V><Label>{t.email}</Label><Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" cls={field} /></V>
                <V>
                  <Label>{t.password}</Label>
                  <V cls="relative">
                    <Input value={password} onChangeText={setPassword} secureTextEntry={!show} placeholder={t.passwordPh} autoComplete="password" cls={`${field} pr-12`} />
                    <Pressable onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 12, top: 15 }} hitSlop={10}><Icon name="eye" size={20} color="#94a3b8" /></Pressable>
                  </V>
                  <Hint left>{t.emailHint}</Hint>
                </V>
              </>}
              {errorMsg ? <T cls="text-sm text-red-400">{errorMsg}</T> : null}
              <P onPress={handleSignup} disabled={loading} cls={`mt-2 w-full items-center rounded-xl bg-blue-600 py-4 ${loading ? 'opacity-50' : ''}`}>
                <T cls="text-sm font-bold text-white">{loading ? t.creating : t.create}</T>
              </P>
              {signedInEmail ? null : <P onPress={() => { setErrorMsg(''); setStep('nalog'); }} disabled={loading} cls="items-center py-2"><T cls="text-sm font-semibold text-blue-400">{t.other}</T></P>}
            </V>}
            </>}
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
