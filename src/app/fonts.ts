import localFont from 'next/font/local';

/**
 * Self-hosted type, built by scripts/build_fonts.py.
 *
 * Why not the Google Fonts CSS API: it was asked for the upright Bodoni only,
 * so every italic on the site was a slanted roman faked by the browser, and
 * the optical-size axis never shipped — the 200 px name was set in the 11 pt
 * text cut. Here the roman AND the true italic carry the whole `opsz` range
 * (6–96); `font-optical-sizing: auto` picks the cut from the rendered size, so
 * hairlines get finer as type gets larger, as a Didone should.
 *
 * `next/font/local` also preloads the files and generates a metric-matched
 * fallback face (size-adjust / ascent-override), so the swap moves nothing
 * and ScrollTrigger measures its pins on the final layout.
 */
export const bodoni = localFont({
  src: [
    { path: '../fonts/BodoniModa-opsz.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/BodoniModa-Italic-opsz.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-bodoni',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
  // next/font writes these names unquoted: a family with a digit in it
  // (« Bodoni 72 ») would invalidate the whole font-family declaration.
  fallback: ['Didot', 'Georgia', 'serif'],
});

export const interTight = localFont({
  src: '../fonts/InterTight-wght.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-inter-tight',
  display: 'swap',
  adjustFontFallback: 'Arial',
  fallback: ['Helvetica Neue', 'Helvetica', 'system-ui', 'sans-serif'],
});

/** Handwritten margin notes: first used deep in the notebook, never preloaded. */
export const kalam = localFont({
  src: '../fonts/Kalam-Regular.woff2',
  weight: '400',
  style: 'normal',
  variable: '--font-kalam',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  fallback: ['Segoe Print', 'Bradley Hand', 'cursive'],
});

export const fontVariables = `${bodoni.variable} ${interTight.variable} ${kalam.variable}`;

/**
 * Hangul stays on the Google CDN, and only for the Korean locale: its
 * unicode-range slices let the browser fetch just the syllables on the page.
 */
export const KOREAN_FONT_CSS =
  'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500&display=swap';
