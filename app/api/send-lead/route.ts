import { NextRequest, NextResponse, after } from 'next/server';
import { checkRateLimit, clientIp } from '../../../utils/rateLimit';
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';
import { captureLead } from '../../../utils/marketingRunner';
import { escapeHtml } from '../../../utils/marketingEmail';
import { retryFetch } from '../../../utils/supabaseRetryFetch';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(request: NextRequest) {

  {
    const rl = checkRateLimit('send-lead:' + clientIp(request), 5, 600000);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'Previše zahtjeva. Pokušajte ponovo za nekoliko minuta.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } });
    }
  }  try {
    const body = await request.json();
    const { name, email, phone, package: selectedPackage, message } = body;

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Nedostaju Telegram environment varijable na serveru.',
        },
        { status: 500 }
      );
    }

    // 1. Slanje na Telegram
    const telegramMessage = `🚀 Novi zahtjev za POSLO ONE!

Ime / Firma: ${name || 'Nije uneseno'}
Email: ${email || 'Nije unesen'}
Telefon: ${phone || 'Nije unesen'}
Izabrani paket: ${selectedPackage || 'Nije izabran'}
Poruka: ${message || 'Nema poruke'}`;

    const telegramUrl = `https://api.telegram.org/bot${token}/sendMessage`;

    const started = Date.now();
    const hasEmail = typeof email === 'string' && email.trim() !== '';

    // Telegram (s rokom od 8 s) i spremanje kontakta idu istovremeno, ne jedno za drugim.
    const telegramTask = (async () => {
      const telegramResponse = await fetch(telegramUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: telegramMessage }),
        signal: AbortSignal.timeout(8000),
      });
      const telegramData = await telegramResponse.json();
      if (!telegramData.ok) throw new Error(telegramData.description || 'Nepoznata greška');
    })();

    // Upit ulazi u marketing kontakte (osnov: sam poslao upit). Greška ovdje ne smije srušiti formu.
    const leadTask = (async () => {
      const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (sbUrl && sbKey && email) {
        const admin = createClient(sbUrl, sbKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
        await captureLead(admin, { email, name, phone, message, pkg: selectedPackage });
      }
    })();

    const [telegramResult, leadResult] = await Promise.allSettled([telegramTask, leadTask]);
    if (leadResult.status === 'rejected') console.error('Marketing: upit nije spremljen', leadResult.reason);
    if (telegramResult.status === 'rejected') {
      console.error('Telegram nije uspio:', telegramResult.reason);
      // Bez Telegrama i bez e-maila upit bi se izgubio: tada javljamo grešku da korisnik pokuša ponovo.
      if (!hasEmail) {
        return NextResponse.json({ success: false, error: 'Slanje trenutno nije uspjelo. Pokušajte ponovo.' }, { status: 502 });
      }
    }
    console.log('send-lead: odgovor za', Date.now() - started, 'ms');

    // 2. E-mail potvrde (klijentu i nama) šalje se nakon odgovora, da korisnik ne čeka.
    if (hasEmail) after(async () => {
      try {
        const emailResult = await resend.emails.send({
          from: 'POSLO ONE <info@poslo.one>',
          to: [email, 'caticharun126@gmail.com'],
          subject: 'Uspješno poslan zahtjev – POSLO ONE',
          html: `
            <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #030712; color: #fff;">
              
              <h2 style="color: #3b82f6; margin-top: 0;">
                Pozdrav ${escapeHtml(String(name || 'korisniče'))},
              </h2>

              <p>
                Hvala ti na povjerenju! Uspješno smo primili tvoj zahtjev za
                <strong>POSLO ONE</strong>.
              </p>

              <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #3b82f6;">
                
                <p style="margin: 5px 0;">
                  <strong>Izabrani paket:</strong>
                  ${escapeHtml(String(selectedPackage || 'Nije izabran'))}
                </p>

                <p style="margin: 5px 0;">
                  <strong>Poruka:</strong>
                  ${escapeHtml(String(message || 'Nema dodatne poruke'))}
                </p>

              </div>

              <p>
                Vaš zahtjev je uspješno zaprimljen. Uskoro će vam se javiti
                neko iz <strong>POSLO ONE</strong> tima.
              </p>

              <p style="margin-top: 30px; font-size: 14px; color: #9ca3af;">
                S poštovanjem,<br>
                <strong>POSLO ONE Tim</strong>
              </p>

            </div>
          `,
        });

        console.log('Resend Email Success:', emailResult.data?.id ?? emailResult.error);
      } catch (emailError: any) {
        console.error('Greška pri slanju emaila:', emailError);
      }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('API Catch Error:', error);

    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Greška pri obradi zahtjeva.',
      },
      { status: 500 }
    );
  }
}