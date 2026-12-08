# Glwadys Dalleau — Portfolio

Portfolio éditorial de Glwadys Dalleau : social media, création de contenu et
communication de marque.

Le site est un seul long défilement, monté comme un film en neuf actes :
ouverture, carnet de création, trois projets (Yuna Bijoux, Marseille Girls Club,
Le Comptoir de Mathilde), parcours, expertises, contact. Chaque acte passe au
suivant par un raccord continu, sans coupure.

**En ligne :** <https://glwadys-portfolio.vercel.app>

## Stack

- Next.js 16 (App Router), React 19, TypeScript strict
- GSAP 3 (ScrollTrigger, Flip, SplitText) et Lenis pour le défilement
- CSS Modules, tokens de design dans `src/styles/tokens.css`
- Polices auto-hébergées : Bodoni Moda, Inter Tight, Kalam
- Trois langues : français (`/fr`), anglais (`/en`), coréen (`/ko`)

## Lancer le projet

```bash
npm install
npm run dev         # http://localhost:3000
npm run build       # build de production
npm run start       # sert le build
npm run typecheck
npm run lint
```

## Structure

| Dossier | Contenu |
| --- | --- |
| `src/app/` | Routes, layout, chargement des polices |
| `src/acts/` | Un dossier par acte du récit |
| `src/shell/` | Défilement, navigation, curseur, grain |
| `src/ui/` | Composants partagés |
| `src/content/` | Textes (fr / en / ko) et catalogue des médias |
| `src/lib/` | GSAP, tokens de mouvement, contrôle du défilement |
| `src/styles/` | Tokens et styles de base |
| `public/media/` | Visuels |
| `docs/` | Direction créative, storyboard, système de mouvement |

Remplacer un visuel : voir [`docs/asset-manifest.md`](docs/asset-manifest.md).

## Déploiement

Vercel déploie la branche `main`.

Un export statique reste possible pour un hébergement sous un sous-dossier :

```bash
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/Portfolio-Glwadys npm run build   # sortie dans out/
```

## Mouvement et accessibilité

Chaque acte a sa composition mobile, une variante `prefers-reduced-motion` et
reste navigable au clavier.

## Licences

Les polices sont sous SIL Open Font License 1.1 (textes dans `src/fonts/`).
Textes et visuels : © 2026 Glwadys Dalleau.
