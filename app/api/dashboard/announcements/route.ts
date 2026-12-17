import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { checkRateLimit } from '../../../../utils/rateLimit';
import { sendNativeToUsers } from '../../../../utils/fcm';
import { isDemoBlocked, DEMO_BLOCK_MESSAGE } from '../../../../utils/demoAccount';
import { announcementEmail, parseAnnouncement, pushText, splitChannels, type Recipient } from '../../../../utils/announcements';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');
const FROM_ADDRESS = 'info@poslo.one';
const PAGE = 1000;

type Admin = SupabaseClient;

// Svi primaoci firme (barem jednom rezervisali), stranicu po stranicu.
async function loadRecipients(admin: Admin, businessId: string): Promise<Recipient[]> {
  const all: Recipient[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.rpc('poslo_announcement_recipients', { p_business: businessId }).range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...((data || []) as Recipient[]));
    if (!data || data.length < PAGE) break;
  }
  return all;
}

async function usersWithPush(admin: Admin, ids: string[]) {
  const set = new Set<string>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data } = await admin.from('native_push_tokens').select('user_id').in('user_id', ids.slice(i, i + 500));
    for (const r of (data || []) as { user_id: string }[]) set.add(r.user_id);
  }
  return set;
}

// Pregled: broj klijenata koji će dobiti obavijest + historija poslanih.
export async function GET(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const { admin, businessId } = owner.context;
  try {
    const recipients = await loadRecipients(admin, businessId);
    const pushUsers = await usersWithPush(admin, recipients.map((r) => r.user_id));
    const split = splitChannels(recipients, pushUsers);
    const { data: history } = await admin
      .from('business_announcements')
      .select('id, kind, title, body, starts_on, ends_on, created_at, recipients, push_sent, email_sent')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(50);
    return NextResponse.json({
      recipients: recipients.length,
      reachable: split.push.length + split.email.length,
      push: split.push.length,
      email: split.email.length,
      history: history || [],
    });
  } catch (error) {
    console.error('Obavijesti: pregled nije učitan:', error);
    return NextResponse.json({ error: 'Obavijesti trenutno nije moguće učitati.' }, { status: 500 });
  }
}

// Slanje obavijesti svim klijentima firme.
export async function POST(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const { admin, businessId, user } = owner.context;

  const rl = checkRateLimit(`announce:${businessId}`, 10, 60 * 60 * 1000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše slanja u kratkom vremenu. Pokušajte malo kasnije.' }, { status: 429 });

  const parsed = parseAnnouncement(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const a = parsed.value;

  const { data: business } = await admin.from('businesses').select('id, name, slug').eq('id', businessId).maybeSingle();
  if (!business) return NextResponse.json({ error: 'Firma nije pronađena.' }, { status: 404 });
  if (isDemoBlocked(user.id, business.slug)) return NextResponse.json({ error: DEMO_BLOCK_MESSAGE }, { status: 403 });

  // Zaštita od slučajnog duplog klika: ista poruka se ne šalje ponovo u roku od 10 minuta.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: dup } = await admin
    .from('business_announcements')
    .select('id')
    .eq('business_id', businessId)
    .eq('title', a.title)
    .eq('body', a.body)
    .gte('created_at', since)
    .limit(1);
  if (dup && dup.length) return NextResponse.json({ error: 'Ova obavijest je upravo poslana.' }, { status: 409 });

  let recipients: Recipient[];
  try {
    recipients = await loadRecipients(admin, businessId);
  } catch (error) {
    console.error('Obavijesti: primaoci nisu učitani:', error);
    return NextResponse.json({ error: 'Slanje trenutno nije moguće.' }, { status: 500 });
  }

  const { data: row, error: insErr } = await admin
    .from('business_announcements')
    .insert({ business_id: businessId, kind: a.kind, title: a.title, body: a.body, starts_on: a.starts_on, ends_on: a.ends_on, created_by: user.id, recipients: recipients.length })
    .select('id')
    .single();
  if (insErr || !row) {
    console.error('Obavijesti: upis nije uspio:', insErr);
    return NextResponse.json({ error: 'Obavijest nije spremljena.' }, { status: 500 });
  }

  const businessName = String(business.name || 'POSLO ONE');
  const businessUrl = `${SITE_URL}/katalog/${business.slug}`;
  const pushUsers = await usersWithPush(admin, recipients.map((r) => r.user_id));
  const split = splitChannels(recipients, pushUsers);

  // 1) Push (besplatno): aplikacija otvara ekran s obavijestima.
  let pushSent = 0;
  if (split.push.length) {
    const p = pushText(businessName, a);
    const r = await sendNativeToUsers(admin, split.push, { title: p.title, body: p.body, url: `${SITE_URL}/obavijesti` });
    pushSent = r.sent;
  }

  // 2) E-mail onima bez push-a (Resend, po 100 u jednom zahtjevu).
  let emailSent = 0;
  const apiKey = process.env.RESEND_API_KEY;
  if (split.email.length && apiKey) {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);
    const from = `${businessName.replace(/[<>"\r\n]/g, '').slice(0, 60)} <${FROM_ADDRESS}>`;
    for (let i = 0; i < split.email.length; i += 100) {
      const batch = split.email.slice(i, i + 100).map((r) => {
        const unsubscribeUrl = `${SITE_URL}/api/obavijesti/odjava?t=${r.unsubscribe_token}`;
        const m = announcementEmail({ businessName, businessUrl, unsubscribeUrl }, a);
        return {
          from,
          to: String(r.email),
          subject: m.subject,
          html: m.html,
          text: m.text,
          headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        };
      });
      try {
        const res = await resend.batch.send(batch);
        if (res.error) console.error('Obavijesti: Resend greška:', JSON.stringify(res.error));
        else emailSent += Array.isArray(res.data?.data) ? res.data.data.length : batch.length;
      } catch (error) {
        console.error('Obavijesti: e-mail nije poslan:', error);
      }
    }
  } else if (split.email.length) {
    console.error('RESEND_API_KEY nije postavljen; e-mail obavijesti nisu poslane.');
  }

  await admin.from('business_announcements').update({ push_sent: pushSent, email_sent: emailSent }).eq('id', row.id);
  return NextResponse.json({ success: true, id: row.id, recipients: recipients.length, push_sent: pushSent, email_sent: emailSent });
}
