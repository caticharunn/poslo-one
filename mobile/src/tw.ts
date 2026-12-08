// Tailwind klase (iste kao na poslo.one) pretvorene u React Native stilove.
// Cilj: da se className s web stranice prepiše 1:1 i da aplikacija izgleda isto.
// Podržan je dio Tailwinda koji koristi POSLO ONE; nepoznate klase se preskaču.

type Style = Record<string, any>;

// Tailwind paleta (hex, kao u Tailwind v3; v4 je ista paleta u drugom zapisu).
const PALETTE: Record<string, Record<string, string>> = {
  slate: { 50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617' },
  gray: { 50: '#f9fafb', 100: '#f3f4f6', 200: '#e5e7eb', 300: '#d1d5db', 400: '#9ca3af', 500: '#6b7280', 600: '#4b5563', 700: '#374151', 800: '#1f2937', 900: '#111827', 950: '#030712' },
  blue: { 50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af', 900: '#1e3a8a', 950: '#172554' },
  indigo: { 300: '#a5b4fc', 400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca' },
  violet: { 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed' },
  emerald: { 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399', 500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b', 950: '#022c22' },
  green: { 300: '#86efac', 400: '#4ade80', 500: '#22c55e', 600: '#16a34a' },
  amber: { 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706' },
  yellow: { 300: '#fde047', 400: '#facc15' },
  orange: { 300: '#fdba74', 400: '#fb923c', 500: '#f97316' },
  red: { 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171', 500: '#ef4444', 600: '#dc2626' },
  rose: { 300: '#fda4af', 400: '#fb7185', 500: '#f43f5e' },
  sky: { 300: '#7dd3fc', 400: '#38bdf8', 500: '#0ea5e9' },
  cyan: { 300: '#67e8f9', 400: '#22d3ee', 500: '#06b6d4' },
  pink: { 300: '#f9a8d4', 400: '#f472b6', 500: '#ec4899' },
  teal: { 300: '#5eead4', 400: '#2dd4bf' },
};

export function hexA(hex: string, a = 1): string {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return a >= 1 ? `#${h.toLowerCase()}` : `rgba(${r},${g},${b},${+a.toFixed(3)})`;
}

// "blue-500/15", "white/[0.05]", "[#030712]", "[#030712]/90" -> boja
// Boje panela koje korisnik izabere (Izgled panela) zamijene npr. blue-500 i gray-900.
export type TwTheme = { id: string; colors: Record<string, string>; light?: boolean };
let OVERRIDE: Record<string, string> | null = null;

export function color(token: string): string | null {
  let alpha = 1;
  let base = token;
  const slash = token.lastIndexOf('/');
  if (slash > 0) {
    const op = token.slice(slash + 1);
    const m = op.match(/^\[(\d*\.?\d+)\]$/);
    if (m) alpha = Number(m[1]);
    else if (/^\d+$/.test(op)) alpha = Number(op) / 100;
    else return null;
    base = token.slice(0, slash);
  }
  let hex: string | null = null;
  if (OVERRIDE?.[base]) hex = OVERRIDE[base];
  else if (base === 'white') hex = '#ffffff';
  else if (base === 'black') hex = '#000000';
  else if (base === 'transparent') return 'transparent';
  else if (/^\[#[0-9a-fA-F]{3,8}\]$/.test(base)) hex = base.slice(1, -1);
  else {
    const m = base.match(/^([a-z]+)-(\d{2,3})$/);
    if (m && PALETTE[m[1]]?.[m[2]]) hex = PALETTE[m[1]][m[2]];
  }
  if (!hex) return null;
  if (hex.length === 9) return hexA(hex.slice(0, 7), (parseInt(hex.slice(7), 16) / 255) * alpha);
  return hexA(hex, alpha);
}

// Razmak: 1 = 4px, 0.5 = 2px, px = 1px, [18px] = 18.
function space(v: string): number | null {
  if (v === 'px') return 1;
  if (v === '0') return 0;
  const arb = v.match(/^\[(-?\d*\.?\d+)(px|rem)?\]$/);
  if (arb) return Number(arb[1]) * (arb[2] === 'rem' ? 16 : 1);
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v) * 4;
  return null;
}

const SIZE: Record<string, [number, number]> = {
  xs: [12, 16], sm: [14, 20], base: [16, 24], lg: [18, 28], xl: [20, 28], '2xl': [24, 32], '3xl': [30, 36], '4xl': [36, 40], '5xl': [48, 48],
};
const RADIUS: Record<string, number> = { none: 0, sm: 2, '': 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, full: 9999 };
const WEIGHT: Record<string, string> = { normal: '400', medium: '500', semibold: '600', bold: '700', extrabold: '800', black: '900' };
const TRACK: Record<string, number> = { tighter: -0.05, tight: -0.025, normal: 0, wide: 0.025, wider: 0.05, widest: 0.1 };
const LEAD: Record<string, number> = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 };

const SIDES: Record<string, string[]> = {
  p: ['padding'], px: ['paddingHorizontal'], py: ['paddingVertical'], pt: ['paddingTop'], pb: ['paddingBottom'], pl: ['paddingLeft'], pr: ['paddingRight'],
  m: ['margin'], mx: ['marginHorizontal'], my: ['marginVertical'], mt: ['marginTop'], mb: ['marginBottom'], ml: ['marginLeft'], mr: ['marginRight'],
  gap: ['gap'], 'gap-x': ['columnGap'], 'gap-y': ['rowGap'],
  w: ['width'], h: ['height'], 'min-w': ['minWidth'], 'min-h': ['minHeight'], 'max-w': ['maxWidth'], 'max-h': ['maxHeight'], size: ['width', 'height'],
  top: ['top'], bottom: ['bottom'], left: ['left'], right: ['right'], inset: ['top', 'bottom', 'left', 'right'], 'inset-x': ['left', 'right'], 'inset-y': ['top', 'bottom'],
};

function one(cls: string, s: Style) {
  // Prefiksi za veće ekrane i stanja (sm:, hover:, focus:) se u aplikaciji ne koriste.
  if (cls.includes(':')) return;
  const neg = cls.startsWith('-');
  const c = neg ? cls.slice(1) : cls;

  switch (c) {
    case 'flex': s.display = 'flex'; if (!s.flexDirection) s.flexDirection = 'row'; return;
    case 'inline-flex': s.flexDirection = s.flexDirection || 'row'; s.alignSelf = s.alignSelf || 'flex-start'; return;
    case 'flex-col': s.flexDirection = 'column'; return;
    case 'flex-row': s.flexDirection = 'row'; return;
    case 'flex-wrap': s.flexWrap = 'wrap'; return;
    case 'flex-1': s.flex = 1; return;
    case 'grow': s.flexGrow = 1; return;
    case 'shrink-0': s.flexShrink = 0; return;
    case 'items-center': s.alignItems = 'center'; return;
    case 'items-start': s.alignItems = 'flex-start'; return;
    case 'items-end': s.alignItems = 'flex-end'; return;
    case 'items-baseline': s.alignItems = 'baseline'; return;
    case 'justify-center': s.justifyContent = 'center'; return;
    case 'justify-between': s.justifyContent = 'space-between'; return;
    case 'justify-end': s.justifyContent = 'flex-end'; return;
    case 'justify-start': s.justifyContent = 'flex-start'; return;
    case 'self-start': s.alignSelf = 'flex-start'; return;
    case 'self-center': s.alignSelf = 'center'; return;
    case 'self-end': s.alignSelf = 'flex-end'; return;
    case 'self-stretch': s.alignSelf = 'stretch'; return;
    case 'absolute': s.position = 'absolute'; return;
    case 'relative': s.position = 'relative'; return;
    case 'hidden': s.display = 'none'; return;
    case 'block': case 'inline-block': case 'inline': case 'grid': return;
    case 'overflow-hidden': s.overflow = 'hidden'; return;
    case 'w-full': s.width = '100%'; return;
    case 'h-full': s.height = '100%'; return;
    case 'min-w-0': s.minWidth = 0; return;
    case 'text-center': s.textAlign = 'center'; return;
    case 'text-left': s.textAlign = 'left'; return;
    case 'text-right': s.textAlign = 'right'; return;
    case 'uppercase': s.textTransform = 'uppercase'; return;
    case 'normal-case': s.textTransform = 'none'; return;
    case 'italic': s.fontStyle = 'italic'; return;
    case 'underline': s.textDecorationLine = 'underline'; return;
    case 'line-through': s.textDecorationLine = 'line-through'; return;
    case 'border': s.borderWidth = 1; return;
    case 'border-2': s.borderWidth = 2; return;
    case 'border-t': s.borderTopWidth = 1; return;
    case 'border-b': s.borderBottomWidth = 1; return;
    case 'border-l': s.borderLeftWidth = 1; return;
    case 'border-r': s.borderRightWidth = 1; return;
    case 'border-l-2': s.borderLeftWidth = 2; return;
    case 'border-x': s.borderLeftWidth = 1; s.borderRightWidth = 1; return;
    case 'border-dashed': s.borderStyle = 'dashed'; return;
    case 'object-cover': s.resizeMode = 'cover'; return;
    case 'object-contain': s.resizeMode = 'contain'; return;
  }

  let m: RegExpMatchArray | null;
  // Širina/visina u postocima: w-1/2, w-[86%].
  if ((m = c.match(/^(w|h)-(\d+)\/(\d+)$/))) { s[m[1] === 'w' ? 'width' : 'height'] = `${(Number(m[2]) / Number(m[3])) * 100}%`; return; }
  if ((m = c.match(/^(w|h)-\[(\d+(?:\.\d+)?)%\]$/))) { s[m[1] === 'w' ? 'width' : 'height'] = `${m[2]}%`; return; }
  if ((m = c.match(/^opacity-(\d+)$/))) { s.opacity = Number(m[1]) / 100; return; }
  if ((m = c.match(/^z-(\d+)$/))) { s.zIndex = Number(m[1]); return; }
  if ((m = c.match(/^rounded(?:-(t|b|l|r|tl|tr|bl|br))?(?:-(.+))?$/))) {
    const v = m[2] ?? '';
    const arb = v.match(/^\[(\d+)px\]$/);
    const r = arb ? Number(arb[1]) : RADIUS[v];
    if (r === undefined) return;
    const side = m[1];
    if (!side) s.borderRadius = r;
    else if (side === 't') { s.borderTopLeftRadius = r; s.borderTopRightRadius = r; }
    else if (side === 'b') { s.borderBottomLeftRadius = r; s.borderBottomRightRadius = r; }
    else if (side === 'l') { s.borderTopLeftRadius = r; s.borderBottomLeftRadius = r; }
    else if (side === 'r') { s.borderTopRightRadius = r; s.borderBottomRightRadius = r; }
    return;
  }
  if ((m = c.match(/^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl)$/))) { s.fontSize = SIZE[m[1]][0]; s.lineHeight = SIZE[m[1]][1]; return; }
  if ((m = c.match(/^text-\[(\d+(?:\.\d+)?)px\]$/))) { s.fontSize = Number(m[1]); s.lineHeight = Math.round(Number(m[1]) * 1.4); return; }
  if ((m = c.match(/^font-(normal|medium|semibold|bold|extrabold|black)$/))) { s.fontWeight = WEIGHT[m[1]]; return; }
  if ((m = c.match(/^tracking-(tighter|tight|normal|wide|wider|widest)$/))) { s._tracking = TRACK[m[1]]; return; }
  if ((m = c.match(/^leading-(none|tight|snug|normal|relaxed|loose)$/))) { s._leading = LEAD[m[1]]; return; }
  if ((m = c.match(/^text-(.+)$/))) { const col = color(m[1]); if (col) s.color = col; return; }
  if ((m = c.match(/^bg-(.+)$/))) { const col = color(m[1]); if (col) s.backgroundColor = col; return; }
  if ((m = c.match(/^border-(t|b|l|r)-(.+)$/))) {
    const col = color(m[2]);
    const side = { t: 'Top', b: 'Bottom', l: 'Left', r: 'Right' }[m[1] as 't'];
    if (col) s[`border${side}Color`] = col;
    return;
  }
  if ((m = c.match(/^border-(.+)$/))) { const col = color(m[1]); if (col) s.borderColor = col; return; }
  if ((m = c.match(/^space-y-(.+)$/))) { const v = space(m[1]); if (v !== null) s.gap = v; return; }
  if ((m = c.match(/^(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap-x|gap-y|gap|min-w|min-h|max-w|max-h|w|h|size|inset-x|inset-y|inset|top|bottom|left|right)-(.+)$/))) {
    let v = space(m[2]);
    if (v === null && m[2] === 'auto' && m[1].startsWith('m')) { for (const k of SIDES[m[1]]) s[k] = 'auto'; return; }
    if (v === null) return;
    if (neg) v = -v;
    for (const k of SIDES[m[1]]) s[k] = v;
    return;
  }
}

const cache = new Map<string, Style>();

// Glavna funkcija: tw('flex items-center gap-2 rounded-2xl bg-white/[0.05] p-4')
export function tw(classes: string, theme?: TwTheme | null): Style {
  const key = theme ? `${theme.id}|${classes}` : classes;
  const hit = cache.get(key);
  if (hit) return hit;
  const s: Style = {};
  OVERRIDE = theme ? theme.colors : null;
  try {
    for (const c of classes.split(/\s+/).filter(Boolean)) one(c, s);
  } finally {
    OVERRIDE = null;
  }
  if (s._tracking !== undefined) {
    s.letterSpacing = s._tracking * (s.fontSize || 14);
    delete s._tracking;
  }
  if (s._leading !== undefined) {
    s.lineHeight = Math.round(s._leading * (s.fontSize || 14));
    delete s._leading;
  }
  cache.set(key, s);
  return s;
}

// Boja zadana direktno (ikone, prelazi, style={{...}}): zamijeni je istom bojom teme kao className.
const reverse = new Map<string, Map<string, string>>();
const norm = (h: string) => {
  let x = h.toLowerCase().replace('#', '');
  if (x.length === 3) x = x.split('').map((c) => c + c).join('');
  return `#${x}`;
};
function reverseOf(theme: TwTheme) {
  let r = reverse.get(theme.id);
  if (r) return r;
  r = new Map();
  for (const [key, to] of Object.entries(theme.colors)) {
    let from: string | undefined;
    if (key === 'white') from = '#ffffff';
    else if (key === 'black') from = '#000000';
    else if (key.startsWith('[#')) from = key.slice(1, -1);
    else { const m = key.match(/^([a-z]+)-(\d{2,3})$/); if (m) from = PALETTE[m[1]]?.[m[2]]; }
    if (from) r.set(norm(from), to);
  }
  reverse.set(theme.id, r);
  return r;
}
export function mapColor<C>(c: C, theme?: TwTheme | null): C {
  if (!theme || typeof c !== 'string') return c;
  const r = reverseOf(theme);
  if (c.startsWith('#') && (c.length === 4 || c.length === 7)) return (r.get(norm(c)) ?? c) as C;
  const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
  if (m) {
    const hex = '#' + [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('');
    const to = r.get(hex);
    if (to) return hexA(to, m[4] === undefined ? 1 : Number(m[4])) as C;
  }
  return c;
}
const COLOR_KEYS = ['color', 'backgroundColor', 'borderColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor', 'shadowColor', 'tintColor'];
export function mapStyle<S>(style: S, theme?: TwTheme | null): S {
  if (!theme || !style) return style;
  if (Array.isArray(style)) return style.map((x) => mapStyle(x, theme)) as S;
  if (typeof style !== 'object') return style;
  let out: any = null;
  for (const k of COLOR_KEYS) {
    const v = (style as any)[k];
    if (typeof v === 'string') { const m = mapColor(v, theme); if (m !== v) { out = out || { ...(style as any) }; out[k] = m; } }
  }
  return (out || style) as S;
}
