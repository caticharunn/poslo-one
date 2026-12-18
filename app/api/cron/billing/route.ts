import { NextRequest, NextResponse } from 'next/server';
import { authorizeCron, withCronLock } from '../../../../utils/cronAuth';
import { createClient } from '@supabase/supabase-js';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';
import { paypalConfigured } from '../../../../utils/paypal';
import { settlePendingPayments } from '../../../../utils/paypalOnce';
import { loadBank, processBillingReminders, sendPaymentReceipt } from '../../../../utils/billingReminders';
import { billingEnforced } from '../../../../utils/billingMode';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Planer za plaćanje (odvojen od rezervacija): dovršava odobrene uplate i šalje podsjetnike pred istek paketa.
export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const auth = await authorizeCron(request, admin, '/api/cron/billing');
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nedozvoljeno.' }, { status: 401 });
  // Isti posao ne radi dvaput u isto vrijeme (GitHub i planer u bazi mogu stići zajedno).
  const run = await withCronLock(admin, 'billing', 120, async () => {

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
      // Podsjetnici kad radi plaćanje pravim novcem ILI kad su u master panelu upisani podaci za uplatu na račun.
      // (Zaključavanje panela ostaje vezano samo za billingEnforced.)
      const bank = await loadBank(admin);
      const bankReady = Boolean(bank.recipient && (bank.account || bank.iban));
      out.reminders = billingEnforced() || bankReady ? await processBillingReminders(admin) : { skipped: 'naplata nije uključena' };
    } catch (e) {
      console.error('Podsjetnici za paket nisu poslani:', e);
      out.reminders = { error: true };
    }
    return NextResponse.json(out);
  }, (res) => res.status < 400);
  return run.skipped ? NextResponse.json({ ok: true, skipped: 'posao već radi' }) : run.result;
}
