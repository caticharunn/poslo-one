import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyBusinessPush } from './pushSender';
import { sendMail, type Mail } from './mail';
import { firstNameOf } from './reservationFlow';

// Firma je dobila recenziju: obavijest na telefon i e-mail vlasniku. Greška ne ruši objavu recenzije.
export function reviewMessage(rating: number, comment: string | null | undefined, author: unknown) {
  const name = firstNameOf(author);
  const text = String(comment || '').replace(/\s+/g, ' ').trim();
  const short = text.length > 120 ? `${text.slice(0, 117).trimEnd()}…` : text;
  return {
    title: `Nova recenzija: ${rating} od 5`,
    body: short ? `${name ? `${name}: ` : ''}„${short}”` : `${name ? `${name}: ` : ''}ocjena bez komentara.`,
    url: '/dashboard/recenzije',
  };
}

export async function notifyReview(admin: SupabaseClient, businessId: string, review: { id?: unknown; rating: number; comment?: string | null; author?: unknown }, mail: (m: Mail) => Promise<boolean> = sendMail) {
  const msg = reviewMessage(review.rating, review.comment, review.author);
  await Promise.allSettled([
    notifyBusinessPush(admin, businessId, { ...msg, tag: `recenzija-${String(review.id || '')}` }),
    (async () => {
      const { data } = await admin.from('businesses').select('name, owner_email').eq('id', businessId).maybeSingle();
      if (data?.owner_email) await mail({
        to: String(data.owner_email), subject: `${msg.title} - ${data.name || 'POSLO ONE'}`, title: msg.title,
        rows: [['Firma', String(data.name || '')], ['Klijent', String(review.author || '')]],
        text: review.comment || 'Bez komentara.', link: { url: 'https://poslo.one/dashboard/recenzije', label: 'Otvori recenzije' },
      });
    })(),
  ]).then((all) => all.forEach((r) => { if (r.status === 'rejected') console.error('Obavijest o recenziji nije poslana:', r.reason); }));
}
