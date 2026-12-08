import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';

// Prijava s Appleom (Apple je traži u App Storeu čim aplikacija nudi Google prijavu).
// Apple vrati potpisani token, a Supabase od njega napravi isti nalog kao i svaki drugi (user_id ostaje jedini identifikator).
// Vraća sesiju, null ako je korisnik odustao, a baca grešku ako prijava ne uspije.
export async function appleSignIn() {
  const raw = Crypto.randomUUID() + Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
  if (!cred.identityToken) throw new Error('apple');
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error) throw error;
  // Apple ime pošalje samo pri prvoj prijavi: spremi ga da se vidi u profilu.
  const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ').trim();
  if (name && !data.user?.user_metadata?.full_name) await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => {});
  return data.session;
}

/** Appleovo dugme (samo na iPhoneu, gdje je dostupno). */
export function AppleButton({ onPress, height = 56, radius = 16, light = false }: { onPress: () => void; height?: number; radius?: number; light?: boolean }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setOk).catch(() => setOk(false));
  }, []);
  if (!ok) return null;
  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={light ? AppleAuthentication.AppleAuthenticationButtonStyle.BLACK : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
      cornerRadius={radius}
      style={{ width: '100%', height }}
      onPress={onPress}
    />
  );
}
