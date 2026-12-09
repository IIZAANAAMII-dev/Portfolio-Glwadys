# Architecture technique

Comment le site est construit, servi et hébergé. Le mouvement est décrit dans
[`motion-system.md`](motion-system.md), les visuels dans [`asset-manifest.md`](asset-manifest.md).

## 1. Pile

| Rôle | Paquet | Version |
| --- | --- | --- |
| Framework | `next` (App Router) | 16.3.0 |
| UI | `react`, `react-dom` | 19.2.8 |
| Langage | `typescript` (strict, `noUncheckedIndexedAccess`) | 6.0.3 |
| Animation | `gsap` (ScrollTrigger, SplitText) | 3.15.0 |
| Hook GSAP | `@gsap/react` (`useGSAP`) | 2.1.2 |
| Défilement | `lenis` | 1.3.26 |
| Qualité | `eslint` 9.39.5, `eslint-config-next` 16.3.0 (core-web-vitals + typescript) | — |
| QA visuelle | `playwright` | ^1.62.1 |

Les dépendances sont épinglées exactement, sauf Playwright. Pas de Tailwind : CSS Modules par
composant, tokens dans `src/styles/tokens.css`, primitives dans `src/styles/base.css`. Le site est
piloté par des variables CSS que GSAP anime (`--slit` de l'obturateur, `--o-ap-*` de l'ouverture) et
par des compositions réglées à la main. Pas de bibliothèque i18n : un dictionnaire typé suffit à une
page unique en trois langues.

Next 16.3 a des changements cassants par rapport aux versions précédentes : avant de toucher une API
Next, lire le guide correspondant dans `node_modules/next/dist/docs/`. Ce qui concerne ce dépôt :
`params` est une `Promise` (layout, page, `generateMetadata`) ; `next/image` prend `preload` (qui
remplace `priority`, déprécié) ; la page introuvable globale demande `experimental.globalNotFound`.

## 2. Arborescence

```text
src/app/[locale]/layout.tsx   racine HTML d'une langue : métadonnées, script de démarrage, coquille
src/app/[locale]/page.tsx     les actes, dans l'ordre du film
src/app/global-not-found.tsx  page « introuvable » de toute URL inconnue
src/app/sitemap.ts, robots.ts fichiers de métadonnées figés au build
src/app/icon.svg, apple-icon.png
src/app/fonts.ts              polices locales (next/font/local)
src/app/transitions.css       fondu entre documents au changement de langue
src/acts/<Acte>/              un dossier par acte : index.tsx + module CSS (+ cadres clonés)
src/shell/                    SmoothScroll, ActCut, BottomNav, CustomCursor, magnetic, RollText
src/ui/                       Media, NotebookFrame
src/content/                  index.ts (textes), locales.ts, media.ts (catalogue des visuels)
src/lib/                      gsap, motion, scrub, scrollControl, scrollKeys, acts, site,
                              visualQa, visualQaMath, useReducedMotion
src/styles/                   tokens.css, base.css
src/fonts/                    WOFF2 et licences OFL
public/media/series/          photographies, par univers
public/og/                    image de partage
scripts/                      qa.mjs, build_fonts.py
```

## 3. Routes

- La racine HTML est `src/app/[locale]/layout.tsx` : pas de layout au-dessus du segment `[locale]`.
  `generateStaticParams()` rend `fr`, `en`, `ko` et `dynamicParams = false` : toute autre valeur
  du segment n'existe pas et part sur la page introuvable.
- `src/app/[locale]/page.tsx` enveloppe chaque acte dans son ancre (`#act-scroll-story`,
  `#act-process`, `#act-journey-scene`, `#act-expertise`) ; les projets reçoivent un repère d'arrivée
  (`[data-act-land="act-work"]`) pour que la coupe se pose sur le cadre « Sélection ». Les autres
  ancres (`act-opening` … `act-contact`) sont posées dans les actes.
- `/` : redirection non permanente vers `/fr` (`redirects()` de `next.config.mjs`), sauf en export
  statique (§9).
- `src/app/global-not-found.tsx` (activé par `experimental.globalNotFound: true`) sert toute URL
  inconnue : avec un segment racine dynamique, c'est la seule convention qui donne une vraie page
  introuvable. Il importe `tokens.css`, `base.css` et les polices, titre l'onglet
  « 404 — Glwadys Dalleau », et choisit la langue côté client avant la première peinture : segment
  de l'URL, sinon langue du navigateur, sinon français. Page « Hors cadre » / « Out of frame » /
  « 프레임 밖 », N° 404, cadre vide et viseur, lien de retour vers l'accueil de la langue.
