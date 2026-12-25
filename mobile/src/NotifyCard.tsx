import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import Icon from './Icon';
import { P, T, V, useC } from './ui';
import { useT } from './lang';
import { pushStatus, registerPush, requestPush, type PushStatus } from './push';

// Kartica "Obavijesti su isključene": stoji dok ih korisnik ne uključi (i kad je na početku izabrao "Ne sada").
// Ako telefon još smije pitati, dugme otvara pitanje za dozvolu; ako je dozvola već odbijena, otvara postavke aplikacije.
const TEXT = {
  bs: {
    title: 'Obavijesti su isključene', on: 'Uključi obavijesti',
    termini: 'Ne stiže vam na telefon kad klijent zakaže ili otkaže.',
    poslovi: 'Ne stiže vam na telefon kad klijent pošalje upit.',
    smjestaj: 'Ne stiže vam na telefon kad gost rezerviše ili otkaže.',
    uposlenik: 'Ne stiže vam na telefon kad vam klijent zakaže ili otkaže.',
    klijent: 'Ne stižu vam potvrda ni podsjetnik za termin.',
  },
  en: {
    title: 'Notifications are off', on: 'Turn on notifications',
    termini: 'Your phone does not tell you when a client books or cancels.',
    poslovi: 'Your phone does not tell you when a client sends an inquiry.',
    smjestaj: 'Your phone does not tell you when a guest books or cancels.',
    uposlenik: 'Your phone does not tell you when a client books with you or cancels.',
    klijent: 'You do not get booking confirmations or reminders.',
  },
};

export default function NotifyCard({ kind }: { kind: 'termini' | 'poslovi' | 'smjestaj' | 'uposlenik' | 'klijent' }) {
  const t = useT(TEXT);
  const col = useC();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<PushStatus | null>(null);
  const check = useCallback(async () => {
    if (Platform.OS === 'web') return;
    const now = await pushStatus();
    // Uključeno u postavkama telefona: odmah veži telefon za nalog.
    if (now === 'granted' && last.current && last.current !== 'granted') registerPush().catch(() => {});
    last.current = now;
    setStatus(now);
  }, []);
  useEffect(() => {
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, [check]);

  if (!status || status === 'granted') return null;
  const press = async () => {
    if (status === 'denied') { Linking.openSettings().catch(() => {}); return; }
    setBusy(true);
    try { await requestPush(); await check(); } finally { setBusy(false); }
  };
  return (
    <V cls="rounded-[14px] border border-amber-500/30 bg-amber-500/10 p-4">
      <V cls="flex flex-row items-center gap-3">
        <V cls="h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15"><Icon name="bellOff" size={22} color={col('#fcd34d')} /></V>
        <V cls="flex-1">
          <T cls="text-base font-bold text-white">{t.title}</T>
          <T cls="mt-0.5 text-[13px] leading-relaxed text-slate-300">{t[kind]}</T>
        </V>
      </V>
      <P disabled={busy} onPress={press} accessibilityRole="button" cls={`mt-3.5 items-center rounded-xl bg-blue-500 py-3 ${busy ? 'opacity-60' : ''}`}>
        <T cls="text-sm font-bold text-[#fffffe]">{t.on}</T>
      </P>
    </V>
  );
}
