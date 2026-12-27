import { createClient } from '@supabase/supabase-js';
import { PARTNER_LOGOS } from './partnerLogos';
import { categoryOf } from './catalog';
import { retryFetch } from './supabaseRetryFetch';

export type CatalogBusiness = { slug: string; name: string; city: string; category: string; logo_url: string; rating?: number; reviews?: number; certified?: boolean; sponsored?: boolean; inquiry?: boolean };

// Javni katalog: samo aktivne firme s bar jednom uslugom i samo podaci koji su ionako javni.
// Koriste ga i API (/api/catalog) i stranica /katalog (na serveru, pa se stranica odmah prikaže cijela).
// Firme koje rade, ali se ne prikazuju u katalogu, pretrazi ni sitemapu (npr. probna firma za Googleov pregled aplikacije).
// Test firme (Google i Apple pregled, testovi plaćanja): ostaju u bazi za buduće preglede, ali se ne prikazuju klijentima.
export const HIDDEN_SLUGS = new Set(['demo-salon', 'demo-google-pregled', 'autosjaj-mostar-demo', 'moj-biznis', 'paypal']);
// Demo firme koje se privremeno vide u katalogu (npr. dok Apple pregleda aplikaciju), ali ne idu u pretragu ni sitemapu.
export const CATALOG_VISIBLE_DEMO = new Set<string>([]); // Apple je odobrio aplikaciju 11.12.2026: AutoSjaj više nije u katalogu (prijava za demo ostaje).

export async function getCatalogBusinesses(): Promise<CatalogBusiness[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const [{ data, error }, { data: services, error: servicesError }, reviews, cert, sponsor] = await Promise.all([
    admin.from('businesses').select('id, slug, name, category, city, logo_url, created_at').eq('status', 'active').neq('is_active', false).order('created_at', { ascending: true }),
    admin.from('services').select('business_id, price_on_request'),
    // Ocjene iz recenzija (ako tabela nije dostupna, katalog radi i bez njih).
    admin.from('business_reviews').select('business_id, rating').neq('status', 'hidden').limit(10000),
    // Certificirani partneri (plaćeni sponzori); ako kolona još ne postoji, niko nije certificiran.
    admin.from('businesses').select('id').eq('certified', true),
    // Sponzori djelatnosti (plaćeno mjesto do datuma); ako kolona još ne postoji, nema sponzora.
    admin.from('businesses').select('id').gt('sponsored_until', new Date().toISOString()),
  ]);
  const certified = new Set(cert.error ? [] : (cert.data || []).map((c) => c.id));
  const sponsored = new Set(sponsor.error ? [] : (sponsor.data || []).map((c) => c.id));
  if (error || servicesError) {
    // Bez usluga bi se svaka firma sakrila iz kataloga, pa je to ista greška kao i bez firmi.
    console.error('Katalog nije učitan:', error || servicesError);
    return null;
  }
  const withServices = new Set((services || []).map((s) => s.business_id));
  // Firme kojima su sve usluge "na upit" (aplikacija tada piše "Pošalji upit" umjesto "Zakaži").
  const bookable = new Set((services || []).filter((s) => s.price_on_request !== true).map((s) => s.business_id));
  const stars = new Map<string, { sum: number; n: number }>();
  for (const r of reviews.error ? [] : reviews.data || []) {
    const cur = stars.get(r.business_id) || { sum: 0, n: 0 };
    cur.sum += Number(r.rating) || 0;
    cur.n += 1;
    stars.set(r.business_id, cur);
  }
  return (data || [])
    .filter((b) => b.slug && b.name && withServices.has(b.id) && (!HIDDEN_SLUGS.has(b.slug) || CATALOG_VISIBLE_DEMO.has(b.slug)))
    .map((b) => ({
      slug: b.slug,
      name: b.name,
      city: b.city || '',
      category: categoryOf(b.category),
      logo_url: b.logo_url || PARTNER_LOGOS[b.slug] || '',
      ...(certified.has(b.id) ? { certified: true } : {}),
      ...(bookable.has(b.id) ? {} : { inquiry: true }),
      ...(sponsored.has(b.id) ? { sponsored: true } : {}),
      ...(stars.get(b.id) ? { rating: Math.round((stars.get(b.id)!.sum / stars.get(b.id)!.n) * 10) / 10, reviews: stars.get(b.id)!.n } : {}),
    }));
}
