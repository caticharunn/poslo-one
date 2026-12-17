import type { MetadataRoute } from 'next';
import { getCatalogBusinesses, HIDDEN_SLUGS } from '../utils/catalogData';

const SITE = 'https://poslo.one';

// Osvježava se svakih sat vremena: promotivne stranice + stranica svake aktivne firme (preuzimanje aplikacije).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed = ['', '/za-firme', '/o-nama', '/faq', '/registracija', '/uslovi', '/privatnost', '/kolacici', '/brisanje-naloga', '/povrat-novca'].map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: path === '' ? ('daily' as const) : ('monthly' as const),
    priority: path === '' ? 1 : path === '/za-firme' ? 0.8 : 0.5,
  }));
  const businesses = ((await getCatalogBusinesses()) || []).filter((b) => !HIDDEN_SLUGS.has(b.slug));
  return [
    ...fixed,
    ...businesses.map((b) => ({ url: `${SITE}/katalog/${b.slug}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.7 })),
  ];
}
