# Visuels : inventaire et remplacement

Chaque image du site est déclarée dans `src/content/media.ts` ; les fichiers vivent dans
`public/media/series/<univers>/`. Aucun composant ne code une image en dur. Ce document liste les
emplacements réellement affichés, le fichier que chacun utilise, et la marche à suivre pour en
remplacer un.

## 1. Remplacer un visuel

1. Préparer l'image au ratio de l'emplacement (colonne Ratio ci-dessous), avec de la marge autour du
   sujet.
2. Deux voies :
   - garder exactement le même nom de fichier et le même dossier : aucune ligne de code ne change ;
   - ou déposer un nouveau fichier dans `public/media/series/<univers>/` et mettre à jour le chemin
     passé à `photo()` dans la constante `PHOTO` de `media.ts`.
3. Si le sujet change, réécrire son texte alternatif dans les trois langues (`fr`, `en`, `ko`) : une
   image réelle n'est jamais décorative.
4. Si le sujet n'est pas centré, régler `focus` (troisième argument de `photo()`, par exemple
   `'50% 30%'`) plutôt que recadrer le fichier.
5. Vérifier l'acte concerné à l'aller et au retour, en desktop et en mobile (voir
   [`motion-system.md`](motion-system.md) §9).

À savoir avant de remplacer :

- **Le ratio vient de la donnée, jamais du fichier.** Le cadre prend le ratio déclaré ; l'image le
  couvre (`object-fit: cover`) autour de `focus`. Un fichier d'un autre ratio est donc recadré, pas
  déformé. Changer le ratio d'un emplacement modifie la géométrie d'un film ou d'un raccord : ne le
  faire qu'en revoyant l'acte.
- **Une photo, plusieurs emplacements.** Chaque entrée de `PHOTO` peut alimenter plusieurs
  emplacements (colonne Fichier) : remplacer le fichier les change tous. Pour n'en changer qu'un, lui
  donner sa propre entrée `photo()`.
- **Le film d'ouverture recadre plus fort.** Ses images pleine fenêtre (`hero-vertical`, les trois
  photogrammes, Focus, Story, Campagne) remplissent la fenêtre de l'ouverture quelle que soit leur
  forme : le sujet doit survivre à un recadrage serré, en 9:16 comme en plein écran.
- **Le ton règle le traitement.** `tone` colore le fond du cadre et filtre l'image : `graphite` la
  passe en noir et blanc, `blush` et `paper-deep` la désaturent légèrement, `paper` et `bordeaux`
  gardent le traitement de base (léger sépia, saturation un peu retenue). Les images pleine fenêtre
  du film d'ouverture sont affichées sans filtre.
- **Préchargement.** Seul `hero-vertical` est prioritaire (`priority: true`). Ne pas en ajouter
  d'autre sans raison : chaque préchargement concurrence l'image d'ouverture.

## 2. Formats

- JPEG en entrée. Sur Vercel, `next/image` sert de l'AVIF ou du WebP (qualité 75) à la taille
  demandée ; l'export statique sert le JPEG tel quel, donc son poids compte.
- Dimensions actuelles : 941 × 1672 (9:16), 1122 × 1402 (4:5), 1254 × 1254 (1:1), 1536 × 1024 (3:2),
  1672 × 941 et 1536 × 864 (16:9), qualité JPEG 87–88 (76 pour `social-portal-v2.jpg`) ; 21 fichiers,
  environ 4,9 Mo.
- Les emplacements vus en plein cadre (`hero-vertical`, `behind-moodboard`, `behind-planning`,
  `social-01`, `social-portal`, `comptoir-texture`) gagnent à être livrés en 2000 px de large ou
  plus ; 1400 px suffisent ailleurs.
- Aucune vidéo aujourd'hui : les champs `mobileSrc` et `poster` du type `MediaItem` ne sont pas lus.

## 3. Emplacements affichés

Chemins relatifs à `public/media/series/`.

**Ouverture, actes 01–04** (`src/acts/ActScrollStory`)

| Emplacement | Ratio | Fichier | À l'écran |
| --- | --- | --- | --- |
| `hero-vertical` | 9:16 | `editorial/hero-vertical.jpg` | tirage de la chambre noire, puis plein cadre |
| `behind-moodboard` | 3:2 | `process/contact-sheet-editorial-v2.jpg` | photogramme Moodboard |
| `behind-planning` | 4:5 | `process/planning.jpg` | photogramme Planning |
| `social-01` | 4:5 | `social/creative-director-studio-v2.jpg` | photogramme Direction |
| `phone-feed-01` | 1:1 | `social/editorial-tools-detail-v2.jpg` | grille Feed |
| `phone-feed-02` | 1:1 | `social/creative-director-studio-v2.jpg` | grille Feed |
| `phone-feed-03` | 1:1 | `process/contact-sheet-editorial-v2.jpg` | grille Feed, puis format Focus |
| `phone-feed-04` | 1:1 | `yuna/yuna-product.jpg` | grille Feed |
| `social-05` | 4:5 | `social/social-campaign.jpg` | grille Feed |
| `social-04` | 3:2 | `mgc/mgc-editorial-wall-v2.jpg` | grille Feed |
| `phone-story` | 9:16 | `social/social-reel.jpg` | format Story |
| `social-portal` | 16:9 | `social/social-portal-v2.jpg` | format Campagne, puis la salle de l'Immersion |

**Carnet, acte 05** (`src/acts/ActProcess`, `src/ui/NotebookFrame.tsx`)

