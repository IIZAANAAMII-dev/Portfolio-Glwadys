# Système de mouvement

Le moteur de mouvement tel qu'il existe dans le code. Les valeurs viennent de `src/lib/motion.ts`,
`src/styles/tokens.css` et des actes (`src/acts/`) ; en cas d'écart, le code fait foi.

## 1. Principe

Le site est un seul défilement monté comme un film en neuf actes. Chaque acte est une timeline GSAP
épinglée et scrubée (liée à la position de scroll). Entre deux actes, aucun fondu : la dernière
image d'un acte est, au pixel près, la première du suivant, souvent grâce à un composant cloné rendu
des deux côtés du raccord. Trois règles tiennent le reste :

1. On n'anime que `transform`, `opacity`, `clip-path` et des variables CSS qui les alimentent.
2. La géométrie suit le scroll, le texte de lecture est verrouillé (D1, §7).
3. Une seule étape de lissage par type d'entrée (§3.2).

## 2. Tokens

`src/lib/motion.ts` :

| Token | Valeurs | Usage |
| --- | --- | --- |
| `EASE.reveal` · `move` · `handoff` | `expo.out` · `power3.out` · `power2.inOut` | révélations · déplacements · passages symétriques |
| `EASE.scrub` | `none` | obligatoire sur toute timeline scrubée |
| `EASE.cut` · `aperture` | `power2.in` · `power3.inOut` | fermeture · réouverture de l'obturateur |
| `EASE.editorial` | `power4.out` | entrées verrouillées des Projets (`src/acts/ActWork/reveal.ts`) |
| `DUR` (s) | `snap` 0,35 · `base` 0,6 · `editorial` 0,9 · `cinematic` 1,2 | `cinematic` est le plafond |
| `STAGGER` (s) | `tight` 0,06 · `base` 0,09 | décalages |
| `CUT` | `close` 0,3 · `hold` 0,24 · `open` 0,65 · `dip` 0,06 (s) · `near` 1,5 écran | obturateur (§4.1) |
| `SCRUB` | `narrative` 0,3 · `rail` 0,24 · `exact` `true` | lissage du scroll natif (§3.2) |
| `GLIDE` (s) | `notch` 0,8 · `stream` 0,4 | glisse de Lenis |
| `MQ` | `desktop` `(min-width: 1024px)` · `mobile` `(max-width: 1023px)` · `finePointer` (desktop et `pointer: fine`) · `reduced` | `gsap.matchMedia()` et CSS |

`SCROLL` donne, en % de hauteur d'écran, les budgets des deux actes à longueur fixe : `journey`
(390) et `expertise` (460). `scrollLength(vh, isMobile)` les rend en `+=N%` et applique
`MOBILE_SCROLL_RATIO` (0,7) sur mobile. L'ouverture et le carnet calculent leur longueur depuis
leur partition (§6).

`src/styles/tokens.css` porte les miroirs CSS : `--dur-snap` à `--dur-cinematic` (.35s à 1.2s),
`--ease-reveal` `cubic-bezier(0.16, 1, 0.3, 1)`, `--ease-move` `cubic-bezier(0.215, 0.61, 0.355, 1)`,
`--ease-handoff` `cubic-bezier(0.65, 0, 0.35, 1)`. Pour l'interface : `--dur-ack` 180ms,
`--dur-flourish` 850ms, `--dur-press` 140ms, `--ease-ui` `cubic-bezier(0.25, 1, 0.5, 1)`, toujours lus
avec leur repli (`var(--dur-ack, 180ms)`). Empilement : `--z-base` 0 · `--z-media` 1 ·
`--z-persistent` 10 · `--z-sticky` 30 · `--z-cut` 40 · `--z-nav` 50 · `--z-cursor` 60 ·
`--z-overlay` 70 ; l'obturateur est sur `--z-cut`, sous la capsule, qui reste lisible pendant la
coupe.

