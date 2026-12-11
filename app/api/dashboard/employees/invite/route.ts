import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getOwnerContext } from '../../../../../utils/ownerAuth';

// Pozivnica uposleniku: vlasnik upiše e-mail. Novi korisnik dobije e-mail da postavi lozinku,
// a postojeći nalog se samo poveže (uposlenik se prijavi kao i inače i vidi "Moj raspored").
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { admin, businessId, user } = result.context;
  try {
    const body = await request.json().catch(() => ({}));
    const id = typeof body.id === 'string' ? body.id : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: 'Unesite ispravan e-mail uposlenika.' }, { status: 400 });
    if (email === String(user.email || '').toLowerCase()) return NextResponse.json({ error: 'To je vaš e-mail vlasnika. Uposlenik treba svoj e-mail.' }, { status: 400 });

    const staff = await admin.from('employees').select('id, name, user_id').eq('id', id).eq('business_id', businessId).maybeSingle();
    if (staff.error) throw staff.error;
    if (!staff.data) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 404 });

    const taken = await admin.from('employees').select('id').eq('business_id', businessId).ilike('email', email).neq('id', id).limit(1);
    if (taken.error) throw taken.error;
    if (taken.data?.length) return NextResponse.json({ error: 'Taj e-mail već ima drugi uposlenik u vašoj firmi.' }, { status: 400 });

    // Postojeći nalog (npr. već je klijent): samo se poveže, bez e-maila.
    const existing = await admin.from('profiles').select('id').ilike('email', email).limit(1);
    if (existing.error) throw existing.error;
    let userId: string | null = existing.data?.[0]?.id ? String(existing.data[0].id) : null;
    let invited = false;
    if (!userId) {
      const origin = request.nextUrl.origin.includes('localhost') ? request.nextUrl.origin : 'https://poslo.one';
      const redirectTo = `${origin}/nova-lozinka?dalje=/uposlenik`;
      const sent = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { poslo_name: staff.data.name } });
      if (sent.error) {
        const already = /already|registered|exists/i.test(sent.error.message || '');
        if (!already) {
          console.error('Pozivnica uposleniku nije poslana:', sent.error.message);
          return NextResponse.json({ error: 'Pozivnicu nije moguće poslati. Pokušajte malo kasnije.' }, { status: 502 });
        }
        // Nalog postoji, ali bez profila (npr. samo klijent): nađe se po e-mailu među korisnicima.
        userId = await findUserIdByEmail(admin, email);
        if (!userId) return NextResponse.json({ error: 'Ova osoba već ima nalog. Neka se prijavi jednom u aplikaciju, pa pošaljite pozivnicu ponovo.' }, { status: 409 });
      } else {
        userId = sent.data.user?.id || null;
        invited = true;
      }
    }
    const linked = await admin.from('employees').update({ email, user_id: userId }).eq('id', id).eq('business_id', businessId);
    if (linked.error) throw linked.error;
    return NextResponse.json({ success: true, invited });
  } catch (error) {
    console.error('Pozivnica uposleniku:', error);
    return NextResponse.json({ error: 'Pozivnicu nije moguće sačuvati.' }, { status: 500 });
  }
}

// Ukidanje pristupa: veza na nalog se briše (uposlenik ostaje u listi, termini ostaju).
export async function DELETE(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === 'string' ? body.id : '';
  const { data, error } = await result.context.admin.from('employees').update({ user_id: null, email: null }).eq('id', id).eq('business_id', result.context.businessId).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Pristup nije moguće ukinuti.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 404 });
  return NextResponse.json({ success: true });
}

async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const hit = data.users.find((u) => String(u.email || '').toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}
