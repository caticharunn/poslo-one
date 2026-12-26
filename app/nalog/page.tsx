'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';
import { PromoGetApp } from '../../components/promo/Promo';

// Nalog je samo u aplikaciji. Ova adresa ostaje jer na nju vode linkovi iz e-maila (potvrda naloga)
// i Google prijava za admin panel. Skripta u <head> (layout) i dalje vraća korisnika u Android aplikaciju (?app=1).
// Rezultat linka iz e-maila stoji iza # u adresi; čita se prije Supabasea jer ga on ukloni.
const LINK = typeof window === 'undefined' ? undefined
  : /[#&]type=(signup|email_change)\b/.test(window.location.hash) ? 'confirmed' as const
    : /[#&]error_code=/.test(window.location.hash) ? 'expired' as const : undefined;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

const ADMIN_EMAIL = 'caticharun126@gmail.com';

export default function NalogPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session?.user.email?.toLowerCase() === ADMIN_EMAIL) {
        const next = new URLSearchParams(window.location.search).get('next');
        router.replace(next?.startsWith('/master-panel') ? next : '/master-panel');
        return;
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [router]);

  return ready ? <PromoGetApp link={LINK} /> : null;
}
