// Prave (nativne) obavijesti na telefon.
// - Stara Android aplikacija: Firebase Cloud Messaging (HTTP v1). Tajni ključ je u FIREBASE_SERVICE_ACCOUNT;
//   bez njega se na te tokene ništa ne šalje.
// - Nova aplikacija (iOS i Android, Expo): tokeni "ExponentPushToken[...]" idu preko Expo push servisa,
//   bez ikakvog ključa na našem serveru (Apple i Google ključevi stoje na expo.dev).
import { createSign } from 'crypto';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
type Store = { from(table: string): any };
export type NativePayload = { title: string; body: string; url?: string };

let cached: { token: string; exp: number } | null = null;

function account(): ServiceAccount | null {
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) return null;
    const a = JSON.parse(raw);
    return a?.project_id && a?.client_email && a?.private_key ? a : null;
  } catch {
    return null;
  }
}

export function isNativePushConfigured() {
  return account() !== null;
}

export const isExpoToken = (t: string) => /^Expo(nent)?PushToken\[[\w\-]+\]$/.test(t);

const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';

/** Expo push: do 100 poruka po zahtjevu; tokeni ugašenih aplikacija se brišu. */
async function sendExpo(admin: Store, tokens: string[], payload: NativePayload) {
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_SEND, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch.map((to) => ({
          to,
          title: payload.title,
          body: payload.body,
          data: { url: payload.url || 'https://poslo.one/' },
          sound: 'default',
          priority: 'high',
          channelId: 'poslo',
        }))),
      });
      const json = await res.json().catch(() => null);
      const tickets: { status?: string; details?: { error?: string } }[] = Array.isArray(json?.data) ? json.data : [];
      if (!res.ok || tickets.length !== batch.length) { failed += batch.length; continue; }
      const dead: string[] = [];
      tickets.forEach((t, k) => {
        if (t.status === 'ok') { sent++; return; }
        failed++;
        if (t.details?.error === 'DeviceNotRegistered') dead.push(batch[k]);
      });
      if (dead.length) await admin.from('native_push_tokens').delete().in('token', dead);
    } catch (error) {
      failed += batch.length;
      console.error('expo push: slanje nije uspjelo:', error);
    }
  }
  return { sent, failed };
}

const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url');

async function accessToken(a: ServiceAccount) {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64(JSON.stringify({
    iss: a.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(head + '.' + claims);
  const jwt = head + '.' + claims + '.' + b64(signer.sign(a.private_key));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error('FCM token: ' + res.status);
  cached = { token: json.access_token, exp: now + (json.expires_in || 3600) };
  return cached.token;
}

/** Šalje obavijest na sve uređaje navedenih korisnika. Greške ne ruše glavni tok. */
export async function sendNativeToUsers(admin: Store, userIds: string[], payload: NativePayload) {
  const a = account();
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (!ids.length) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  try {
    const { data } = await admin.from('native_push_tokens').select('token').in('user_id', ids);
    const all: string[] = Array.from(new Set((data || []).map((r: { token: string }) => r.token)));
    const expo = all.filter(isExpoToken);
    if (expo.length) {
      const r = await sendExpo(admin, expo, payload);
      sent += r.sent;
      failed += r.failed;
    }
    const tokens = all.filter((t) => !isExpoToken(t));
    if (!a || !tokens.length) return { sent, failed };
    const bearer = await accessToken(a);
    await Promise.all(tokens.map(async (token) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: payload.title, body: payload.body },
            data: { url: payload.url || 'https://poslo.one/' },
            android: { priority: 'HIGH', notification: { channel_id: 'poslo', color: '#2563eb', icon: 'ic_notification' } },
          },
        }),
      });
      if (res.ok) { sent++; return; }
      failed++;
      if (res.status === 404 || res.status === 400) {
        await admin.from('native_push_tokens').delete().eq('token', token);
      }
    }));
  } catch (error) {
    console.error('fcm: slanje nije uspjelo:', error);
  }
  return { sent, failed };
}

/** Vlasnici (profili) jedne firme. */
export async function sendNativeToBusiness(admin: Store, businessId: string, payload: NativePayload) {
  if (!businessId) return { sent: 0, failed: 0 };
  const { data } = await admin.from('profiles').select('id').eq('business_id', businessId);
  return sendNativeToUsers(admin, (data || []).map((r: { id: string }) => r.id), payload);
}