## 3. GSAP et défilement

### 3.1 GSAP — `src/lib/gsap.ts`

- Point d'entrée unique : enregistre `ScrollTrigger` et `SplitText`, réexporte `useGSAP` (un hook
  React, pas un plugin).
- `gsap.defaults({ overwrite: 'auto' })` est le seul défaut global : un `ease` ou une `duration`
  globale se glisserait dans les tweens scrubés qui n'en déclarent pas.
- Chaque `SplitText.create` étale `SPLIT_KEEP_NBSP`. Sans lui, SplitText réduit les blancs avec
  `/\s+/` et transforme les espaces insécables en espaces ordinaires : un « : » pouvait alors
  passer seul en début de ligne.
- Chaque acte : un `useGSAP` scopé sur sa racine, puis `gsap.matchMedia()` avec les conditions `MQ`
  (`isDesktop`, `isMobile`, `isReduced`). Un changement de breakpoint défait puis reconstruit le
  contexte. `gsapReverting()` est vrai pendant cette défaite : un `onUpdate` rejoué à ce moment ne
  doit rien écrire (§8.3).

### 3.2 Gouverneur de scrub — `src/lib/scrub.ts`

- `direct` (molette, trackpad) : Lenis lisse déjà la position ; les timelines la suivent sans tween
  intermédiaire et les raccords tombent à l'image exacte.
- `eased` (doigt, clavier, barre de défilement) : chaque trigger retrouve le scrub numérique de son
  acte, plafonné à 0,3. Ce lissage décroît jusqu'à 0,02 s sur les 0,6 écran qui précèdent chaque
  borne, pour que le raccord reste exact.
- Un saut natif de plus de 1,2 écran en un événement appelle `settleScrubs()` : chaque scrub prend
  sa valeur finale. Un film quitté est posé sur sa dernière image.
- Bascule : `ScrollTrigger.isTouch === 1` démarre en `eased`, sinon `direct` ; Lenis `smooth` →
  `direct`, `native` → `eased` ; `touchstart` ou touche de défilement → `eased`.

Les actes ignorent ce mécanisme : ils déclarent un token `SCRUB`, le moteur choisit.

### 3.3 Lenis — `src/shell/SmoothScroll.tsx`

- Lenis 1.3.26, `duration: GLIDE.notch`, `smoothWheel`, `wheelMultiplier: 1`. La glisse s'adapte à
  la cadence de la molette : 0,4 s pour un flux dense (moins de 20 ms entre événements), 0,8 s pour
  des crans espacés (plus de 64 ms).
- Conduit par le ticker GSAP (`gsap.ticker.add(raf, false, true)`, avant le rendu GSAP) avec
  `lagSmoothing(0)`. Chaque refresh appelle `lenis.resize()` ; `document.fonts.ready` relance un
  refresh. Aucun Lenis en mouvement réduit.
- Mémoire de lecture : 160 ms après l'arrêt du scroll, l'acte courant et sa fraction sont notés ;
  après un changement de breakpoint ou de taille d'écran, la page y revient, puis `settleScrubs()`.
  Un `ResizeObserver` relance un refresh (120 ms) si la page change de hauteur hors refresh.

### 3.4 Utilitaires

- `src/lib/scrollControl.ts` : `lockScroll()` (pose `html[data-scroll-locked]`, remonte en haut,
  arrête Lenis), `unlockScroll()`, `isScrollLocked()`, `restoreScroll(y)`, `glideScroll(y, durée,
  onArrive)`, `emitReady()`, `emitContact(actif)`. Un module, pas un contexte React : verrouiller ne
  provoque aucun rendu.
- `src/lib/scrollKeys.ts` : touches de défilement et `keyBelongsToControl()` (champs,
  `contentEditable`, espace sur un bouton).
