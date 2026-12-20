'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key"
);

export default function MasterPanelPage() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const [typed, setTyped] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [sponsorDate, setSponsorDate] = useState<Record<string, string>>({});
  const [sponsorError, setSponsorError] = useState<{ id: string; text: string } | null>(null);

  const authHeader = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session ? { Authorization: `Bearer ${session.access_token}` } : null;
  };

  // Autorizacija se provjerava na serveru (/api/master/businesses); ovo je samo UI.
  const loadBusinesses = async () => {
    setLoading(true);
    const headers = await authHeader();
    if (!headers) {
      setAuthorized(false);
      setLoading(false);
      return;
    }
    const response = await fetch('/api/master/businesses', { headers, cache: 'no-store' });
    if (!response.ok) {
      setAuthorized(false);
    } else {
      const result = await response.json();
      setBusinesses(result.businesses || []);
      setAuthorized(true);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadBusinesses();
  }, []);

  const updateStatus = async (id: string, newStatus: string) => {
    setUpdatingId(id);
    const headers = await authHeader();
    if (headers) {
      await fetch('/api/master/businesses', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: newStatus }),
      });
    }
    await loadBusinesses();
    setUpdatingId(null);
  };

  // Sponzor djelatnosti: firma je prva u svojoj djelatnosti u aplikaciji, do izabranog dana (uključivo).
  const setSponsor = async (id: string, until: string | null) => {
    setUpdatingId(id);
    setSponsorError(null);
    const headers = await authHeader();
    const response = headers
      ? await fetch('/api/master/businesses', {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, sponsored_until: until }),
        })
      : null;
    const result = response ? await response.json().catch(() => ({})) : {};
    if (!response?.ok) setSponsorError({ id, text: result.error || 'Promjena nije sačuvana.' });
    else await loadBusinesses();
    setUpdatingId(null);
  };

  const sponsorBox = (b: { id: string; sponsored_until?: string | null }) => {
    const active = b.sponsored_until && Date.parse(b.sponsored_until) > Date.now();
    const endText = active ? new Date(b.sponsored_until as string).toLocaleDateString('bs-BA', { timeZone: 'Europe/Sarajevo', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
        {active ? (
          <>
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">Sponzor do {endText}</span>
            <button
              onClick={() => setSponsor(b.id, null)}
              disabled={updatingId === b.id}
              className="rounded-xl bg-gray-800 px-3 py-1.5 text-xs font-bold text-slate-300 transition hover:bg-gray-700 disabled:opacity-50"
            >
              Ugasi sponzorstvo
            </button>
          </>
        ) : (
          <>
            <span className="text-xs text-slate-400">Sponzor djelatnosti do:</span>
            <input
              type="date"
              value={sponsorDate[b.id] || ''}
              onChange={(e) => setSponsorDate((cur) => ({ ...cur, [b.id]: e.target.value }))}
              className="rounded-lg border border-white/10 bg-gray-950 px-2 py-1 text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              onClick={() => setSponsor(b.id, sponsorDate[b.id] || '')}
              disabled={!sponsorDate[b.id] || updatingId === b.id}
              className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-40"
            >
              Uključi
            </button>
          </>
        )}
        {sponsorError?.id === b.id ? <span className="w-full text-xs text-red-300">{sponsorError.text}</span> : null}
      </div>
    );
  };

  const askDelete = (b: { id: string; name: string }) => {
    setDeleting({ id: b.id, name: b.name || '' });
    setTyped('');
    setDeleteError('');
  };

  const removeBusiness = async () => {
    if (!deleting) return;
    setUpdatingId(deleting.id);
    setDeleteError('');
    const headers = await authHeader();
    const response = headers
      ? await fetch('/api/master/businesses', {
          method: 'DELETE',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: deleting.id, confirm: typed }),
        })
      : null;
    const result = response ? await response.json().catch(() => ({})) : {};
    if (!response?.ok) {
      setDeleteError(result.error || 'Brisanje nije uspjelo.');
      setUpdatingId(null);
      return;
    }
    setDeleting(null);
    await loadBusinesses();
    setUpdatingId(null);
  };

  const deleteBox = (b: { id: string; name: string }) =>
    deleting?.id === b.id ? (
      <div className="mt-3 space-y-2 rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3">
        <p className="text-xs leading-relaxed text-red-200">
          Briše se zauvijek: firma, usluge, svi termini, uposlenici, recenzije i plaćanja. Vlasnikov račun ostaje, ali bez firme.
          Za potvrdu upiši tačno ime firme: <span className="font-bold text-white">{b.name}</span>
        </p>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={b.name}
          className="w-full rounded-lg border border-white/10 bg-gray-950 px-3 py-2 text-sm text-white outline-none focus:border-red-400"
        />
        {deleteError && <p className="text-xs text-red-300">{deleteError}</p>}
        <div className="flex gap-2">
          <button
            onClick={removeBusiness}
            disabled={typed.trim() !== (b.name || '').trim() || updatingId === b.id}
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-500 disabled:opacity-40"
          >
            {updatingId === b.id ? 'Brišem...' : 'Obriši zauvijek'}
          </button>
          <button onClick={() => setDeleting(null)} className="rounded-xl bg-gray-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-gray-700">
            Odustani
          </button>
        </div>
      </div>
    ) : null;

  const deleteButton = (b: { id: string; name: string }) => (
    <button
      onClick={() => askDelete(b)}
      disabled={updatingId === b.id}
      className="px-4 py-2 bg-red-600/15 hover:bg-red-600/25 text-red-300 text-xs font-bold rounded-xl transition disabled:opacity-50"
    >
      Obriši
    </button>
  );

  if (authorized === null || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-gray-400">
        Učitavanje...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-gray-400">
        Nemaš pristup ovoj stranici.
      </div>
    );
  }

  const pending = businesses.filter(b => b.status !== 'active' && b.status !== 'suspended');
  const suspended = businesses.filter(b => b.status === 'suspended');
  const active = businesses.filter(b => b.status === 'active');

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div>
        <h2 className="font-display text-3xl font-bold tracking-tight text-white">Biznisi</h2>
        <p className="mt-1 text-sm text-slate-400">Sve firme na POSLO ONE platformi: odobravanje, suspenzija i brisanje. Suspendovana firma ne vidi panel i nije u katalogu.</p>
      </div>

      <div>
        <h2 className="text-sm font-bold text-amber-400 uppercase tracking-wider mb-3">Na čekanju ({pending.length})</h2>
        <div className="space-y-3">
          {pending.length === 0 && (
            <p className="text-slate-500 text-sm">Nema zahtjeva na čekanju.</p>
          )}
          {pending.map((b) => (
            <div key={b.id} className="p-4 rounded-[var(--po-radius)] bg-gray-900/70 border border-amber-500/20">
              <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-white">{b.name}</p>
                <p className="text-xs text-slate-400">{b.category} • {b.city} • {b.phone}</p>
                <p className="text-xs text-slate-500">{b.owner_email}</p>
              </div>
              <div className="flex shrink-0 gap-2">
              <button
                onClick={() => updateStatus(b.id, 'active')}
                disabled={updatingId === b.id}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {updatingId === b.id ? '...' : 'Odobri'}
              </button>
              {deleteButton(b)}
              </div>
              </div>
              {deleteBox(b)}
            </div>
          ))}
        </div>
      </div>

      {suspended.length > 0 && (
      <div>
        <h2 className="text-sm font-bold text-red-400 uppercase tracking-wider mb-3">Suspendovani ({suspended.length})</h2>
        <div className="space-y-3">
          {suspended.map((b) => (
            <div key={b.id} className="p-4 rounded-[var(--po-radius)] bg-gray-900/70 border border-red-500/20">
              <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-white">{b.name}</p>
                <p className="text-xs text-slate-400">{b.category} • {b.city} • {b.phone}</p>
                <p className="text-xs text-slate-500">{b.owner_email}</p>
              </div>
              <div className="flex shrink-0 gap-2">
              <button
                onClick={() => updateStatus(b.id, 'active')}
                disabled={updatingId === b.id}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {updatingId === b.id ? '...' : 'Aktiviraj'}
              </button>
              {deleteButton(b)}
              </div>
              </div>
              {deleteBox(b)}
            </div>
          ))}
        </div>
      </div>
      )}

      <div>
        <h2 className="text-sm font-bold text-emerald-400 uppercase tracking-wider mb-3">Aktivni biznisi ({active.length})</h2>
        <div className="space-y-3">
          {active.map((b) => (
            <div key={b.id} className="p-4 rounded-[var(--po-radius)] bg-gray-900/70 border border-white/[0.07]">
              <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-white">{b.name}</p>
                <p className="text-xs text-slate-400">{b.category} • {b.city} • {b.phone}</p>
                <p className="text-xs text-slate-500">{b.owner_email}</p>
              </div>
              <div className="flex shrink-0 gap-2">
              <button
                onClick={() => updateStatus(b.id, 'suspended')}
                disabled={updatingId === b.id}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-slate-300 text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                Suspenduj
              </button>
              {deleteButton(b)}
              </div>
              </div>
              {sponsorBox(b)}
              {deleteBox(b)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}