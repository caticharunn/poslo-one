import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SITE } from './theme';
import { supabase } from './supabase';
import { clearLocalCache } from './cache';

// Prave obavijesti na telefonu (iOS i Android) preko Expo push servisa.
// Token se veže za prijavljenog korisnika na serveru (/api/push/native), isto kao stara Android aplikacija.
// U Expo Go na Androidu obavijesti ne rade (Expo ih je izbacio); tu se sve tiho preskače.

export const NOTIFY_LATER_KEY = 'poslo_notify_later';
const TOKEN_KEY = 'poslo_push_token';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export type PushStatus = 'granted' | 'denied' | 'default';

export async function pushStatus(): Promise<PushStatus> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
    return p.canAskAgain ? 'default' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Da li pokazati ekran "Uključi obavijesti" (isto pravilo kao wantsNotify na webu). */
export async function wantsNotify() {
  if (Platform.OS === 'web') return false;
  const later = await AsyncStorage.getItem(NOTIFY_LATER_KEY).catch(() => null);
  return later !== '1' && (await pushStatus()) === 'default';
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('poslo', {
    name: 'POSLO ONE',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#2563eb',
  }).catch(() => {});
}

async function deviceToken(): Promise<string | null> {
  try {
    await ensureChannel();
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId || Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return data || null;
  } catch {
    return null;
  }
}

/** Ako je dozvoljeno i korisnik je prijavljen, javi serveru token ovog telefona. */
export async function registerPush() {
  if (Platform.OS === 'web' || (await pushStatus()) !== 'granted') return false;
  const { data } = await supabase.auth.getSession();
  const access = data.session?.access_token;
  if (!access) return false;
  const token = await deviceToken();
  if (!token) return false;
  try {
    const res = await fetch(`${SITE}/api/push/native`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${access}` },
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
    if (res.ok) await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
    return res.ok;
  } catch {
    return false;
  }
}

/** Dugme "Dozvoli obavijesti": pita telefon, pa veže token. */
export async function requestPush() {
  try {
    await ensureChannel();
    const p = await Notifications.requestPermissionsAsync();
    if (!p.granted) return false;
  } catch {
    return false;
  }
  return registerPush();
}

/** Prije odjave: ovaj telefon više ne prima obavijesti za taj nalog. */
export async function unregisterPush() {
  const token = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  if (!token) return;
  const { data } = await supabase.auth.getSession();
  const access = data.session?.access_token;
  try {
    if (access) {
      await fetch(`${SITE}/api/push/native`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${access}` },
        body: JSON.stringify({ token }),
      });
    }
  } catch {}
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

/** Odjava koja prvo odveže obavijesti. */
export async function signOutEverywhere() {
  await unregisterPush();
  await clearLocalCache();
  await supabase.auth.signOut();
}

/** Link iz obavijesti (web putanja) u ekran aplikacije. */
export function routeFor(url: unknown): string {
  if (typeof url !== 'string' || !url) return '/';
  let path = url;
  // Bez URLSearchParams (nije pouzdan u React Nativeu): dovoljna je provjera teksta.
  const review = /[?&]recenzija=/.test(url);
  try {
    const u = new URL(url, 'https://poslo.one');
    if (u.hostname !== 'poslo.one' && u.hostname !== 'www.poslo.one') return '/';
    path = u.pathname;
  } catch {
    return '/';
  }
  // Molba za recenziju: /katalog/<firma>?recenzija=1 otvara firmu na dijelu s recenzijama.
  const firm = review ? path.match(/^\/katalog\/([a-z0-9-]+)\/?$/) : null;
  if (firm) return `/firma/${firm[1]}?recenzija=1`;
  // Lista čekanja i last minute: /katalog/<firma> otvara stranicu firme u aplikaciji.
  const page = path.match(/^\/katalog\/([a-z0-9-]+)\/?$/);
  if (page) return `/firma/${page[1]}`;
  if (path === '/termini' || path.startsWith('/termini/')) return '/termini';
  if (path === '/obavijesti' || path === '/obavijesti/') return '/obavijesti';
  if (path === '/uposlenik' || path === '/uposlenik/') return '/uposlenik';
  if (path === '/dashboard' || path === '/dashboard/') return '/panel';
  const m = path.match(/^\/dashboard\/([a-z-]+)/);
  const PANEL = ['reservations', 'customers', 'inquiries', 'services', 'settings', 'paket', 'recenzije', 'izgled', 'kalendar', 'preporuke', 'qr-poster', 'obavijesti'];
  if (m && PANEL.includes(m[1])) {
    // Obavijest o rezervaciji: otvori tačno tu rezervaciju (id) na njenom danu (dan).
    if (m[1] === 'reservations') {
      const id = /[?&]id=([A-Za-z0-9-]{1,64})(?:&|$)/.exec(url)?.[1];
      const day = /[?&]dan=(\d{4}-\d{2}-\d{2})(?:&|$)/.exec(url)?.[1];
      if (id) return `/panel/reservations?id=${id}${day ? `&dan=${day}` : ''}`;
    }
    return `/panel/${m[1]}`;
  }
  return '/';
}

function open(response: Notifications.NotificationResponse | null | undefined) {
  if (!response) return;
  const url = response.notification.request.content.data?.url;
  Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
  setTimeout(() => router.push(routeFor(url) as any), 0);
}

/** Tap na obavijest otvara pravi ekran; poziva se jednom u glavnom layoutu. */
export function listenForTaps() {
  Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
