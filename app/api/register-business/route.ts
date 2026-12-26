import { createClient } from '@supabase/supabase-js';
import { checkRateLimit, clientIp } from '../../../utils/rateLimit';
import { NextRequest, NextResponse } from 'next/server';
import { buildSlug, parseRegistration } from '../../../utils/registration';
import { retryFetch } from '../../../utils/supabaseRetryFetch';
import { sendWelcomeEmail } from '../../../utils/billingReminders';

// Serverska registracija biznisa. Zamjenjuje direktan upis iz browsera:
// - firma je aktivna odmah (30 dana besplatno, Pro); administrator je može isključiti u master panelu,
// - profil se veže samo za biznis koji je upravo kreiran ovdje (klijent business_id ne šalje),
// - nalog koji već postoji nikad ne dobija novi profil/biznis.
export async function POST(request: NextRequest) {

  {
    const rl = checkRateLimit('register-business:' + clientIp(request), 5, 3600000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Previše pokušaja registracije. Pokušajte kasnije.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } });
    }
  }  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return NextResponse.json({ error: 'Registracija trenutno nije dostupna.' }, { status: 503 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = parseRegistration(rawBody);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;
  // Ko je preporučio (slug firme iz linka /registracija?ref=...). Samo bezopasni znakovi.
  const rawRef = rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>).ref : undefined;
  const referredBy = typeof rawRef === 'string' && /^[a-z0-9-]{1,80}$/.test(rawRef) ? rawRef : null;

  const options = { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } };
  const authClient = createClient(supabaseUrl, anonKey, options);
  const admin = createClient(supabaseUrl, serviceRoleKey, options);

  // signUp (a ne admin.createUser) zadržava postojeće ponašanje potvrde emaila iz Supabase postavki.
  // Link iz e-maila za potvrdu vodi na poslo.one (ne na adresu iz Supabase postavki).
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');
  const startedAt = Date.now();
  const signUp = await authClient.auth.signUp({
    email: input.email,
    password: input.password,
    options: { emailRedirectTo: `${siteUrl}/nalog` },
  });
  const EXISTS_MSG = 'Ovaj e-mail već ima nalog, ali lozinka se ne poklapa. Upišite lozinku tog naloga (ili je obnovite preko „Zaboravili ste lozinku?” na stranici Prijava).';
  const GOOGLE_MSG = 'Ovaj e-mail je nalog prijavljen preko Googlea. Otvorite aplikaciju POSLO ONE, pa na „Registrujte svoj biznis” izaberite „Nastavi s Googleom”. Lozinka tada ne treba.';
  const APPLE_MSG = 'Ovaj e-mail je nalog prijavljen preko Applea. Otvorite aplikaciju POSLO ONE, pa na „Registrujte svoj biznis” izaberite prijavu preko Applea. Lozinka tada ne treba.';
  const UNCONFIRMED_MSG = 'Ovaj e-mail već ima nalog koji još nije potvrđen. Otvorite link iz e-maila za potvrdu, pa se prijavite.';
  const exists = signUp.error
    ? /already registered|already been registered|already exists/i.test(signUp.error.message || '')
    : !signUp.data.user || !signUp.data.user.identities || signUp.data.user.identities.length === 0;
  // Postojeći nalog (npr. klijent koji je ranije zakazivao): s njegovom lozinkom firma se veže na isti nalog (user_id ostaje isti).
  let existingAccount = false;
  let signedIn = false;
  let user = signUp.data.user;
  let session = signUp.data.session;
  if (exists) {
    // Nalog bez lozinke (npr. prijava preko Googlea): dovoljno je da je korisnik već prijavljen tim nalogom (Bearer token).
    const bearer = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const viaToken = bearer ? await admin.auth.getUser(bearer) : null;
    const tokenUser = viaToken?.data.user && String(viaToken.data.user.email || '').toLowerCase() === input.email.toLowerCase() ? viaToken.data.user : null;
    const login = tokenUser
      ? { error: null, data: { user: tokenUser, session: null } }
      : await authClient.auth.signInWithPassword({ email: input.email, password: input.password });
    if (login.error || !login.data.user) {
      const notConfirmed = /confirm/i.test(login.error?.message || '');
      // Nalog napravljen preko Googlea nema lozinku: umjesto "lozinka se ne poklapa" uputi ga u aplikaciju.
      if (!notConfirmed) {
        const { data: owner } = await admin.from('profiles').select('id').ilike('email', input.email).maybeSingle();
        const found = owner?.id ? await admin.auth.admin.getUserById(owner.id) : null;
        const providers = (found?.data.user?.app_metadata?.providers as string[] | undefined) || [];
        if (providers.includes('google') && !providers.includes('email')) {
          return NextResponse.json({ error: GOOGLE_MSG }, { status: 409 });
        }
        if (providers.includes('apple') && !providers.includes('email')) {
          return NextResponse.json({ error: APPLE_MSG }, { status: 409 });
        }
      }
      return NextResponse.json({ error: notConfirmed ? UNCONFIRMED_MSG : EXISTS_MSG }, { status: 409 });
    }
    const { data: prof } = await admin.from('profiles').select('business_id').eq('id', login.data.user.id).maybeSingle();
    if (prof?.business_id) return NextResponse.json({ error: 'Ovaj nalog već ima firmu. Prijavite se na stranici Prijava.' }, { status: 409 });
    existingAccount = true;
    user = login.data.user;
    session = login.data.session;
    signedIn = Boolean(tokenUser); // već prijavljen; potvrda e-maila ne treba
  } else if (signUp.error) {
    const m = signUp.error.message || '';
    const error = /password/i.test(m)
        ? 'Lozinka mora imati najmanje 6 znakova.'
        : /rate limit|too many|security purposes/i.test(m)
          ? 'Previše pokušaja. Sačekajte minut pa pokušajte ponovo.'
          : 'Nalog nije moguće kreirati. Provjerite podatke ili pokušajte ponovo.';
    return NextResponse.json({ error }, { status: 400 });
  }
  if (!user) return NextResponse.json({ error: 'Nalog nije moguće kreirati. Pokušajte ponovo.' }, { status: 500 });
  if (!existingAccount) {
    // Kad je potvrda e-maila uključena, signUp za ranije napravljen a nepotvrđen nalog vrati taj isti nalog.
    // Takav nalog se ne smije ni prepisati novom firmom ni obrisati pri grešci ispod.
    const { data: prof, error: profError } = await admin.from('profiles').select('business_id').eq('id', user.id).maybeSingle();
    if (profError) return NextResponse.json({ error: 'Registracija nije uspjela. Pokušajte ponovo.' }, { status: 500 });
    if (prof?.business_id || (!session && Date.parse(user.created_at) < startedAt - 3000)) {
      return NextResponse.json({ error: UNCONFIRMED_MSG }, { status: 409 });
    }
  }

  let businessId: string | null = null;
  try {
    for (let attempt = 0; attempt < 20 && !businessId; attempt += 1) {
      const { data, error } = await admin
        .from('businesses')
        .insert({
          name: input.businessName,
          slug: buildSlug(input.businessName, attempt),
          category: input.category,
          city: input.city,
          phone: input.phone,
          owner_email: input.email,
          status: 'active',
          plan: 'pro',
          referred_by: referredBy,
        })
        .select('id')
        .single();
      if (!error && data) businessId = data.id;
      else if (error?.code !== '23505') throw error; // 23505 = slug zauzet, pokušaj ponovo
    }
    if (!businessId) throw new Error('slug');

    const { error: profileError } = await admin.from('profiles').upsert({
      id: user.id,
      email: input.email,
      name: input.ownerName,
      business_id: businessId,
      must_change_password: false,
    }, { onConflict: 'id' });
    if (profileError) throw profileError;

    // Obavijest vlasniku platforme (Telegram), ne blokira registraciju.
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (token && chatId) {
      const text = `Nova firma na POSLO ONE\n${input.businessName} (${input.city || '-'})\n${input.email}${input.phone ? ` · ${input.phone}` : ''}${referredBy ? `\nPreporuka: ${referredBy}` : ''}`;
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: AbortSignal.timeout(5000), // spor Telegram ne smije zadržati registraciju
      }).catch(() => undefined);
    }

    // Dobrodošlica s uputstvom za uplatu (greška se samo zapiše, registracija je već uspjela).
    await sendWelcomeEmail(admin, businessId, input.businessName, input.email);

    return NextResponse.json({ success: true, needsEmailConfirmation: !session && !signedIn, existingAccount });
  } catch (error) {
    console.error('Registracija biznisa nije uspjela:', error);
    // Čišćenje: bez siročadi (nalog bez profila / biznis bez vlasnika).
    if (businessId) await admin.from('businesses').delete().eq('id', businessId);
    if (!existingAccount) await admin.auth.admin.deleteUser(user.id); // postojeći nalog se nikad ne briše
    return NextResponse.json({ error: 'Registracija nije uspjela. Pokušajte ponovo.' }, { status: 500 });
  }
}
