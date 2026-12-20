import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { dashFetch } from './business';

// Postavke panela sinhronizovane s nalogom firme (isto kao app/dashboard/_lib/prefs.ts):
// boja, link za rezervacije, mjesečni cilj, prikaz termina, zvonce.
const SYNC_PREFIXES = ['poslo-theme', 'poslo-booking-link:', 'poslo-monthly-goal:', 'poslo-last-seen:', 'poslo-reservations-view'];
export const isSyncedKey = (key: string) => SYNC_PREFIXES.some((p) => key === p || key.startsWith(p));
const isSeenKey = (key: string) => key.startsWith('poslo-last-seen:');
const STORE = 'poslo-prefs';

let cache: Record<string, string> = {};
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let pending: Record<string, string> = {};
let timer: ReturnType<typeof setTimeout> | null = null;

function load() {
  if (!loaded) loaded = AsyncStorage.getItem(STORE).then((s) => { try { cache = { ...JSON.parse(s || '{}'), ...cache }; } catch { /* prazno */ } emit(); }).catch(() => {});
  return loaded;
}
/** Postavke s telefona u memoriju (panel čeka ovo prije prvog prikaza, da ništa ne iskoči). */
export const loadPrefs = () => load();
const persist = () => AsyncStorage.setItem(STORE, JSON.stringify(cache)).catch(() => {});

async function flush() {
  timer = null;
  const batch = pending;
  pending = {};
  if (!Object.keys(batch).length) return;
  try {
    await dashFetch('/api/dashboard/prefs', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefs: batch }) });
  } catch {
    pending = { ...batch, ...pending };
  }
}
function queue(key: string, value: string) {
  if (!isSyncedKey(key)) return;
  pending[key] = value;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 800);
}

export function getPref(key: string) { return cache[key] ?? ''; }
export function setPref(key: string, value: string) {
  cache = { ...cache, [key]: value };
  void persist();
  emit();
  queue(key, value);
}

export function usePref(key: string): [string, (v: string) => void] {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    void load();
    return () => { listeners.delete(l); };
  }, []);
  return [getPref(key), (v: string) => setPref(key, v)];
}

// Povuci postavke s naloga (pri otvaranju panela).
export async function pullPrefs() {
  await load();
  try {
    const response = await dashFetch('/api/dashboard/prefs');
    if (!response.ok) return;
    const result = await response.json().catch(() => ({}));
    if (result.unavailable) return;
    const server: Record<string, string> = result.prefs && typeof result.prefs === 'object' ? result.prefs : {};
    const local = { ...cache };
    let changed = false;
    for (const [key, value] of Object.entries(server)) {
      if (!isSyncedKey(key) || typeof value !== 'string') continue;
      if (isSeenKey(key) && Number(local[key] || 0) > Number(value || 0)) continue;
      if (local[key] !== value) { cache[key] = value; changed = true; }
    }
    for (const [key, value] of Object.entries(local)) {
      if (!(key in server) || (isSeenKey(key) && Number(value || 0) > Number(server[key] || 0))) queue(key, value);
    }
    if (changed) { cache = { ...cache }; void persist(); emit(); }
  } catch { /* bez mreže */ }
}