- Ordre de rendu du layout : lien d'évitement (`#main`), `ActCut` (avant le contenu, pour exister
  dès la première peinture), `BottomNav` (au clavier, la capsule vient juste après le lien
  d'évitement), `SmoothScroll` > `main#main`, `CustomCursor`. `<html>` et
  `<body>` portent `suppressHydrationWarning` : le script de démarrage y pose des attributs avant
  l'hydratation. `body[data-locale]` porte la langue.

## 4. Métadonnées et partage

- `viewport` : `width=device-width`, `initialScale: 1`, `viewportFit: 'cover'` (la capsule lit
  `env(safe-area-inset-bottom)`), `themeColor: '#0b0908'` (l'encre du film d'ouverture).
- `generateMetadata()` dans le layout : `metadataBase: siteOrigin()`, titre et description de
  `content.meta`, `alternates.canonical` = chemin de la langue, `alternates.languages` indexé par
  `lang` HTML (`fr-FR`, `en`, `ko-KR`) plus `x-default` → `/fr`, Open Graph (`website`,
  `siteName: 'Glwadys Dalleau'`, `locale` `fr_FR` / `en_US` / `ko_KR` et `alternateLocale`),
  Twitter `summary_large_image`.
- Image de partage : `public/og/portfolio-2026.jpg`, 1200 × 630, texte alternatif = titre de la page.
- `src/lib/site.ts` :
  - `siteOrigin()` : `NEXT_PUBLIC_SITE_URL`, sinon `https://` + `VERCEL_PROJECT_PRODUCTION_URL`
    (fourni par Vercel au build), sinon l'adresse de production codée dans le fichier
    (`https://glwadys-portfolio.vercel.app`, ou l'hôte GitHub Pages quand `GITHUB_PAGES=true`). Un
    build local ne publie jamais de lien vers `localhost`.
  - `basePath` = `NEXT_PUBLIC_BASE_PATH` ; `localePath()` ajoute la barre finale en export ;
    `localeUrl()` rend l'URL absolue ; `shareImage` décrit l'image de partage.
  - Les liens de langue de la capsule sont calculés par le layout avec `localePath()` et passés à
    `BottomNav` (`languageHrefs`) : `/en` sur Vercel, `/Portfolio-Glwadys/en/` en export, sans
    détour par une redirection. `process.env.GITHUB_PAGES` n'existe pas côté client.
- `src/app/sitemap.ts` : une entrée par langue (`changeFrequency: 'monthly'`, priorité 1 pour
  `defaultLocale`, 0,8 sinon), chacune reliée à ses traductions. `src/app/robots.ts` : tout est autorisé, lien vers
  le sitemap. Les deux exportent `dynamic = 'force-static'`, requis par l'export statique.
- Icônes : `src/app/icon.svg` (monogramme ivoire sur fond vin) et `src/app/apple-icon.png`
  (180 × 180), par convention de fichiers.

## 5. Polices — `src/app/fonts.ts`

| Famille | Fichier | Variable | Notes |
| --- | --- | --- | --- |
| Bodoni Moda romain et italique | `src/fonts/BodoniModa-opsz.woff2`, `BodoniModa-Italic-opsz.woff2` | `--font-bodoni` | graisse 400 figée, axe `opsz` 6–96 conservé, vraie italique |
| Inter Tight | `src/fonts/InterTight-wght.woff2` | `--font-inter-tight` | axe `wght` 400–700 |
| Kalam | `src/fonts/Kalam-Regular.woff2` | `--font-kalam` | notes manuscrites, `preload: false` |
| Noto Sans KR | CDN Google (`KOREAN_FONT_CSS`) | — | `/ko` seulement, `preconnect` + feuille dans le `<head>` |

- `next/font/local` précharge les fichiers et calcule une police de repli aux métriques ajustées
  (Times New Roman pour Bodoni, Arial pour Inter Tight) : le remplacement ne déplace rien et les
  pins sont mesurés sur la mise en page finale. `display: 'swap'` partout.
- `body` impose `font-optical-sizing: auto`, `font-kerning: normal` et `font-synthesis: none` : pas
  de faux gras ni de fausse italique.
- Les sous-ensembles sont produits par `scripts/build_fonts.py` (fontTools + brotli, mode d'emploi
  dans son en-tête) depuis les fichiers d'origine, tous sous SIL OFL 1.1 (licences dans
  `src/fonts/`). Les flèches de l'interface se composent en Inter Tight.

## 6. Contenu et langues

- `src/content/locales.ts` : `locales` (`fr`, `en`, `ko`), `defaultLocale` (`fr`), `localeLabels`
  (FR, EN, KO), `htmlLang` (`fr-FR`, `en`, `ko-KR`), `isLocale()`.
- `src/content/index.ts` : le type `Content` décrit tout le texte du site ; les trois dictionnaires
  le respectent, donc une clé sans traduction est une erreur de compilation. `getContent(locale)`
  sert la page et le layout. Les termes métier (Social Media, Content Strategy…) restent en anglais
  dans les trois langues ; un `\n` dans une chaîne marque une coupe voulue.
- Composition coréenne (`base.css`) : pile de polices coréenne, `word-break: keep-all`,
  `line-break: strict`.
- Les libellés de mise en scène propres à un acte sont des constantes `Record<Locale, string>` dans
  l'acte lui-même.

## 7. Médias

- `src/content/media.ts` est le seul endroit où une image est déclarée : `MediaItem` (`id`, `role`,
  `ratio`, `src`, `alt` en trois langues, `project`, `priority`, `tone`, `focus`). `photo(path, alt,
  focus)` construit `${NEXT_PUBLIC_BASE_PATH}/media/series/<path>`. Les groupes exportés
  (`heroVertical`, `socialSatellites`, `phoneFeed`, `contactSheet`, `yunaMedia`, `journeyMedia`…)
  sont importés par les actes. Inventaire et procédure : [`asset-manifest.md`](asset-manifest.md).
- `src/ui/Media.tsx` rend un emplacement : le cadre prend le ratio de la donnée (`--ratio`), jamais
  celui du fichier, et l'image `next/image` (`fill`) le couvre autour de `focus`. Sans `src`, il rend
  une réservation cotée, masquée aux aides techniques.
  - `preload` : vaut `item.priority` par défaut ; seul `hero-vertical` est prioritaire. Passer
    `preload={false}` quand le même média réapparaît plus loin.
  - `loading` et `fetchPriority` : un média de raccord chargé tôt mais vu loin dans le film
    (planche contact du carnet, tirage Yuna) reçoit `loading="eager"` et `fetchPriority="low"` pour
    ne pas concurrencer l'image d'ouverture.
  - `sizes` : à régler à chaque usage, selon la taille réelle rendue.
- `next.config.mjs` : `images.formats` AVIF puis WebP ; pas de réglage de qualité, donc la valeur par
  défaut de Next 16 (75). En export statique, `images.unoptimized` sert les JPEG tels quels.

## 8. Styles

- `tokens.css` : couleurs, surfaces (`.surface-paper`, `.surface-ink`, `.surface-wood`, qui ne
  réécrivent que `--surface`, `--on-surface` et `--accent-text`), échelle typographique, grille de
  12 colonnes, espacements, z-index nommés, durées et courbes, focus. Sous 1024 px, `--proof-w` fixe
  la largeur commune du tirage Yuna et de ses jumeaux au raccord carnet → projets.
- `base.css` : réglages racine (`color-scheme: dark`, `scroll-behavior: auto` car Lenis pilote,
  fond bois), `:focus-visible` à partir des tokens avec repli `Highlight` en couleurs forcées,
  primitives (`.display`, `.title`, `.lead`, `.meta`, `.micro`, `.hand-note`, `.paper-card`,
  `.editorial-stamp`, `.grid`, `.fill-frame`, `.act`, `.rule`, `.line-mask`, `.visually-hidden`,
  `.skip-link`),
  `[id^='act-'] { scroll-margin-top: 1px }`, `html[data-scroll-locked='true'] body` sans
  défilement, et la neutralisation des animations en mouvement réduit.
- Modules CSS par composant. Les attributs de la coquille posés sur `<html>` se lisent avec
  `:global(html[…])`.

## 9. Hébergement

**Vercel (production).** Vercel déploie la branche `main` : rendu statique des trois langues,
redirection `/` → `/fr`, images optimisées. L'origine canonique vient de
`VERCEL_PROJECT_PRODUCTION_URL`.

**Export statique (optionnel).** Pour un hébergement sous un sous-dossier :

```bash
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/Portfolio-Glwadys npm run build   # sortie dans out/
```

- `GITHUB_PAGES=true` active `output: 'export'`, `basePath: '/Portfolio-Glwadys'` (écrit en dur dans
  `next.config.mjs`), `trailingSlash: true` (`/fr/`) et `images.unoptimized`.
- `NEXT_PUBLIC_BASE_PATH` préfixe les URL que le code construit lui-même : photos, liens de langue,
  page introuvable, image de partage, sitemap. Il doit valoir exactement le `basePath`.
- Pas de redirection serveur : la page introuvable sert aussi la racine et la renvoie aussitôt
  (`location.replace`) vers `<base>/<langue>/`.
- `NEXT_PUBLIC_SITE_URL` fixe l'origine canonique si l'export est hébergé ailleurs.

## 10. Vérifier avant de livrer

```bash
npm run typecheck
npm run lint
npm run build && npm run start   # juger le mouvement sur ce build
```

En développement, `reactStrictMode` monte les effets deux fois : le mouvement ne s'y juge pas. La QA
visuelle (`?visualqa`, `scripts/qa.mjs`) est décrite dans [`motion-system.md`](motion-system.md) §9 ;
ses captures vont dans `docs/qa/`, ignoré par git.
