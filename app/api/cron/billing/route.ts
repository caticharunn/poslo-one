import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';
import { paypalConfigured } from '../../../../utils/paypal';
import { settlePendingPayments } from '../../../../utils/paypalOnce';
import { processBillingReminders, sendPaymentReceipt } from '../../../../utils/billingReminders';
import { billingEnforced } from '../../../../utils/billingMode';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return 'missing' as const;
  const a = Buffer.from(request.headers.get('authorization') || '');
  const b = Buffer.from('Bearer ' + secret);
  return a.length === b.length && timingSafeEqual(a, b) ? ('ok' as const) : ('denied' as const);
}

// Planer za plaćanje (odvojen od rezervacija): dovršava odobrene uplate i šalje podsjetnike pred istek paketa.
export async function GET(request: NextRequest) {
  const auth = authorized(request);
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nedozvoljeno.' }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });

  const out: Record<string, unknown> = { success: true };
  try {
    out.payments = paypalConfigured()
      ? await settlePendingPayments(admin, (p, end) => sendPaymentReceipt(admin, p.business_id, p, end))
      : { skipped: 'paypal nije podešen' };
  } catch (e) {
    console.error('Provjera uplata nije uspjela:', e);
    out.payments = { error: true };
  }
  try {
    // Podsjetnici tek kad radi plaćanje pravim novcem; prije toga nema smisla tražiti uplatu.
    out.reminders = billingEnforced() ? await processBillingReminders(admin) : { skipped: 'naplata nije uključena' };
  } catch (e) {
    console.error('Podsjetnici za paket nisu poslani:', e);
    out.reminders = { error: true };
  }
  return NextResponse.json(out);
}
