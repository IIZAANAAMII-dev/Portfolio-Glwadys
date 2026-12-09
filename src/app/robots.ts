import type { MetadataRoute } from 'next';

import { basePath, siteOrigin } from '@/lib/site';

// Fichier figé au build : requis par l'export statique (GitHub Pages).
export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: new URL(`${basePath}/sitemap.xml`, siteOrigin()).toString(),
  };
}
