import React, { useMemo } from 'react';
import { useContext } from 'react';
import { ThemeCtx } from '../ui';
import type { TwTheme } from '../tw';
import { usePref } from './prefs';
import { useMode } from '../mode';
import { LIGHT } from '../lightTheme';

// Izgled panela (boja i pozadina): isto kao themeVars u app/dashboard/_lib/theme.ts (tamna tema).
type Surface = 'midnight' | 'graphite';
type ThemeSettings = { accent: string; surface: Surface };
const DEFAULT: ThemeSettings = { accent: '#3b82f6', surface: 'midnight' };
export const ACCENTS = [
  { name: 'Safir', hex: '#3b82f6' }, { name: 'Tirkiz', hex: '#06b6d4' }, { name: 'Smaragd', hex: '#10b981' }, { name: 'Zlato', hex: '#d4a017' },
  { name: 'Koral', hex: '#f97316' }, { name: 'Ruža', hex: '#ec4899' }, { name: 'Ametist', hex: '#8b5cf6' },
];
const SURFACES: Record<Surface, Record<string, string>> = {
  midnight: { 'gray-950': '#04060c', 'gray-900': '#0a0e18', 'gray-800': '#182033', 'gray-700': '#263149' },
  graphite: { 'gray-950': '#09090b', 'gray-900': '#131316', 'gray-800': '#25252b', 'gray-700': '#35353d' },
};

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}
// Zaokruženo kao CSS hsl(): h u cijelim stepenima, s i l u cijelim procentima.
function hslHex(h: number, s: number, l: number) {
  const H = Math.round(h), S = Math.round(s) / 100, L = Math.round(l) / 100;
  const k = (n: number) => (n + H / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function themeColors(raw: string, light = false): TwTheme {
  let t = DEFAULT;
  try { if (raw) t = { ...DEFAULT, ...JSON.parse(raw) }; } catch { /* zadano */ }
  const accent = /^#[0-9a-f]{6}$/i.test(t.accent) ? t.accent.toLowerCase() : DEFAULT.accent;
  const surface: Surface = t.surface === 'graphite' ? 'graphite' : 'midnight';
  const [h, s, l] = hexToHsl(accent);
  if (light) {
    // Svijetla tema: površine iz globals.css, a svijetli tonovi boje postaju tamniji da se čitaju na bijelom.
    return { id: `L${accent}`, light: true, colors: {
      ...LIGHT,
      'blue-300': hslHex(h, s, clamp(l - 12, 22, 46)),
      'blue-400': hslHex(h, s, clamp(l - 8, 24, 50)),
      'blue-500': accent,
      'blue-600': hslHex(h, s, clamp(l - 7, 8, 100)),
      'blue-700': hslHex(h, s, clamp(l - 15, 6, 100)),
    } };
  }
  const colors: Record<string, string> = {
    'blue-300': hslHex(h, s, clamp(l + 20, 0, 85)),
    'blue-400': hslHex(h, s, clamp(l + 10, 0, 78)),
    'blue-500': accent,
    'blue-600': hslHex(h, s, clamp(l - 7, 8, 100)),
    'blue-700': hslHex(h, s, clamp(l - 15, 6, 100)),
    'blue-800': hslHex(h, s, clamp(l - 24, 5, 100)),
    'blue-900': hslHex(h, s * 0.8, clamp(l - 30, 4, 100)),
    'blue-950': hslHex(h, s * 0.6, 12),
    ...SURFACES[surface],
    // .dash-ink na webu: pomoćni tekst u tamnom panelu malo svjetliji.
    'slate-500': '#8E9AB0', 'gray-500': '#959CAA', 'slate-400': '#AEB9CB', 'gray-400': '#B3B9C5',
  };
  return { id: `${accent}-${surface}`, colors };
}

export function PanelTheme({ children }: { children: React.ReactNode }) {
  const [raw] = usePref('poslo-theme');
  const { resolved } = useMode();
  const theme = useMemo(() => themeColors(raw, resolved === 'light'), [raw, resolved]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

// Boje za ikone i prelaze (ono što nije className).
export function useAccent() {
  const t = useContext(ThemeCtx) || themeColors('');
  if (t.light) {
    const c = t.colors;
    return { b300: c['blue-300'], b400: c['blue-400'], b500: c['blue-500'], b600: c['blue-600'], b900: c['blue-900'] || '#1e3a8a', g900: c['gray-900'], g950: c['gray-950'] };
  }
  const c = t.colors;
  return { b300: c['blue-300'], b400: c['blue-400'], b500: c['blue-500'], b600: c['blue-600'], b900: c['blue-900'], g900: c['gray-900'], g950: c['gray-950'] };
}
