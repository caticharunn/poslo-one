import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isExpoToken, sendNativeToUsers } from '../utils/fcm.ts';

// Lažna baza: vraća tokene i pamti šta je obrisano.
function store(tokens: string[]) {
  const deleted: string[][] = [];
  const q: any = {
    select: () => q,
    in: (col: string, v: string[]) => (col === 'token' ? (deleted.push(v), Promise.resolve({})) : q),
    eq: () => Promise.resolve({}),
    delete: () => q,
    then: (r: any) => r({ data: tokens.map((token) => ({ token })) }),
  };
  return { db: { from: () => q }, deleted };
}

test('prepoznaje Expo tokene', () => {
  assert.equal(isExpoToken('ExponentPushToken[abcDEF123-_]'), true);
  assert.equal(isExpoToken('ExpoPushToken[abc]'), true);
  assert.equal(isExpoToken('fcm:token-abc.def'), false);
  assert.equal(isExpoToken('ExponentPushToken[a b]'), false);
});

test('Expo tokeni idu na Expo servis i bez Firebase ključa; ugašeni se brišu', async () => {
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  const calls: any[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] }), { status: 200 });
  }) as any;
  try {
    const { db, deleted } = store(['ExponentPushToken[aaa]', 'ExponentPushToken[bbb]', 'old-fcm-token-1234567890']);
    const r = await sendNativeToUsers(db, ['u1'], { title: 'Novi termin', body: 'Sutra 10:00', url: '/dashboard/reservations' });
    assert.deepEqual(r, { sent: 1, failed: 1 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://exp.host/--/api/v2/push/send');
    assert.deepEqual(calls[0].body.map((m: any) => m.to), ['ExponentPushToken[aaa]', 'ExponentPushToken[bbb]']);
    assert.equal(calls[0].body[0].data.url, '/dashboard/reservations');
    assert.equal(calls[0].body[0].channelId, 'poslo');
    assert.deepEqual(deleted, [['ExponentPushToken[bbb]']]);
  } finally {
    globalThis.fetch = orig;
  }
});