| Emplacement | Ratio | Fichier | À l'écran |
| --- | --- | --- | --- |
| `sheet-01` | 4:5 | `process/contact-sheet-editorial-v2.jpg` | planche contact (aussi dernière image de l'ouverture), tirage de l'étape Planning |
| `sheet-02` | 1:1 | `social/editorial-tools-detail-v2.jpg` | vignette de la planche |
| `sheet-03` | 3:2 | `process/planning.jpg` | vignette de la planche |
| `sheet-04` | 9:16 | `social/creative-director-studio-v2.jpg` | vignette de la planche |
| `sheet-05` | 1:1 | `yuna/yuna-macro.jpg` | vignette, tirage de l'étape Audience |
| `sheet-06` | 4:5 | `process/moodboard.jpg` | tirage de l'étape Positioning |
| `sheet-07` | 3:2 | `mgc/mgc-editorial-wall-v2.jpg` | tirage de l'étape Tone |
| `sheet-08` | 1:1 | `finale/portfolio-thread-v2.jpg` | tirage de l'étape Content |
| `yuna-campaign` | 4:5 | `yuna/yuna-campaign-v2.jpg` | tirage de l'étape Campaign, puis cadre « Sélection » |

**Sélection, acte 06** (`src/acts/ActWork`)

| Emplacement | Ratio | Fichier | À l'écran |
| --- | --- | --- | --- |
| `yuna-campaign` | 4:5 | `yuna/yuna-campaign-v2.jpg` | visuel principal Yuna, folio du pont |
| `yuna-macro` | 1:1 | `yuna/yuna-macro.jpg` | Yuna |
| `yuna-product` | 1:1 | `yuna/yuna-product.jpg` | Yuna |
| `yuna-shared` | 4:5 | `yuna/yuna-social.jpg` | Yuna |
| `mgc-community` | 1:1 | `mgc/mgc-community.jpg` | visuel principal MGC, folio du pont |
| `mgc-wall` | 3:2 | `mgc/mgc-editorial-wall-v2.jpg` | collage MGC |
| `mgc-event` | 4:5 | `mgc/mgc-event.jpg` | collage MGC |
| `mgc-ugc` | 4:5 | `mgc/mgc-ugc.jpg` | collage MGC |
| `comptoir-product` | 4:5 | `comptoir/comptoir-product.jpg` | Comptoir, folio du pont |
| `comptoir-craft` | 3:2 | `comptoir/comptoir-craft-v2.jpg` | Comptoir, image à zoom |
| `comptoir-texture` | 16:9 | `comptoir/comptoir-texture.jpg` | matière en fond, zoom lent de l'acte |

**Parcours, acte 07** (`src/acts/ActJourney/JourneyOpeningFrame.tsx`), tous en 4:5

| Emplacement | Fichier |
| --- | --- |
| `journey-2021` | `process/contact-sheet-editorial-v2.jpg` |
| `journey-2022` | `yuna/yuna-campaign-v2.jpg` |
| `journey-2023` | `social/editorial-tools-detail-v2.jpg` |
| `journey-2024` | `comptoir/comptoir-craft-v2.jpg` |
| `journey-2025` | `mgc/mgc-editorial-wall-v2.jpg` |
| `journey-2026` | `social/creative-director-studio-v2.jpg` |

Hors catalogue : l'image de partage `public/og/portfolio-2026.jpg` (1200 × 630, déclarée dans
`src/lib/site.ts`) et les icônes `src/app/icon.svg` et `src/app/apple-icon.png` (180 × 180).

## 4. Rien en réserve

Chaque entrée du catalogue est affichée et chaque fichier de `public/media/series/` sert au moins un
emplacement. Un identifiant nomme l'emplacement ; quand une photo en alimente plusieurs, se fier à
la colonne Fichier. Les numéros `social-01`, `social-04` et `social-05` gardent leur nom d'origine :
`social-02` et `social-03` n'étaient affichés nulle part et ont été retirés.

## 5. Ce qu'il ne faut pas livrer

- Des captures de réseaux sociaux avec l'interface visible (barres, icônes, compteurs) : le site met
  lui-même le contenu en scène, et l'écran 9:16 n'a pas de téléphone dessiné.
- Des images portant du texte en petit corps, illisible une fois recadré.
- Des photos déjà cadrées serré : le site a besoin de marge pour recadrer.
- Des logos en bitmap ; un logo se fournit en SVG.
- Des images de banque d'images génériques.

Direction photo : noir et blanc mat ou chaleur tenue, contraste doux, grain discret ; aucun
traitement froid ou saturé. Les images se lisent comme des tirages, pas comme des cartes d'interface.

## 6. Réservations

Une entrée sans `src` n'est pas une erreur : `Media` rend une réservation cotée (repères d'angle,
légende « rôle · ratio »), au ratio exact, masquée aux aides techniques. Tous les emplacements
affichés ont aujourd'hui une image.

## 7. Droits et licences

Tout visuel publié doit appartenir à Glwadys Dalleau ou faire l'objet d'une autorisation d'usage.
Un contenu produit pour une marque (Yuna Bijoux, Marseille Girls Club, Le Comptoir de Mathilde)
relève souvent d'un accord avec elle : le vérifier avant publication.

Les polices Bodoni Moda, Inter Tight et Kalam sont sous SIL Open Font License 1.1 (textes dans
`src/fonts/`) ; Noto Sans KR, même licence, n'est chargée que pour `/ko`.
