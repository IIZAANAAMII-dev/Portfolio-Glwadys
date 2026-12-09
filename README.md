# Glwadys Dalleau — Portfolio

Portfolio éditorial de Glwadys Dalleau : social media, création de contenu et communication de
marque.

Une seule page par langue (`/fr`, `/en`, `/ko`), montée comme un film de défilement en neuf actes :
une ouverture en quatre temps (Accueil, Le contenu, Le contenu en situation, Dans le contenu), le
carnet de travail, la sélection de trois projets (Yuna Bijoux, Marseille Girls Club, Le Comptoir de
Mathilde), le parcours, l'expertise, puis le manifeste et le contact. Entre deux actes, pas de
fondu : la dernière image d'un acte est la première du suivant. Les liens de navigation passent
d'un acte à l'autre par une coupe d'obturateur, ou par une courte glisse si l'acte est proche.

**En ligne :** <https://glwadys-portfolio.vercel.app>

## Stack

- Next.js 16.3 (App Router, une page statique par langue), React 19.2, TypeScript 6 strict
- GSAP 3.15 (ScrollTrigger, SplitText) avec `@gsap/react` ; Lenis 1.3 pour le défilement lissé
- CSS Modules et tokens de design (`src/styles/tokens.css`), sans framework CSS
- Polices auto-hébergées (`next/font/local`) : Bodoni Moda, Inter Tight, Kalam ; Noto Sans KR
  depuis Google Fonts, sur `/ko` seulement
- Playwright (dépendance de développement) pour la QA visuelle

## Lancer le projet

```bash
npm install
npm run dev                  # http://localhost:3000, redirigé vers /fr
npm run typecheck
npm run lint
npm run build
npm run start                # sert le build : le mouvement se juge ici, pas en dev
node scripts/qa.mjs scroll   # captures Playwright, serveur lancé
```

Next 16.3 a des changements cassants : lire le guide concerné dans `node_modules/next/dist/docs/`
avant de toucher une API Next.

## Structure

| Dossier | Contenu |
| --- | --- |
| `src/app/` | Layout et page par langue (`[locale]`), page introuvable, sitemap, robots, icônes, polices |
| `src/acts/` | Un dossier par composant : `ActScrollStory` (actes 01 à 04), `ActProcess`, `ActWork`, `ActJourney`, `ActExpertise`, `ActContact` |
| `src/shell/` | Défilement lissé, coupe d'obturateur, navigation, curseur et aimantation |
| `src/ui/` | Composants partagés : `Media` (un emplacement d'image) et `NotebookFrame` (le cadre partagé entre l'ouverture et le carnet) |
| `src/content/` | Textes fr / en / ko, langues, catalogue des visuels (`media.ts`) |
| `src/lib/` | GSAP, tokens de mouvement, gouverneur de scrub, contrôle du défilement, ancres des actes, URL du site, QA |
| `src/styles/` | Tokens et styles de base |
| `src/fonts/` | Polices WOFF2 et leurs licences |
| `public/media/series/` | Visuels du site (JPEG), un dossier par série |
| `public/og/` | Image de partage |
| `scripts/` | QA visuelle (Playwright), construction des polices |
| `docs/` | Direction créative, système de mouvement, architecture, visuels |

## Déploiement

Vercel déploie la branche `main`.

Un export statique reste possible pour un hébergement sous un sous-dossier :

```bash
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/Portfolio-Glwadys npm run build   # sortie dans out/
```

`NEXT_PUBLIC_BASE_PATH` doit valoir le `basePath` écrit dans `next.config.mjs`. Détails dans
[`docs/technical-architecture.md`](docs/technical-architecture.md).

## Mouvement et accessibilité

Chaque acte a sa composition mobile et une variante `prefers-reduced-motion` : pas de défilement
lissé, aucun film épinglé, des compositions posées (l'ouverture en quatre panneaux, le carnet en
planches fixes), une coupe réduite à un bref creux d'opacité, ni curseur, ni aimantation, ni
transition de vue. Au clavier : lien d'évitement vers le contenu, un seul `h1`, chaque acte est une
région nommée. Après une coupe ou une glisse, un lien d'acte pose le focus sur l'acte d'arrivée et
annonce son nom ; Début et Fin sautent au premier ou au dernier acte sans déplacer le focus. Le curseur
personnalisé n'apparaît qu'avec une souris sur grand écran. Ajouter `?visualqa` à l'URL expose les
outils de vérification ([`docs/motion-system.md`](docs/motion-system.md), §9).

## Documentation

- [`docs/creative-direction.md`](docs/creative-direction.md) : thèse, palette, typographie, récit
- [`docs/motion-system.md`](docs/motion-system.md) : tokens, défilement, coupes, actes, règles, QA
- [`docs/technical-architecture.md`](docs/technical-architecture.md) : routes, métadonnées, hébergement
- [`docs/asset-manifest.md`](docs/asset-manifest.md) : inventaire des visuels, remplacement, droits

## Licences

Polices sous SIL Open Font License 1.1 : Bodoni Moda, Inter Tight, Kalam (textes dans `src/fonts/`)
et Noto Sans KR. Textes et visuels : © 2026 Glwadys Dalleau ; règles d'usage des visuels dans
[`docs/asset-manifest.md`](docs/asset-manifest.md).
