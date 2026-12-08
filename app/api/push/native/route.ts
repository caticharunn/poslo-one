import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit, clientIp } from '../../../../utils/rateLimit';
import { isExpoToken } from '../../../../utils/fcm';

// Prijavljeni korisnik veže token svog telefona za obavijesti:
// stara Android aplikacija šalje FCM token, nova (Expo, iOS i Android) šalje "ExponentPushToken[...]".
async function signedIn(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { res: NextResponse.json({ error: 'Nije konfigurisano.' }, { status: 503 }), admin: null, userId: '' } as const;
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!bearer) return { res: NextResponse.json({ error: 'Prijavite se.' }, { status: 401 }), admin: null, userId: '' } as const;
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: who } = await admin.auth.getUser(bearer);
  if (!who?.user) return { res: NextResponse.json({ error: 'Sesija nije važeća.' }, { status: 401 }), admin: null, userId: '' } as const;
  return { res: null, admin, userId: who.user.id } as const;
}

const validToken = (t: string) => isExpoToken(t) || /^[\w:\-.]{20,4096}$/.test(t);

export async function POST(request: NextRequest) {
  const rl = checkRateLimit('push-native:' + clientIp(request), 20, 600000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše pokušaja.' }, { status: 429 });
  const auth = await signedIn(request);
  if (auth.res) return auth.res;
  const { admin, userId } = auth;
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!validToken(token)) return NextResponse.json({ error: 'Neispravan token.' }, { status: 400 });
  const platform = isExpoToken(token) ? (body?.platform === 'ios' ? 'ios' : 'android') : 'android';
  const { error } = await admin.from('native_push_tokens').upsert(
    { token, user_id: userId, platform, updated_at: new Date().toISOString() },
    { onConflict: 'token' }
  );
  if (error) return NextResponse.json({ error: 'Nije spremljeno.' }, { status: 500 });
  return NextResponse.json({ success: true });
}

// Odjava u aplikaciji: taj telefon više ne prima obavijesti za ovaj nalog.
export async function DELETE(request: NextRequest) {
  const rl = checkRateLimit('push-native:' + clientIp(request), 20, 600000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše pokušaja.' }, { status: 429 });
  const auth = await signedIn(request);
  if (auth.res) return auth.res;
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!validToken(token)) return NextResponse.json({ error: 'Neispravan token.' }, { status: 400 });
  await auth.admin.from('native_push_tokens').delete().eq('token', token).eq('user_id', auth.userId);
  return NextResponse.json({ success: true });
}