- `src/lib/acts.ts` : `ACT_IDS`, `readActPlace()` (dernière ancre passée sous la mi-écran, et
  fraction), `landingNode(id)` (`[data-act-land="id"]`, sinon l'ancre), `focusTarget(id)` (région
  nommée hors `aria-hidden`), `resolveTargetY(id, ratio?)`, `rememberPlace()` et `recallRatio()` sur
  la clé `sessionStorage` `gd:place`.

## 4. Coquille

### 4.1 Obturateur — `src/shell/ActCut.tsx`

Seul chemin pour changer d'acte sans scroller : un saut natif ferait défiler des dizaines d'écrans de
film en accéléré. L'image se referme sur le filet central (`--slit` 1 → 0, `CUT.close`, `EASE.cut`),
la page saute dessous (`restoreScroll` + `settleScrubs`, cible remesurée deux fois), attend sa
stabilité (pins cohérents entre 130 et 600 ms, images visibles décodées en 350 ms au plus), reste
couverte au moins `CUT.hold`, puis se rouvre (`CUT.open`, `EASE.aperture`).

- Forme : `clip-path: polygon(evenodd …)` perce une fenêtre pleine largeur dans une encre `#0b0908`,
  filet champagne d'1 px. Carton imprimé sur les lames : « ACT 0N / 09 » et le nom de l'acte ; les
  neuf cartons sont dans le HTML, seul celui que désigne `html[data-cut-act]` s'affiche. Pendant la
  coupe, molette, `touchmove` et touches de défilement sont avalés.
