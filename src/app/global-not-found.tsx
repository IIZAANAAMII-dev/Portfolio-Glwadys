import type { Metadata } from 'next';

import { fontVariables } from './fonts';

import '@/styles/tokens.css';
import '@/styles/base.css';
import styles from './global-not-found.module.css';

/* Le titre d'onglet reste neutre : la page sert les trois langues. */
export const metadata: Metadata = {
  title: '404 — Glwadys Dalleau',
};

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
/* L'export statique sert des dossiers : ses URL finissent par une barre. */
const slash = process.env.GITHUB_PAGES === 'true' ? '/' : '';
const home = (locale: string) => `${base}/${locale}${slash}`;

/**
 * Cette page est servie pour toute URL inconnue, hors de la route `[locale]` :
 * la langue se lit donc côté client, avant le premier rendu — préfixe de
 * l'URL demandée, sinon langue du navigateur, sinon français.
 *
 * L'export statique n'a pas de redirection serveur : sa racine arrive ici et
 * repart aussitôt vers l'accueil de la langue retenue.
 */
const rootRedirect = slash ? `if(!seg){location.replace('${base}/'+l+'/');return}` : '';
const pickLocale = `(function(){try{var d=document.documentElement,skip=${
  base.split('/').filter(Boolean).length
},seg=location.pathname.split('/').filter(Boolean)[skip],nav=(navigator.language||'').slice(0,2).toLowerCase(),ok={fr:'fr-FR',en:'en',ko:'ko-KR'},l=ok[seg]?seg:ok[nav]?nav:'fr';${rootRedirect}d.dataset.locale=l;d.lang=ok[l];}catch(e){}})();`;

const copy = [
  {
    locale: 'fr',
    lang: 'fr-FR',
    title: 'Hors cadre',
    note: "Cette page n'existe pas, ou n'existe plus.",
    back: 'Revenir au portfolio',
  },
  {
    locale: 'en',
    lang: 'en',
    title: 'Out of frame',
    note: 'This page does not exist, or no longer does.',
    back: 'Back to the portfolio',
  },
  {
    locale: 'ko',
    lang: 'ko-KR',
    title: '프레임 밖',
    note: '존재하지 않거나 사라진 페이지입니다.',
    back: '포트폴리오로 돌아가기',
  },
] as const;

export default function GlobalNotFound() {
  return (
    <html lang="fr-FR" data-locale="fr" className={fontVariables} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: pickLocale }} />
        <main className={styles.frame}>
          <div className={styles.sheet}>
            <span className={styles.fold} aria-hidden="true" />
            <span className={`${styles.mark} ${styles.markTl}`} aria-hidden="true" />
            <span className={`${styles.mark} ${styles.markBl}`} aria-hidden="true" />
            <span className={`${styles.mark} ${styles.markBr}`} aria-hidden="true" />

            <div className={styles.layout}>
              <p className={`${styles.top} micro`}>
                <span>N° 404</span>
                <span>Portfolio 2026</span>
              </p>

              <div className={styles.stage}>
                <div className={styles.plate}>
                  {/* Le cadre vide : la photo qui n'est pas là. */}
                  <span className={styles.void} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>

                  <h1 className={styles.masthead}>
                    <span className={styles.given}>
                      {copy.map((c) => (
                        <span key={c.locale} lang={c.lang} data-l={c.locale}>
                          {c.title}
                        </span>
                      ))}
                    </span>
                    <span className={styles.numeral}>404</span>
                  </h1>
                </div>
              </div>

              <span className={styles.rules} aria-hidden="true">
                <i />
                <i />
              </span>

              <div className={styles.foot}>
                {copy.map((c) => (
                  <p key={c.locale} className={styles.note} lang={c.lang} data-l={c.locale}>
                    {c.note}
                  </p>
                ))}
                {copy.map((c) => (
                  <a
                    key={c.locale}
                    className={`${styles.back} micro`}
                    href={home(c.locale)}
                    lang={c.lang}
                    data-l={c.locale}
                  >
                    <span className={styles.backLabel}>{c.back}</span>
                    <span className={styles.backArrow} aria-hidden="true">
                      ↗
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
