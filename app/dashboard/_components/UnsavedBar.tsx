'use client';

import { useEffect } from 'react';

// Traka "Imate nesačuvane promjene": prati dno ekrana dok vlasnik ne sačuva ili odbaci promjene.
// Dok ima nesačuvanih promjena, izlazak sa stranice (link u meniju, zatvaranje taba) traži potvrdu.
const LEAVE_MSG = 'Niste sačuvali promjene. Izaći bez spremanja?';

export default function UnsavedBar({ dirty, saving, onSave, onDiscard }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#') || href.startsWith('tel:') || href.startsWith('mailto:')) return;
      if (!window.confirm(LEAVE_MSG)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  return (
    <div
      aria-hidden={!dirty}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-all duration-200 ease-out ${dirty ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}
    >
      <div className={`flex w-full max-w-xl items-center gap-2 rounded-2xl border border-blue-500/30 bg-gray-950/95 p-2.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur ${dirty ? 'pointer-events-auto' : ''}`}>
        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
        <p className="min-w-0 flex-1 text-sm font-semibold text-white">Imate nesačuvane promjene</p>
        <button type="button" tabIndex={dirty ? 0 : -1} disabled={saving} onClick={onDiscard} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.06] disabled:opacity-50">
          Odbaci
        </button>
        <button type="button" tabIndex={dirty ? 0 : -1} disabled={saving} onClick={onSave} className="min-h-10 rounded-xl bg-blue-500 px-4 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:opacity-50">
          {saving ? 'Čuvanje...' : 'Sačuvaj'}
        </button>
      </div>
    </div>
  );
}
