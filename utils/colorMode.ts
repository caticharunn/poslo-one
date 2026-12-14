// Svijetla / tamna / sistemska tema za cijelu stranicu (klijenti i vlasnici).
// Odvojeno od "Prilagodi izgled" u panelu (boja akcenta), koje koristi ključ "poslo-theme".
// Početno stanje postavlja skripta u <head> (THEME_BOOT) prije prvog prikaza, da nema bljeska.

export type ColorMode = 'light' | 'dark' | 'system';
export type Resolved = 'light' | 'dark';

export const MODE_KEY = 'poslo_mode';
export const MODE_EVENT = 'poslo-mode-change';
export const THEME_BG: Record<Resolved, string> = { dark: '#030712', light: '#EEF3FF' };

export function getMode(): ColorMode {
  try {
    const v = window.localStorage.getItem(MODE_KEY);
    return v === 'light' || v === 'system' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveMode(mode: ColorMode): Resolved {
  if (mode !== 'system') return mode;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

export function currentResolved(): Resolved {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

type NativeBridge = { setTheme?: (t: string) => void };

function paint(resolved: Resolved) {
  const d = document.documentElement;
  d.dataset.theme = resolved;
  d.style.colorScheme = resolved;
  d.style.backgroundColor = THEME_BG[resolved];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_BG[resolved]);
  // Aplikacija za Android (2.0.8+) boji gornju i donju traku telefona; starije verzije nemaju ovu funkciju.
  try {
    const n = (window as unknown as { PosloNative?: NativeBridge }).PosloNative;
    if (n && typeof n.setTheme === 'function') n.setTheme(resolved);
  } catch {}
  window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: resolved }));
}

// iPhone Safari (iOS 26) boji svoje trake (gore i dole) samo kad se stranica učita, pa poslije promjene
// teme ostanu u staroj boji. Zato se na iPhoneu u pregledniku (ne u aplikaciji) stranica nakon animacije osvježi.
function refreshSafariBars() {
  try {
    const ua = navigator.userAgent;
    const iOS = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!iOS || /PosloOneApp/.test(ua) || document.documentElement.classList.contains('app-mode')) return;
    setTimeout(() => window.location.reload(), 700);
  } catch {}
}

// Promjena teme s animacijom: krug se širi od dugmeta (gdje preglednik podržava), inače blago pretapanje boja.
export function setMode(mode: ColorMode, origin?: { x: number; y: number }) {
  try { window.localStorage.setItem(MODE_KEY, mode); } catch {}
  const next = resolveMode(mode);
  if (next === currentResolved()) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const d = document.documentElement;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!reduce && origin && typeof doc.startViewTransition === 'function') {
    const r = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
    d.classList.add('theme-vt');
    const t = doc.startViewTransition(() => paint(next));
    t.ready
      .then(() => {
        d.animate(
          { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${r}px at ${origin.x}px ${origin.y}px)`] },
          { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => {});
    setTimeout(() => d.classList.remove('theme-vt'), 900);
    refreshSafariBars();
    return;
  }
  if (!reduce) {
    d.classList.add('theme-anim');
    setTimeout(() => d.classList.remove('theme-anim'), 650);
  }
  paint(next);
  refreshSafariBars();
}

// Kad je izabrano "Sistem", prati promjenu na telefonu/računaru dok je stranica otvorena.
export function watchSystem() {
  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (getMode() === 'system') paint(resolveMode('system')); };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  } catch {
    return () => {};
  }
}

// Ista logika kao paint(), kao tekst za <head>, da se tema postavi prije prvog prikaza.
export const THEME_BOOT = `try{(function(){var d=document.documentElement,q=/[?&]tema=(light|dark|system)/.exec(location.search);if(q)localStorage.setItem('${MODE_KEY}',q[1]);var m=localStorage.getItem('${MODE_KEY}');if(m!=='light'&&m!=='system')m='dark';var r=m==='system'?(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):m;d.dataset.theme=r;d.style.colorScheme=r;var bg=r==='light'?'${THEME_BG.light}':'${THEME_BG.dark}';d.style.backgroundColor=bg;var tc=function(){var t=document.querySelector('meta[name="theme-color"]');if(t)t.setAttribute('content',bg)};tc();document.addEventListener('DOMContentLoaded',tc);var n=window.PosloNative;if(n&&typeof n.setTheme==='function')n.setTheme(r)})()}catch(e){}`;
