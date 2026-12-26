import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Icon from '../Icon';
import { Input, P, T, V } from '../ui';
import { useT } from '../lang';
import { postReview, reviewsFor, type ReviewsData } from '../api';
import { Stars } from './Stars';

// Recenzije na dnu stranice firme: prepisano iz components/BusinessReviews.tsx.
const TEXT = {
  bs: {
    title: 'Recenzije', none: 'Još nema recenzija. Budite prvi nakon svog termina.',
    reviews: (n: number) => (n === 1 ? '1 recenzija' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} recenzije` : `${n} recenzija`),
    leave: 'Ostavite recenziju', yours: 'Vaša recenzija', locked: 'Objavljena recenzija se ne može mijenjati.',
    once: 'Recenziju objavljujete jednom i poslije je nije moguće mijenjati.', placeholder: 'Kako ste bili zadovoljni? (nije obavezno)',
    send: 'Objavi recenziju', sending: 'Slanje...', thanks: 'Hvala! Vaša recenzija je objavljena.',
    onlyClients: 'Recenziju mogu ostaviti klijenti nakon termina kod ove firme.', signIn: 'Prijavite se i nakon termina ostavite recenziju.',
    reply: 'Odgovor firme', more: 'Prikaži još', error: 'Recenzija nije objavljena. Pokušajte ponovo.',
  },
  en: {
    title: 'Reviews', none: 'No reviews yet. Be the first after your appointment.',
    reviews: (n: number) => (n === 1 ? '1 review' : `${n} reviews`),
    leave: 'Leave a review', yours: 'Your review', locked: 'A published review cannot be changed.',
    once: 'You can post a review once and it cannot be changed afterwards.', placeholder: 'How satisfied were you? (optional)',
    send: 'Post review', sending: 'Sending...', thanks: 'Thank you! Your review is published.',
    onlyClients: 'Reviews can be left by clients after an appointment with this business.', signIn: 'Sign in and leave a review after your appointment.',
    reply: 'Response from the business', more: 'Show more', error: 'The review was not posted. Please try again.',
  },
};

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`;
};

export default function Reviews({ slug, lang, onLoaded }: { slug: string; lang: 'bs' | 'en'; onLoaded?: (d: ReviewsData) => void }) {
  const t = useT(TEXT);
  const [data, setData] = useState<ReviewsData | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [shown, setShown] = useState(5);
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;

  const load = useCallback(async () => {
    const json = await reviewsFor(slug).catch(() => null);
    if (json && !json.unavailable) {
      setData(json);
      loadedRef.current?.(json);
    }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!rating || busy) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      await postReview(slug, rating, comment);
      setMsg(t.thanks);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.error);
      void load(); // npr. recenzija je već objavljena s drugog uređaja
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;
  return (
    <V cls="rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
      <V cls="flex flex-wrap items-end justify-between gap-3">
        <T display cls="text-xl font-bold text-white">{t.title}</T>
        {data.count > 0 ? (
          <V cls="flex items-center gap-2">
            <T cls="text-2xl font-extrabold text-white">{lang === 'en' ? data.average.toFixed(1) : data.average.toFixed(1).replace('.', ',')}</T>
            <V>
              <Stars value={data.average} />
              <T cls="text-[11px] text-gray-400">{t.reviews(data.count)}</T>
            </V>
          </V>
        ) : null}
      </V>

      {data.mine ? (
        <V cls="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <T cls="text-sm font-semibold text-white">{t.yours}</T>
          <V cls="mt-2"><Stars value={data.mine.rating} size={24} /></V>
          {data.mine.comment ? <T cls="mt-2 text-sm text-gray-300">{data.mine.comment}</T> : null}
          {msg ? <T cls="mt-3 text-sm text-emerald-400">{msg}</T> : <T cls="mt-3 text-xs text-gray-500">{t.locked}</T>}
        </V>
      ) : data.canReview ? (
        <V cls="mt-5 rounded-2xl border border-blue-500/25 bg-blue-500/[0.06] p-4">
          <T cls="text-sm font-semibold text-white">{t.leave}</T>
          <V cls="mt-3 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable key={i} onPress={() => setRating(i)} style={{ padding: 4 }}>
                <Svg width={32} height={32} viewBox="0 0 20 20"><Path d="M10 1.6l2.5 5.4 5.9.7-4.4 4 1.2 5.8L10 14.6l-5.2 2.9L6 11.7l-4.4-4 5.9-.7z" fill={i <= rating ? '#fbbf24' : '#4b5563'} /></Svg>
              </Pressable>
            ))}
          </V>
          <Input value={comment} onChangeText={setComment} maxLength={1000} multiline placeholder={t.placeholder} cls="mt-3 w-full rounded-xl border border-white/10 bg-[#030712] px-3 py-2.5 text-base text-white" style={{ minHeight: 84, textAlignVertical: 'top' }} />
          <P onPress={() => void submit()} disabled={!rating || busy} cls={`mt-3 w-full items-center rounded-xl bg-blue-600 py-3 ${!rating || busy ? 'opacity-40' : ''}`}>
            <T cls="text-sm font-bold text-white">{busy ? t.sending : t.send}</T>
          </P>
          <T cls="mt-2 text-xs text-gray-500">{t.once}</T>
          {err ? <T cls="mt-2 text-sm text-red-300">{err}</T> : null}
        </V>
      ) : (
        <T cls="mt-3 text-xs text-gray-500">{data.signedIn ? t.onlyClients : t.signIn}</T>
      )}

      {data.reviews.length === 0 ? (
        <T cls="mt-5 text-sm text-gray-400">{t.none}</T>
      ) : (
        <V cls="mt-5">
          {data.reviews.slice(0, shown).map((r, i) => (
            <V key={r.id} cls={`py-4 ${i > 0 ? 'border-t border-white/[0.06]' : 'pt-0'}`}>
              <V cls="flex items-center justify-between gap-3">
                <V cls="flex items-center gap-2.5">
                  <V cls="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15">
                    <T cls="text-xs font-bold text-blue-300">{(r.author_name || '?').charAt(0)}</T>
                  </V>
                  <V>
                    <T cls="text-sm font-semibold text-white">{r.author_name}</T>
                    <T cls="text-[11px] text-gray-500">{fmtDate(r.created_at)}</T>
                  </V>
                </V>
                <Stars value={r.rating} size={14} />
              </V>
              {r.comment ? <T cls="mt-2 text-sm leading-relaxed text-gray-300">{r.comment}</T> : null}
              {r.owner_reply ? (
                <V cls="mt-3 rounded-xl border-l-2 border-blue-500/50 bg-white/[0.03] px-3 py-2">
                  <V cls="flex items-center gap-1.5">
                    <Icon name="message" size={14} color="#93c5fd" />
                    <T cls="text-[11px] font-bold uppercase tracking-wider text-blue-300">{t.reply}</T>
                  </V>
                  <T cls="mt-1 text-sm text-gray-300">{r.owner_reply}</T>
                </V>
              ) : null}
            </V>
          ))}
        </V>
      )}
      {data.reviews.length > shown ? (
        <P onPress={() => setShown((n) => n + 10)} cls="mt-2 w-full items-center rounded-xl border border-white/10 py-2.5">
          <T cls="text-sm font-semibold text-gray-300">{t.more}</T>
        </P>
      ) : null}
    </V>
  );
}
