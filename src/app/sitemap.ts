import type { MetadataRoute } from 'next';

import { htmlLang, locales } from '@/content/locales';
import { localeUrl } from '@/lib/site';

// Fichier figé au build : requis par l'export statique (GitHub Pages).
export const dynamic = 'force-static';

/** Une entrée par langue, chacune reliée à ses deux traductions. */
export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(locales.map((l) => [htmlLang[l], localeUrl(l)]));
  return locales.map((locale) => ({
    url: localeUrl(locale),
    changeFrequency: 'monthly',
    priority: locale === 'fr' ? 1 : 0.8,
    alternates: { languages },
  }));
}
