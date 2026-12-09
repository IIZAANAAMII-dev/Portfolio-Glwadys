import type { Locale } from '@/content/locales';

/**
 * Adresse publique du portfolio : URL canonique, aperçus de partage, sitemap.
 *
 * Ordre de priorité :
 * 1. `NEXT_PUBLIC_SITE_URL`, pour un export statique hébergé ailleurs ;
 * 2. le domaine de production que Vercel expose pendant le build ;
 * 3. l'adresse publique de l'hébergement visé (Vercel, ou GitHub Pages pour
 *    l'export statique), pour qu'un build local ne publie jamais de lien
 *    vers `localhost`.
 */
const PRODUCTION =
  process.env.GITHUB_PAGES === 'true'
    ? 'https://iizaanaamii-dev.github.io'
    : 'https://glwadys-portfolio.vercel.app';

export function siteOrigin(): URL {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL, vercel ? `https://${vercel}` : undefined];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return new URL(candidate);
    } catch {
      /* valeur mal formée : on passe à la suivante */
    }
  }
  return new URL(PRODUCTION);
}

/** Préfixe de l'export GitHub Pages ; vide sur Vercel. */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** L'export statique sert des dossiers (`/fr/`), Vercel des routes (`/fr`). */
const trailing = process.env.GITHUB_PAGES === 'true' ? '/' : '';

/** Chemin d'une langue, relatif à l'origine. */
export function localePath(locale: Locale): string {
  return `${basePath}/${locale}${trailing}`;
}

/** URL absolue d'une langue. */
export function localeUrl(locale: Locale): string {
  return new URL(localePath(locale), siteOrigin()).toString();
}

/** Image de partage (1200 × 630), servie depuis `public/og`. */
export const shareImage = {
  path: `${basePath}/og/portfolio-2026.jpg`,
  width: 1200,
  height: 630,
} as const;
