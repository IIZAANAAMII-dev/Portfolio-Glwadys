import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getContent } from '@/content';
import { htmlLang, isLocale, locales, type Locale } from '@/content/locales';
import { localePath, shareImage, siteOrigin } from '@/lib/site';
import { ActCut } from '@/shell/ActCut';
import { BottomNav } from '@/shell/BottomNav';
import { CustomCursor } from '@/shell/CustomCursor';
import { SmoothScroll } from '@/shell/SmoothScroll';

import { fontVariables, KOREAN_FONT_CSS } from '../fonts';

import '@/styles/tokens.css';
import '@/styles/base.css';
import '../transitions.css';

/**
 * Exécuté pendant le parsing, avant la première peinture.
 * - La restauration du scroll est reprise au navigateur : il replacerait la
 *   page avant que les films aient leur hauteur (voir `ActCut`).
 * - Un lien profond vers un acte démarre obturateur fermé, carton de l'acte
 *   affiché : on ne voit jamais le haut de page avant le saut.
 */
const BOOT_SCRIPT =
  "(function(){try{history.scrollRestoration='manual';" +
  'var m=/^#(act-(?!opening$)[\\w-]+)$/.exec(location.hash);' +
  "if(m){var d=document.documentElement;d.setAttribute('data-cut','boot');d.setAttribute('data-cut-act',m[1])}" +
  '}catch(e){}})()';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // La capsule de navigation lit `env(safe-area-inset-bottom)` : sans `cover`,
  // cette valeur reste nulle sur les téléphones à encoche.
  viewportFit: 'cover',
  // Encre du film d'ouverture : la barre du navigateur prolonge le premier plan.
  themeColor: '#0b0908',
};

/** Open Graph attend langue et territoire (`fr_FR`), pas une balise BCP 47. */
const OG_LOCALE: Record<Locale, string> = { fr: 'fr_FR', en: 'en_US', ko: 'ko_KR' };
const ogLocale = (l: Locale) => OG_LOCALE[l];

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/* Hors de ces trois langues, la route n'existe pas : l'URL part directement
   sur la page « introuvable » (global-not-found) au lieu du 404 par défaut. */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const { meta } = getContent(locale);
  const image = {
    url: shareImage.path,
    width: shareImage.width,
    height: shareImage.height,
    alt: meta.title,
  };
  return {
    metadataBase: siteOrigin(),
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: localePath(locale),
      languages: {
        ...Object.fromEntries(locales.map((l) => [htmlLang[l], localePath(l)])),
        'x-default': localePath('fr'),
      },
    },
    openGraph: {
      type: 'website',
      url: localePath(locale),
      siteName: 'Glwadys Dalleau',
      title: meta.title,
      description: meta.description,
      locale: ogLocale(locale),
      alternateLocale: locales.filter((l) => l !== locale).map(ogLocale),
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.title,
      description: meta.description,
      images: [image],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const typed: Locale = locale;
  const content = getContent(typed);
  // Les neuf actes, dans l'ordre et avec les intitulés de la navigation.
  const actNames = [
    content.nav.home,
    content.social.heading,
    content.phone.heading,
    content.immersion.heading,
    content.process.heading,
    content.work.heading,
    content.journey.heading,
    content.expertise.heading,
    content.contact.heading,
  ];

  return (
    // `suppressHydrationWarning` : le script ci-dessous pose `data-cut` et
    // `data-cut-act` sur <html> avant l'hydratation, React doit garder le DOM tel quel.
    <html lang={htmlLang[typed]} className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        {typed === 'ko' && (
          <>
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link rel="stylesheet" href={KOREAN_FONT_CSS} />
          </>
        )}
      </head>
      <body data-locale={typed} suppressHydrationWarning>
        <a className="skip-link" href="#main">
          {content.a11y.skipToContent}
        </a>
        {/* Avant le contenu : le navigateur peint au fil du parsing, l'obturateur
            d'un lien profond doit exister avant le premier acte. */}
        <ActCut names={actNames} />
        {/* La navigation précède le contenu dans l'ordre du document : au clavier,
            elle vient juste après le lien d'évitement, pas après le contact. */}
        <BottomNav
          content={content}
          locale={typed}
          languageHrefs={{ fr: localePath('fr'), en: localePath('en'), ko: localePath('ko') }}
        />
        <SmoothScroll>
          <main id="main">{children}</main>
        </SmoothScroll>
        <CustomCursor />
      </body>
    </html>
  );
}