- Un écouteur de clic délégué sur `document` : liens `#act-*` et `#main` (glisse `DUR.editorial` à
  moins de `CUT.near`, coupe au-delà) ; liens `hreflang` vers une autre langue (place mémorisée avec
  passage de témoin, puis `location.assign` sous l'obturateur fermé) ; lien de la langue affichée
  neutralisé.
- Début, Fin, Cmd + ↑ / ↓ : coupe discrète vers le haut ou le bas, sans déplacer le focus.
  `hashchange` passe par le même chemin.
- Après 260 ms de repos, `replaceState` écrit l'ancre de l'acte courant (aucune pour le premier) et
  la place est mémorisée ; `pagehide` et `visibilitychange` la mémorisent aussi.
- Arrivée : focus sur la région nommée de l'acte, nom annoncé par un paragraphe
  `aria-live="polite"`. `ScrollTrigger.clearScrollMemory('manual')` : le site seul restaure le scroll.
- Mouvement réduit : creux d'opacité de `CUT.dip` à l'aller et au retour, sans carton.

### 4.2 Démarrage sur un lien profond

`BOOT_SCRIPT`, dans le `<head>` de `src/app/[locale]/layout.tsx`, s'exécute avant la première
peinture : `history.scrollRestoration = 'manual'`, puis, si l'ancre répond à
`/^#(act-(?!opening$)[\w-]+)$/`, il pose `data-cut="boot"` et `data-cut-act="<id>"` sur `<html>`. La
CSS montre alors l'obturateur fermé, carton affiché (libération de sécurité à 8 s). `ActCut` attend
`gd:ready` (ou `data-shell-ready` déjà posé ; secours à 6 s), puis les polices (1,2 s au plus), saute
vers `{ id, ratio: recallRatio(id) }` et retire `data-cut`. `recallRatio` ne rend une fraction que
pour un rechargement, un retour arrière/avant ou un passage de témoin de langue de moins de 15 s ;
sinon l'acte s'ouvre sur sa première image. Une page restaurée du cache rouvre son obturateur.

### 4.3 Changement de langue

`src/app/transitions.css` active `@view-transition { navigation: auto }` hors mouvement réduit.
L'ancienne page part fermée sur le carton de l'acte, la nouvelle naît fermée sur le même carton
traduit, et le navigateur fond l'une dans l'autre (`--dur-snap`, `--ease-handoff`). Sans prise en
charge, la bascule reste nette.

### 4.4 Capsule — `src/shell/BottomNav.tsx`

Cinq cibles : Accueil (`act-opening`), Projets (`act-work`), Parcours (`act-journey-scene`),
Expertise (`act-expertise`), Contact (`act-contact`). L'acte actif est lu sur les neuf ancres à
chaque image ; barre de progression en `SCRUB.exact` ; pastille active glissée en 0,5 s `expo.out`.
La capsule apparaît à `gd:ready`. Dès 1200 px de large, « ACT 0N / 09 » et le nom de l'acte roulent
par `RollText` (0,35 s `expo.out`, échange sec en mouvement réduit). En mode contact (`gd:contact`),
la capsule desktop se replie sur l'unique appel « Écrire à Glwadys » ; sur mobile, cet appel se cache
et les entrées restent. Sélecteur de langue : `aria-expanded`, Échap le referme.

### 4.5 Curseur et aimant — `src/shell/CustomCursor.tsx`, `src/shell/magnetic.ts`

| Attribut | Effet |
| --- | --- |
| `data-cursor="drag" \| "link" \| "open"` | viseur à repères d'angle et verbe traduit (Glisser, Lire, Ouvrir) |
| `data-cursor-label="…"` | remplace le verbe |
| toute autre valeur (`default`) | curseur natif, même à l'intérieur d'une zone qui a un mode |
| `data-magnetic` (+ `data-magnetic-strength`, 0,25 par défaut) | la cible suit le pointeur ; `[data-magnetic-inner]` voyage 1,5 fois plus |

- Curseur actif si `MQ.finePointer`, hors mouvement réduit, après `gd:ready` ; il pose
  `html[data-custom-cursor="true"]` et ne masque le curseur natif qu'au-dessus d'un `[data-cursor]`.
  Anneau de 4,75 rem en `mix-blend-mode: difference`, suivi `quickTo` 0,12 s, verbe roulé en 0,35 s,
  appui à 0,88.
- Aimant : `(hover: hover) and (pointer: fine)`, hors mouvement réduit ; course bornée à 40 % du
  plus petit côté ; relâché au départ du pointeur, au scroll et quand la fenêtre perd le focus.
  Jamais sur un élément qu'une timeline de scroll transforme.
- Usage : `drag` sur la scène du Parcours (desktop, pointeur fin), `link` sur ses chapitres et les
  liens du Contact, `open` sur l'étiquette du Contact (aimantée à 0,14).

## 5. Contrat ouverture ↔ sauts

L'ouverture (`ActScrollStory`) possède l'intro, le verrou de scroll et `emitReady()` ; l'obturateur
possède les sauts.

- `emitReady()` pose `html[data-shell-ready="true"]` puis émet `gd:ready` sur `document` ; capsule,
  curseur et obturateur l'attendent.
- L'intro attend les polices du nom, de la phrase et de l'édition, puis le décodage de l'image
  d'ouverture : 2,5 s au plus, 350 ms de grâce pour les polices secondaires.
- Page ouverte sur une autre ancre que `#act-opening`, déjà défilée (`scrollY > 2`) ou coquille déjà
  prête : l'intro se termine instantanément, le verrou tombe, `emitReady()` part aussitôt.
- Une intro jouée en entier écrit `sessionStorage['gd:seen'] = '1'` à 2 s ; une nouvelle visite en
  haut de page, dans la même session, la joue à `timeScale(2.2)`.
- Sécurités : la première touche pressée déverrouille ; à 4,2 s le verrou tombe et `gd:ready` part.
  Une page restaurée du cache termine l'intro sans la jouer.
- Tout `a[href^="#act-"]` (capsule, « Revenir au début », lien d'évitement, liens internes) passe par
  l'écouteur de l'obturateur : un acte écrit des ancres normales, jamais de `scrollTo`. Tant que le
  verrou tient, un lien d'acte ne déplace que le focus.

## 6. Les neuf actes

| N° | Ancre | Composant | Film | Desktop / mobile |
| --- | --- | --- | --- | --- |
| 01–04 | `act-opening`, `act-social`, `act-phone`, `act-immersion` | `ActScrollStory` | `opening-film`, `SCRUB.narrative` | 874 % / 647 % |
| 05 | `act-process` | `ActProcess` | `notebook-film`, `SCRUB.narrative` | 630 % / 466 % |
| 06 | `act-work` | `ActWork`, `WorkJourneyBridge` | triggers par projet, pont sticky | flux + 190svh |
| 07 | `act-journey-scene` | `ActJourney` | rail épinglé, `SCRUB.rail` | 390 % / 273 % |
| 08 | `act-expertise` | `ActExpertise` | planches épinglées, `SCRUB.narrative` | 460 % / 322 % |
| 09 | `act-contact` | `ActContact` | manifeste, puis quatrième de couverture | 256svh + 116svh |

Les actes 07 à 09 remontent d'un écran (`margin-top: -100svh`) pour se poser sur la dernière image du
précédent ; le Parcours et l'Expertise restent masqués (`autoAlpha`) jusqu'à leur borne, le Contact
reste dessous jusqu'à la sienne (`data-seated`). L'ouverture et le carnet calculent leur longueur
depuis leur partition, avec un rapport mobile local de 0,74.

- **01–04 · Ouverture.** Partition `T` en hauteurs d'écran : `develop` 0,14 · `socialIn` 1,0 ·
  `frames` 1,62 · `contract` 3,54 · `montage` 4,24 · `transfer` 6,18 · `immersion` 6,88 · `print`
  7,68 · `paper` 8,18 · `end` 8,74 ; les quatre ancres sont des repères à 0, 1,0, 3,54 et 6,18.
  L'ouverture est faite de variables `@property` numériques (`--o-ap-t/r/b/l/rad`) composées en
  `clip-path: inset(… round …)`, ses fenêtres mesurées sur des gabarits CSS invisibles, au refresh
  seulement. `FILM_RESERVE` réserve la longueur du film en CSS avant que le pin existe (`data-live`
  marque le relais). Profondeur au pointeur au repos (`quickTo` 0,9 s). → raccord : le tirage du
  carnet, `NotebookFrame marker="story"`.
- **05 · Le carnet.** Partition `P` : `intro` 0,06 · `firstTurn` 0,95 · `step` 0,62 · `turn` 0,36 ·
  `vault` 5,42 · `end` 6,3. `NotebookFrame marker="process"` devient le feuillet 0 ; huit feuillets
  tournent autour de la reliure (desktop `rotationY` -180°, perspective 2600 ; mobile -96° puis
  effacement, perspective 1600). Le trigger `notebook-ownership` garde l'acte masqué avant sa borne ;
  le repère `act-work` est posé à `P.vault - 0.12`. → raccord : iris `circle()` depuis le tirage
  Yuna sur le cadre sombre « Sélection ».
- **06 · Sélection.** La section Yuna reste masquée (`autoAlpha`) jusqu'à sa borne. Son cache, le
  double du cadre « Sélection », se retire alors de bas en haut (`inset(0)` → `inset(0 0 100% 0)`)
  pendant que le visuel tient en `position: sticky` ; chaque bloc de la page entre quand son pied
  sort de sous le bord, et le tirage ne suit le pointeur qu'une fois la page tournée. Le texte de
  lecture est verrouillé (D1) : `reveal.ts` (`latchLines`, `latchRise`, `latchRoll`…, `DUR.editorial`,
  `EASE.editorial`), seuils mesurés au refresh, un seul trigger par projet. Seuls images et calques
  suivent le scroll : tirages Yuna à vitesses décalées, collage MGC distribué depuis une pile puis
  redressé (desktop), macro du Comptoir de 1,1 à 1,22 contredite par une dérive inverse du titre.
  `WorkJourneyBridge` (190svh, 175svh sur mobile, scène sticky) : le fil champagne se tire depuis la
  tête de lecture, le compteur passe les trois folios, le Parcours s'ouvre sous eux. Desktop : les
  folios deviennent les premières images du rail, qui avance jusqu'à poser la carte 2021 sur la tête
  de lecture (`RAIL_TRAVEL` 0,76). Mobile : les folios se tournent comme des chapitres. → raccord :
  la vraie scène du Parcours, dont le pont recale la piste au pixel (marge corrective, jamais un
  second tween).
- **07 · Parcours.** Première image : `JourneyOpeningFrame` dans son état par défaut, sans script. Le
  rail occupe 0,82 du film (`RAIL`). Desktop : piste horizontale, mise au point par échelle et
  parallaxe, index cliquable et navigable au clavier (tabindex itinérant, `aria-current="step"`),
  glisser à la souris (seuil 6 px, lancer, aimantation au chapitre le plus proche) ; un clic sur un
  chapitre glisse en `power3.inOut` (0,55 s + 0,2 s par écran, plafonné à `DUR.cinematic`), et toute
  molette ou tout toucher interrompt la glisse. Mobile : une page
  photographique par chapitre, balayée par `clip-path` (40 % lecture, 20 % balayage, 40 % lecture).
  → raccord : feuillet ivoire `ExpertiseOpeningFrame decorative`, de `inset(0 100% 0 0)` à
  `inset(0 0% 0 0)`.
- **08 · Expertise.** Sept planches se partagent 0 → 0,8 du film : chacune tient 64 % de sa part
  puis tourne (`EASE.handoff`) ; le chapitre affiché suit des positions mises en cache
  (`syncChapter`). De 0,8 à 1, le calque du manifeste monte, la feuille se resserre en
  `inset(0 <marge>)` (desktop `clamp(1rem, 3vw, 2.75rem)`, mobile 12 px) et le pli apparaît. →
  raccord : la page du manifeste.
- **09 · Contact.** `footer.surface-wood`. Tant que le film de l'Expertise tourne, sa copie de la
  feuille reste devant ; à la borne, `data-seated` fait passer la vraie feuille devant (z-index 3
  contre 2). Les mots du manifeste s'éteignent à 0,5 (encre) ou 0,7 (vin), sauf le fragment retenu ;
  la quatrième de couverture (`#act-contact`) monte pendant que le manifeste recule (échelle 0,94).
  Ses blocs sont verrouillés (`DUR.editorial`, `EASE.reveal`), réarmés quand ils ressortent par le
  bas. L'acte émet `gd:contact` entre `top 52%` et `bottom 48%`.

## 7. Règles du projet

- **D1 — Texte verrouillé, géométrie scrubée.** Ouvertures, volets, pages et images suivent le
  scroll. Titres, phrases, légendes et lignes de liste se révèlent dans le temps quand leur seuil est
  franchi (lignes masquées, ≈ 0,8–1,0 s, `expo.out`, décalage ≈ 0,06–0,08), restent, puis sortent
  vite (≈ 0,25–0,4 s), avec hystérésis. Un visiteur arrêté ne voit jamais un titre à moitié masqué.
  Exceptions : raccords figés et texte dont le mouvement est la chorégraphie (le nom sur l'ouverture).
- **D2 — Une grammaire de survol, deux vitesses.** Accusé en `--dur-ack` (couleur, opacité, voisins
  atténués par `:has()` vers 0,35–0,5) ; geste en `--dur-flourish` (zoom d'image ≈ 1,06, remplissage,
  étiquette roulée). Appel principal : étiquette roulée ou remplissage inversé, jamais une teinte
  pâle. Lien : soulignement en `scaleX` depuis la gauche. Média : zoom contenu dans son cadre, sans
  reflet. Chaque `:hover` a son `:focus-visible` ; tout élément touchable répond à l'appui en 140 à
  300 ms.
- **D3 — Un seul motif de raccord : l'ouverture.** Un `clip-path: inset()` qui s'ouvre depuis un
  filet. Hors film, révélation d'image : `inset(0 0 100% 0)` → `inset(0)` en ≈ 1,0–1,2 s, l'image
  passant d'une échelle ≈ 1,12–1,15 à 1. L'iris circulaire du carnet est la seule exception.
- **D4 — Le curseur ne parle que là où il a quelque chose à dire.** Curseur natif au repos ; viseur
  seulement sur `[data-cursor]`, pour une action réelle (`drag` là où l'on peut glisser).
- **D5 — Budget de scroll.** Quelque chose répond visiblement à chaque tiers d'écran défilé ; aucune
  tenue immobile au-delà d'un demi-écran. Une longueur hors `SCROLL.*` se surcharge dans l'acte.
- **D6 — Plancher typographique et langues.** Rien de lisible sous 11 px sur desktop, 12 px sur
  mobile. fr, en et ko sont trois compositions : vérifier les coupes de titres dans chaque langue
  (`text-wrap: balance` ou coupes voulues dans le contenu) ; le coréen garde ses mots entiers.
- **D7 — Accessibilité.** Un seul `h1` ; chaque acte est une région nommée ; un texte découpé n'est lu
  qu'une fois ; focus visible partout ; une variante réduite pour tout ajout.
- **D8 — La fluidité avant les fonctionnalités.** Un temps lourd se simplifie avant tout ajout. Juger
  sauts, flashs et retards sur un vrai défilement enregistré.

Raccords figés : `NotebookFrame` (ouverture ↔ carnet), le cadre « Sélection » (carnet ↔ Sélection),
`JourneyOpeningFrame` (pont ↔ Parcours), `ExpertiseOpeningFrame` (Parcours ↔ Expertise), la page du
manifeste (Expertise ↔ Contact). Géométrie, corps, approche et couleur n'y changent jamais d'un seul
côté ; vérifier la couture dans les deux sens après toute retouche. Le tirage de `NotebookFrame` et
celui du feuillet 0 sont dimensionnés en unités de conteneur (`cqw`, `cqh`), plafonnés par la
hauteur, et leur folio repose sur le filet de marge : la couture tient de 320 × 568 à 1920 × 1080.
Sous 1024 px, `--proof-w` donne la même largeur au tirage Yuna et à ses jumeaux (preuve du carnet,
cadre figé, image du projet).

Libellés : le texte visible vient de `src/content/index.ts` en trois langues ; un libellé de mise en
scène propre à un acte vit dans une constante `Record<Locale, string>` locale (`LABELS` de
l'ouverture, `VERBS` du curseur).

## 8. Règles pratiques

1. **Jamais de scrub codé en dur.** `SCRUB.narrative` (film), `SCRUB.rail` (rail), `SCRUB.exact`
   (jauge). Toute autre valeur est ramenée à 0,3, et ignorée en mode `direct` : rien ne doit dépendre
   d'un retard de scrub. Timeline scrubée en `ease: 'none'`, easings libres par tween à l'intérieur.
2. **Verrouiller le texte.** Ouverture : machine à états `evaluate` (hystérésis `HYST` 0,04, délai
   `LATCH_DELAY` 0,08) ; lignes `SplitText` à masque, `autoSplit`, `aria: 'auto'` pour h1–h3 et
   `'none'` sinon ; titre `yPercent` 128 → 0 en 0,95 s (décalage 0,1), phrase 116 → 0 en 0,78 s
   (0,06), sortie 0,3 s en opacité ; un saut de plus de 1,2 pose l'état sans animation. Carnet : 0,9 s
   `expo.out` à l'entrée, 0,3 s `power2.in` à la sortie. Parcours et Expertise : verrou CSS par
   `data-active`, le terme actif passant d'un flou de 7 ou 9 px au net en 1,2 s.
3. **Écrire pendant un scrub sans fuite**, sur le modèle d'`ActJourney` :

   ```ts
   const updateFocus = () => {
     if (gsapReverting()) return; // le contexte se défait : ne rien peindre
     context.ignore(paintFocus);  // gsap.set hors contexte, à chaque image
   };
   ```

   Enregistré dans le contexte, un `gsap.set` lancé depuis un `onUpdate` s'y accumulerait à chaque
   image, puis serait rejoué à l'envers au changement de breakpoint. Contrepartie : le nettoyage du
   `matchMedia` remet à plat ce que `paintFocus` a écrit (`clearProps` sur entrées, encres, médias,
   piste, progression) et l'état actif (`data-active`, `tabindex`, `aria-current`).
4. **Mouvement réduit.** `useReducedMotion()` rend `false` au rendu serveur et au premier rendu : on
   ne retire du mouvement que lorsqu'il devient vrai, sans ajouter de contenu. Pas de Lenis, de
   curseur, d'aimant ni de fondu entre langues ; `base.css` ramène animations et transitions à
   0,01 ms. L'ouverture déverrouille et émet `gd:ready` aussitôt, `ReducedStory` montre quatre panneaux
   fixes ; `ReducedProcess` est toujours rendu, basculé en CSS ; les autres actes sortent de leur
   branche `isReduced` sur l'état final.
5. **Breakpoints.** Uniquement les chaînes `MQ`, dans `gsap.matchMedia()` comme en CSS (1024 px). La
   capsule a un palier propre à 1200 px.

## 9. QA

`?visualqa` dans l'URL expose `window.__VISUAL_QA__` :

- `snapshot()` : mouvement réduit, `scrollY`, nombre de triggers, et pour chaque film `start`, `end`,
  `time`, `duration`, `states` ;
- `seek(film, état | temps)` : défile vers l'état et rend la position (erreur si film ou état
  inconnu) ;
- `triggers()` : id, classe locale du déclencheur, bornes, progression cible et rendue, scrub déclaré
  et lissage actif, pin, actif ;
- `engine()` : état de Lenis et mode du gouverneur ; `ease(nom)` et `eases()` pour les courbes.

Films enregistrés hors mouvement réduit : `opening` (hero, develop, social, moodboard, planning,
direction, screen, feed, focus, story, campaign, immersion, print, paper, seam), `notebook` (entry,
sheet, intention, method, decision, campaign, vault, selection, seam), `manifesto` (seated, quiet) et
`cover` (rising, seated).

Vérifier un raccord : `seek` sur l'état voisin, puis capturer par petits pas à l'aller et au retour
sur la même plage. Un film scrubé donne des images identiques dans les deux sens ; près d'un seuil de
texte verrouillé, un écart est normal (hystérésis). Au repos, `triggers()` montre une progression
rendue égale à la cible. Tester aussi molette et toucher, l'arrivée au milieu d'un acte depuis loin,
un redimensionnement desktop ↔ mobile, les trois langues.

`scripts/qa.mjs` (Playwright, serveur sur `http://localhost:3000` par défaut) : préréglages
`opening`, `scroll [--mobile]`, `viewports`, `reduced`, `reverse`,
`chapter --from=<vh> --vh=<vh> --steps=<n> [--fast] [--reverse] [--mobile]` (par défaut le film
d'ouverture entier : 8,74 écrans, × 0,74 en mobile) ; options `--url`, `--locale`, `--out`,
`--console`. Captures dans `docs/qa/`, ignoré par git.

## 10. Écarts connus

- `MOBILE_SCROLL_RATIO` vaut 0,7 ; l'ouverture et le carnet utilisent 0,74.
- Le mouvement a été mesuré dans Chromium sans tête, en rendu logiciel : la fluidité réelle reste à
  confirmer sur appareil (Safari macOS et iOS, Firefox, Android d'entrée de gamme).
