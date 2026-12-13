'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';

type Review = {
  id: string;
  author_name: string;
  rating: number;
  comment: string | null;
  owner_reply: string | null;
  created_at: string;
};
type Data = {
  reviews: Review[];
  average: number;
  count: number;
  signedIn?: boolean;
  canReview?: boolean;
  mine?: { rating: number; comment: string | null } | null;
};

const TEXT = {
  bs: {
    title: 'Recenzije',
    none: 'Još nema recenzija. Budite prvi nakon svog termina.',
    reviews: (n: number) => (n === 1 ? '1 recenzija' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} recenzije` : `${n} recenzija`),
    leave: 'Ostavite recenziju',
    yours: 'Vaša recenzija',
    locked: 'Objavljena recenzija se ne može mijenjati.',
    once: 'Recenziju objavljujete jednom i poslije je nije moguće mijenjati.',
    yourRating: 'Vaša ocjena',
    placeholder: 'Kako ste bili zadovoljni? (nije obavezno)',
    send: 'Objavi recenziju',
    sending: 'Slanje...',
    thanks: 'Hvala! Vaša recenzija je objavljena.',
    onlyClients: 'Recenziju mogu ostaviti klijenti nakon termina kod ove firme.',
    signIn: 'Prijavite se i nakon termina ostavite recenziju.',
    reply: 'Odgovor firme',
    more: 'Prikaži još',
    star: (n: number) => `${n} od 5`,
  },
  en: {
    title: 'Reviews',
    none: 'No reviews yet. Be the first after your appointment.',
    reviews: (n: number) => (n === 1 ? '1 review' : `${n} reviews`),
    leave: 'Leave a review',
    yours: 'Your review',
    locked: 'A published review cannot be changed.',
    once: 'You can post a review once and it cannot be changed afterwards.',
    yourRating: 'Your rating',
    placeholder: 'How satisfied were you? (optional)',
    send: 'Post review',
    sending: 'Sending...',
    thanks: 'Thank you! Your review is published.',
    onlyClients: 'Reviews can be left by clients after an appointment with this business.',
    signIn: 'Sign in and leave a review after your appointment.',
    reply: 'Response from the business',
    more: 'Show more',
    star: (n: number) => `${n} of 5`,
  },
};

function Stars({ value, size = 'h-4 w-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 20 20" className={`${size} ${i <= Math.round(value) ? 'text-amber-400' : 'text-gray-700'}`} fill="currentColor">
          <path d="M10 1.6l2.5 5.4 5.9.7-4.4 4 1.2 5.8L10 14.6l-5.2 2.9L6 11.7l-4.4-4 5.9-.7z" />
        </svg>
      ))}
    </span>
  );
}

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`;
};

// Recenzije na dnu stranice firme: prosjek, lista i forma za klijente koji su imali termin.
export default function BusinessReviews({ slug, lang, getToken }: { slug: string; lang: 'bs' | 'en'; getToken: () => Promise<string | null> }) {
  const t = TEXT[lang] || TEXT.bs;
  const [data, setData] = useState<Data | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [shown, setShown] = useState(5);

  const load = useCallback(async () => {
    const token = await getToken().catch(() => null);
    const res = await fetch(`/api/reviews?slug=${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }).catch(() => null);
    const json = res && res.ok ? await res.json().catch(() => null) : null;
    if (json && !json.unavailable) setData(json);
  }, [slug, getToken]);

  useEffect(() => { void load(); }, [load]);

  // Link iz molbe za recenziju (?recenzija=1 ili #recenzije): kad se recenzije učitaju, pomjeri stranicu na njih.
  const sectionRef = useRef<HTMLElement | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (!data || scrolled.current || typeof window === 'undefined') return;
    const want = window.location.hash === '#recenzije' || new URLSearchParams(window.location.search).has('recenzija');
    if (!want) return;
    scrolled.current = true;
    setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [data]);

  const submit = async () => {
    if (!rating || busy) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const token = await getToken();
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ slug, rating, comment }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Greška');
      setMsg(t.thanks);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Greška');
      void load(); // npr. recenzija je već objavljena s drugog uređaja
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;

  return (
    <section ref={sectionRef} id="recenzije" className="mx-auto max-w-2xl scroll-mt-4 px-4 pb-10" aria-label={t.title}>
      <div className="rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-xl font-bold text-white">{t.title}</h2>
          {data.count > 0 && (
            <div className="flex items-center gap-2" aria-label={t.star(data.average)}>
              <span className="text-2xl font-extrabold text-white">{data.average.toFixed(1).replace('.', ',')}</span>
              <span className="flex flex-col">
                <Stars value={data.average} />
                <span className="text-[11px] text-gray-400">{t.reviews(data.count)}</span>
              </span>
            </div>
          )}
        </div>

        {data.mine ? (
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-sm font-semibold text-white">{t.yours}</p>
            <div className="mt-2" aria-label={t.star(data.mine.rating)}><Stars value={data.mine.rating} size="h-6 w-6" /></div>
            {data.mine.comment && <p className="mt-2 whitespace-pre-line text-sm text-gray-300">{data.mine.comment}</p>}
            {msg ? <p role="status" className="mt-3 text-sm text-emerald-400">{msg}</p> : <p className="mt-3 text-xs text-gray-500">{t.locked}</p>}
          </div>
        ) : data.canReview ? (
          <div className="mt-5 rounded-2xl border border-blue-500/25 bg-blue-500/[0.06] p-4">
            <p className="text-sm font-semibold text-white">{t.leave}</p>
            <div className="mt-3 flex items-center gap-1" role="radiogroup" aria-label={t.yourRating}>
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={rating === i}
                  aria-label={t.star(i)}
                  onClick={() => setRating(i)}
                  className="rounded-lg p-1 transition active:scale-90"
                >
                  <svg viewBox="0 0 20 20" className={`h-8 w-8 ${i <= rating ? 'text-amber-400' : 'text-gray-600'}`} fill="currentColor">
                    <path d="M10 1.6l2.5 5.4 5.9.7-4.4 4 1.2 5.8L10 14.6l-5.2 2.9L6 11.7l-4.4-4 5.9-.7z" />
                  </svg>
                </button>
              ))}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={t.placeholder}
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#030712] px-3 py-2.5 text-base text-white outline-none focus:border-blue-500 sm:text-sm"
            />
            <button
              type="button"
              disabled={!rating || busy}
              onClick={() => void submit()}
              className="mt-3 w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
            >
              {busy ? t.sending : t.send}
            </button>
            <p className="mt-2 text-xs text-gray-500">{t.once}</p>
            {err && <p role="alert" className="mt-2 text-sm text-red-300">{err}</p>}
          </div>
        ) : (
          <p className="mt-3 text-xs text-gray-500">{data.signedIn ? t.onlyClients : t.signIn}</p>
        )}

        {data.reviews.length === 0 ? (
          <p className="mt-5 text-sm text-gray-400">{t.none}</p>
        ) : (
          <ul className="mt-5 divide-y divide-white/[0.06]">
            {data.reviews.slice(0, shown).map((r) => (
              <li key={r.id} className="py-4 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-xs font-bold text-blue-300">{r.author_name.charAt(0)}</span>
                    <span>
                      <span className="block text-sm font-semibold text-white">{r.author_name}</span>
                      <span className="block text-[11px] text-gray-500">{fmtDate(r.created_at)}</span>
                    </span>
                  </span>
                  <span aria-label={t.star(r.rating)}><Stars value={r.rating} size="h-3.5 w-3.5" /></span>
                </div>
                {r.comment && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-300">{r.comment}</p>}
                {r.owner_reply && (
                  <div className="mt-3 rounded-xl border-l-2 border-blue-500/50 bg-white/[0.03] px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-300">
                      <Icon name="message" className="h-3.5 w-3.5" />{t.reply}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm text-gray-300">{r.owner_reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {data.reviews.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + 10)} className="mt-2 w-full rounded-xl border border-white/10 py-2.5 text-sm font-semibold text-gray-300 hover:bg-white/5">
            {t.more}
          </button>
        )}
      </div>
    </section>
  );
}
