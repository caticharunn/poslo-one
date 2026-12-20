import AsyncStorage from '@react-native-async-storage/async-storage';

// Podaci panela spremljeni na telefonu: ekran odmah pokaže zadnje podatke, a svježe se učitaju u pozadini.
// Ključ sadrži user_id, pa drugi nalog na istom telefonu nikad ne vidi tuđe podatke. Sve se briše pri odjavi.
const PREFIX = 'poslo-dash-cache:';
const API = `${PREFIX}api:`;
const mem = new Map<string, unknown>();
let uid = '';
let loadedFor = '';

const keyOf = (user: string, path: string) => `${API}${user}:${path}`;

/** Prijavljeni korisnik (postavlja panel). Promjena naloga briše memoriju. */
export function setCacheUser(user: string) {
  if (user === uid) return;
  mem.clear();
  uid = user;
  loadedFor = '';
}

/** Zadnji spremljeni odgovor za GET putanju (odmah, bez čekanja). */
export function cachedJson<T = any>(path: string): T | undefined {
  if (!uid) return undefined;
  return mem.get(keyOf(uid, path)) as T | undefined;
}

export function rememberJson(path: string, value: unknown) {
  if (!uid) return;
  const k = keyOf(uid, path);
  mem.set(k, value);
  AsyncStorage.setItem(k, JSON.stringify(value)).catch(() => {});
}

/** Poslije izmjene (POST/PATCH/DELETE) stari spremljeni odgovor te putanje se ne pokazuje. */
export function forgetJson(path: string) {
  if (!uid) return;
  const k = keyOf(uid, path);
  mem.delete(k);
  AsyncStorage.removeItem(k).catch(() => {});
}

/** Učita sve spremljene odgovore ovog korisnika u memoriju (jednom po pokretanju). */
export async function warmCache(user: string) {
  setCacheUser(user);
  if (loadedFor === user) return;
  loadedFor = user;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`${API}${user}:`));
    if (!keys.length) return;
    const rows = await AsyncStorage.multiGet(keys);
    for (const [k, v] of rows) {
      if (!v || mem.has(k) || uid !== user) continue;
      try { mem.set(k, JSON.parse(v)); } catch {}
    }
  } catch {}
}

export async function clearLocalCache() {
  mem.clear();
  uid = '';
  loadedFor = '';
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((k) => k.startsWith(PREFIX) || k.startsWith('dash:'));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {}
}
