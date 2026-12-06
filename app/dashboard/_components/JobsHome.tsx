'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Icon from './icons';
import BookingLinkCard from './BookingLinkCard';
import { useBusiness } from '../_lib/business-context';
import { setPref } from '../_lib/prefs';
import { STAGE_LABEL, num, stageOf, summarizeJobs, type JobRow, type JobStage } from '../../../utils/jobs';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Job = JobRow & { id: string; name?: string | null; phone?: string | null; service?: string | null; message?: string | null };

const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]';
const PIPE: JobStage[] = ['new', 'contacted', 'offer', 'agreed', 'done'];

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Dobro jutro' : h < 18 ? 'Dobar dan' : 'Dobro veče';
}
function ago(iso?: string | null) {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `prije ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `prije ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'jučer' : `prije ${d} dana`;
}

// Kontrolna ploča za firme koje rade na upite (građevina, solari): upiti, ponude, poslovi i zarada.
export default function JobsHome() {
  const { business, ownerName } = useBusiness();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const defaultLink = business.slug ? `https://poslo.one/katalog/${business.slug}` : '';
  const linkKey = `poslo-booking-link:${business.id}`;

  useEffect(() => {
    try { setLink(localStorage.getItem(linkKey) || ''); } catch { /* privatni mod */ }
  }, [linkKey]);

  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Prijavite se ponovo.');
        const res = await fetch('/api/dashboard/inquiries', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Poslove nije moguće učitati.');
        if (!stop) setJobs(Array.isArray(json.inquiries) ? json.inquiries : []);
      } catch (e) {
        if (!stop) { setError(e instanceof Error ? e.message : 'Greška'); setJobs([]); }
      }
    })();
    return () => { stop = true; };
  }, []);

  const sum = useMemo(() => summarizeJobs(jobs || []), [jobs]);
  const byStage = useMemo(() => {
    const out: Record<string, Job[]> = {};
    for (const j of jobs || []) (out[stageOf(j)] ||= []).push(j);
    return out;
  }, [jobs]);
  const waiting = (byStage.new || []).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const loading = jobs === null;
  const first = (ownerName || '').trim().split(/\s+/)[0];
  const offerValue = (byStage.offer || []).reduce((s, j) => s + num(j.quote), 0);

  const stats = [
    { label: 'Novi upiti', value: String(byStage.new?.length || 0), hint: 'čekaju vaš odgovor', tone: (byStage.new?.length || 0) > 0 ? 'text-amber-300' : 'text-white' },
    { label: 'Ponude čekaju', value: String(byStage.offer?.length || 0), hint: offerValue ? `vrijednost ${km(offerValue)}` : 'poslane ponude' },
    { label: 'Dogovoreni poslovi', value: String(byStage.agreed?.length || 0), hint: sum.owed ? `klijenti duguju ${km(sum.owed)}` : 'u toku' },
    { label: 'Zarada ovaj mjesec', value: km(sum.monthRevenue), hint: `dobit ${km(sum.monthProfit)}` },
  ];

  return (
    <div className="dash-stagger mx-auto min-w-0 max-w-7xl space-y-5 pb-12">
      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-4 text-sm text-red-200">{error}</p>}

      <section
        className="theme-dark relative overflow-hidden rounded-[var(--po-radius)] border border-blue-500/20 p-[var(--po-pad)] sm:p-8"
        style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--color-blue-500) 24%, var(--color-gray-900)), var(--color-gray-900) 62%)' }}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{first ? `${greeting()}, ${first}` : greeting()}</h2>
            <p className="mt-1 text-sm text-slate-400">{business.name}{business.city ? ` · ${business.city}` : ''}</p>
          </div>
          <Link href="/dashboard/inquiries" className="inline-flex min-h-11 items-center gap-2 rounded-[calc(var(--po-radius)*0.8)] bg-blue-500 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-400">
            <Icon name="briefcase" className="h-4 w-4" />
            Otvori poslove
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/[0.05] p-4">
              <p className="text-xs text-slate-400">{s.label}</p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${s.tone || 'text-white'}`}>{loading ? '–' : s.value}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{loading ? '' : s.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section className={panel} aria-label="Čeka odgovor">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-white">Čeka odgovor</h3>
            <Link href="/dashboard/inquiries" className="text-xs font-semibold text-blue-300 hover:underline">Svi poslovi</Link>
          </div>
          {loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-white/[0.03]" />
          ) : waiting.length === 0 ? (
            <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-slate-400">Nema novih upita. Podijelite link firme da vam klijenti šalju upite.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {waiting.slice(0, 6).map((j) => (
                <li key={j.id} className="flex items-center gap-3 py-3">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{j.name || 'Klijent'}{j.service ? ` · ${j.service}` : ''}</p>
                    <p className="truncate text-xs text-slate-400">{ago(j.created_at)}{j.message ? ` · ${j.message}` : ''}</p>
                  </div>
                  {j.phone && (
                    <a href={`tel:${j.phone}`} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-blue-500/15 px-3 text-xs font-semibold text-blue-300 hover:bg-blue-500/25">
                      <Icon name="phone" className="h-3.5 w-3.5" />Nazovi
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={panel} aria-label="Faze poslova">
          <h3 className="mb-3 text-base font-semibold text-white">Poslovi po fazama</h3>
          <div className="space-y-1.5">
            {PIPE.map((st) => {
              const list = byStage[st] || [];
              const total = Math.max(1, (jobs || []).length);
              return (
                <Link key={st} href="/dashboard/inquiries" className="block rounded-xl px-3 py-2.5 transition hover:bg-white/[0.04]">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-200">{STAGE_LABEL[st]}</span>
                    <span className="font-bold tabular-nums text-white">{loading ? '–' : list.length}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${loading ? 0 : Math.round((list.length / total) * 100)}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-400">Ove godine: {sum.yearDone} završenih poslova · {km(sum.yearRevenue)} naplaćeno</p>
        </section>
      </div>

      <div id="link-rezervacije">
        <BookingLinkCard
          link={link || defaultLink}
          defaultLink={defaultLink}
          onSave={(v) => { setLink(v); setPref(linkKey, v); }}
        />
      </div>
    </div>
  );
}
