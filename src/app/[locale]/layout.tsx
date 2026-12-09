import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getContent } from '@/content';
import { htmlLang, isLocale, locales, type Locale } from '@/content/locales';
import { CustomCursor } from '@/shell/CustomCursor';
import { Grain } from '@/shell/Grain';
import { SmoothScroll } from '@/shell/SmoothScroll';

import { fontVariables, KOREAN_FONT_CSS } from '../fonts';

import '@/styles/tokens.css';
import '@/styles/base.css';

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
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: `${base}/${locale}/`,
      languages: Object.fromEntries(locales.map((l) => [htmlLang[l], `${base}/${l}/`])),
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      locale: htmlLang[locale],
      type: 'website',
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

  return (
    <html lang={htmlLang[typed]} className={fontVariables} suppressHydrationWarning>
      {typed === 'ko' && (
        <head>
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link rel="stylesheet" href={KOREAN_FONT_CSS} />
        </head>
      )}
      <body data-locale={typed} suppressHydrationWarning>
        <a className="skip-link" href="#main">
          {content.a11y.skipToContent}
        </a>
        <SmoothScroll>
          <main id="main">{children}</main>
        </SmoothScroll>
        <Grain />
        <CustomCursor />
      </body>
    </html>
  );
}
