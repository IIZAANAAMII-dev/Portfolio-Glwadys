# Direction créative

Ce que le site doit faire ressentir, et les règles visuelles qui le tiennent. Les valeurs viennent de
`src/styles/tokens.css` et `src/content/index.ts` ; le mouvement est décrit dans
[`motion-system.md`](motion-system.md).

## 1. Thèse

Glwadys Dalleau : social media, création de contenu, communication de marque, entre Paris et Seoul.
Une phrase tient tout le site, et l'expérience doit la démontrer plutôt que l'afficher :

> Je transforme les marques en histoires dont on se souvient.

D'où l'ordre du récit : on voit d'abord le contenu fini, puis ce qui le tient, puis le système qui le
produit, puis les preuves, le chemin parcouru, le savoir-faire et la conviction. Ce que le visiteur
doit comprendre sans qu'on l'écrive : elle ne « fait pas des posts », elle construit des récits de
marque.

## 2. Concept : un magazine monté comme un film

Le site est une édition (« Portfolio 2026 », actes numérotés, folios, « N° 404 » jusque sur la page
introuvable) projetée comme un film : chambre noire, photogrammes, écran, tirage, obturateur entre
les actes. Couverture, planche contact, carnet relié, index, quatrième de couverture : jamais une
interface de logiciel.

- Registre : luxe éditorial, magazine de mode, numérique contemporain, atelier.
- Trois mots de garde : **tenu**, **tranchant**, **silencieux**.
- Féminin par la finesse, le contraste typographique et la retenue ; jamais par le rose, l'arrondi
  ou le décor.
- La dimension coréenne passe par l'ouverture : l'axe « Paris ↔ Seoul », l'horloge double du
  Contact, la version coréenne, une sensibilité de blanc, de silence et d'asymétrie. Aucun drapeau,
  aucun hangeul décoratif.
- Le visiteur ne lit jamais un terme technique (« pinned », « scroll to explore », « immersive
  experience », « ScrollTrigger ») : les effets se ressentent.

## 3. Palette

| Token | Valeur | Rôle |
| --- | --- | --- |
| `--ivory` | `#faf8f6` | pages claires, feuilles |
| `--paper` | `#efeae6` | contre-pages, seconde feuille (`--paper-deep`) |
| `--warm-taupe` | `#b7a5a1` | tirages chauds, accents mats (`--blush`) |
| `--ink` | `#24242a` | texte sur clair, actes sombres |
| `--charcoal` | `#2e2b2e` | médias sombres (`--graphite`) |
| `--champagne` | `#d0ad72` | filets, fil, index, texte d'accent sur sombre |
| `--antique-gold` | `#986738` | détail patrimonial, jamais en corps de texte |
| `--rich-wine` | `#9b495c` | accent identitaire, texte d'accent sur clair (`--bordeaux`, `--oxblood`) |
| `--espresso` | `#3d2c31` | matière, ombre chaude |
| `--wood-brown` | `#2c2327` | la table : fond de page, dos du Contact |

- Ni noir ni blanc purs. Le film d'ouverture a ses propres teintes locales : encre `#0b0908`, vin
  `#592027` et `#2c0f13`.
- `--accent-text` vaut champagne sur sombre et vin sur clair ; jamais champagne ni taupe en texte
  sur clair (contraste d'environ 2:1).
- Trois niveaux de texte sur chaque surface : corps à 0,9, discret à 0,72, effacé à 0,5 (décor
  seulement, jamais d'information).
- Une surface par acte (`.surface-paper`, `-paper-deep`, `-ink`, `-bordeaux`, `-wood`). Les
  chapitres se signalent par un changement de lumière posé sur un raccord, jamais par une étiquette.

Partition : ouverture à l'encre, la salle vire au vin, puis la lumière revient depuis le tirage du
carnet ; le carnet, premier acte clair, en ivoire, se ferme sur le cadre sombre « Sélection » ;
Yuna sur ivoire, MGC sur papier, le Comptoir sur bordeaux, le pont sur bordeaux traversé d'un fil
champagne ; le Parcours sur le bois, sous une lueur champagne, jusqu'au feuillet ivoire ;
l'Expertise en feuille ivoire sur la table ; le Contact en feuilles de papier posées sur le bois.

## 4. Typographie

| Voix | Rôle |
| --- | --- |
| **Bodoni Moda** (romain et vraie italique, axe `opsz`) | display : nom, titres, mots de bascule |
| **Inter Tight** (400–700) | navigation, dates, labels, légendes, corps, chiffres |
| **Kalam** | notes manuscrites courtes ; jamais un paragraphe ni un grand titre |
| **Noto Sans KR** | police de lecture de `/ko` seulement, pas une quatrième voix |

| Token | Taille | Interlignage | Approche |
| --- | --- | --- | --- |
| `--t-display` | `clamp(2.75rem, 8vw, 8.5rem)` | 0.92 | -0.02em |
| `--t-title` | `clamp(1.75rem, 3.6vw, 3.25rem)` | 1.05 | -0.014em |
| `--t-lead` | `clamp(1.125rem, 1.7vw, 1.5rem)` | 1.42 | -0.01em |
| `--t-body` | `1rem` | 1.55 | — |
| `--t-meta` | `0.75rem` | 1.2 | +0.14em |
| `--t-micro` | `0.6875rem` (0.75rem sur mobile) | 1.2 | +0.18em (+0.115em sur mobile) |

- C'est le contraste d'échelle, du grand titre au micro, qui produit le luxe, pas l'ornement.
- Le Didone ne sert qu'en grand : aucun texte courant en Bodoni. Le corps optique suit la taille
  (`font-optical-sizing: auto`) : plus le titre est grand, plus ses déliés s'affinent.
- Approche négative au grand corps, positive sur les petites capitales. Le texte est saisi en casse
  naturelle ; les capitales sont un effet CSS (`.meta`, `.micro`).
- `text-wrap: balance` sur les titres, `pretty` sur le chapeau (34 caractères de mesure) ; chiffres
  tabulaires pour tout ce qui change (années, index, compteurs).
- Rien de lisible sous 11 px sur desktop, 12 px sur mobile. Les flèches se composent en Inter Tight.
- fr, en et ko sont trois compositions : coupes de titres vérifiées dans chaque langue, mots coréens
  jamais coupés.

## 5. Grille et matière

- Grille de 12 colonnes, gouttière `1.5rem`, marges `clamp(1.25rem, 4vw, 5rem)`. Elle est habitée
  puis brisée délibérément : compositions asymétriques, rien n'est centré par défaut, le vide est un
  choix. Un très grand titre peut sortir du cadre, jamais un texte porteur d'information.
- Filets capillaires plutôt qu'ombres de carte. Ombres de papier larges, chaudes, mates et peu
  opaques.
- Aucun `border-radius` sur une image ou une page.
- Les photographies sont traitées comme des tirages : noir et blanc ou chaleur tenue, contraste
  doux. Le ton `graphite` d'un média passe l'image en noir et blanc.
- Aucun voile ni grain posé par-dessus l'écran : la matière vient des tirages eux-mêmes, du papier
  et de ses ombres.
- Un ou deux gestes de papier par écran au plus (pli, tampon, note manuscrite) ; ils expliquent un
  état de travail, ce ne sont jamais des autocollants.

## 6. Le récit, acte par acte

1. **Accueil.** Chambre noire : le filet se trace, le tirage se développe sous une lumière vin. Le
   prénom s'écrit lettre à lettre, le tirage se déplie, puis le nom vient d'un seul geste, plus lent.
   « Portfolio 2026 », « Paris ↔ Seoul » et la phrase-thèse se posent ensuite.
2. **Le contenu.** L'image pousse jusqu'au plein cadre, trois photogrammes avancent. « Ce que l'on
   voit » (« Donner une forme à l'attention. ») bascule vers « Ce qui le tient » : Moodboard,
   Planning, Copy, Calendrier, Direction. « Le cadre guide. Le message reste. »
3. **Le contenu en situation.** La salle vire au vin, l'ouverture se referme sur un écran 9:16, sans
   téléphone dessiné. Quatre formats : Feed, Focus, Story, Campagne, chacun avec sa note.
4. **Dans le contenu.** L'écran se rouvre : la campagne devient la salle. « On ne regarde plus le
   contenu. On est dedans. » L'ouverture se referme sur le tirage du carnet et la lumière revient
   depuis lui.
5. **Le carnet.** Le seul acte clair : un livre relié dont la planche contact est la première page.
   « La matière, avant le choix. » Intention (« Retenir une image. Écarter le bruit. »), Système
   (Palette, Typographie, Ton, Message, Cadrage), puis La méthode : Audience, Positioning, Tone,
   Content, Planning, Campaign, chaque étape avec son tirage de preuve. Le dernier, la campagne Yuna,
   s'ouvre en iris sur « Sélection ».
6. **Sélection.** Trois projets, trois personnalités. Yuna Bijoux (Brest, 2022–2023) : joaillerie,
   silence, le geste et le détail. Marseille Girls Club (2024–2025) : communauté, un collage qui se
   redresse. Le Comptoir de Mathilde (Marseille) : épicerie fine, une matière en macro lente.
   Chaque dossier suit la même grille : décision de présentation, enjeu, direction, résultat,
   preuves. Les trois folios s'envolent vers le Parcours.
7. **Parcours.** « Des premiers contenus à la direction de marque. Six chapitres, un même fil. »
   Créer (2021), Raconter (2022), Structurer (2023), Expérimenter (2024), Rassembler (2025), Diriger
   (2026). Le chapitre actif fait sa mise au point, comme un objectif.
8. **Expertise.** Un index de sept planches, de Social Media à International ; les termes restent
   en anglais, leur contexte suit la langue. Note manuscrite : « Une audience, une place, une voix,
   un rythme. » La feuille se resserre et devient le manifeste.
9. **Manifeste et Contact.** « Construire une marque, c'est décider de ce que l'on retiendra. » Les
   mots s'éteignent, sauf « l'on retiendra. » ; en marge, « Le reste est du bruit. » La quatrième de
   couverture monte : « Créons quelque chose dont on se souvient. », l'étiquette « Écrire à
   Glwadys », un colophon (disponibilité, services, heure de Paris et de Seoul, FR · EN · KO,
   LinkedIn) et « Revenir au début ».

## 7. Grammaire de survol

Une seule grammaire, deux vitesses (D2) : un accusé en 180 ms (couleur, opacité, voisins atténués),
puis un geste en 850 ms (zoom d'image contenu dans son cadre, remplissage, étiquette qui roule) ;
l'appui répond en 140 ms. L'appel principal roule son étiquette ou se remplit en inversant le texte,
jamais une teinte pâle ; un lien tire son soulignement depuis la gauche ; une image grossit de 6 %
dans son cadre, sans reflet. Le curseur reste natif, sauf au-dessus d'un élément qui a quelque chose
à dire : un viseur à repères d'angle qui porte un verbe (Glisser, Lire, Ouvrir). Chaque survol
a son état de focus visible.

## 8. Le motif de l'ouverture

Une seule forme de raccord (D3) : l'ouverture rectangulaire, un `clip-path: inset()` qui s'ouvre
depuis un filet. Elle cadre le film d'ouverture, coupe entre les actes (l'obturateur se referme sur
la ligne médiane, carton de l'acte imprimé sur les lames), révèle les images hors du film
(`inset(0 0 100% 0)` → `inset(0)`) et ouvre même la page introuvable. L'iris circulaire qui fait
passer le tirage Yuna sur « Sélection » est la seule exception. Aucune autre forme de volet.

## 9. Ce que le site ne fait pas

Cartes de logiciel, grilles de cartes identiques, verre dépoli, dégradés violets ou bleus, blobs,
particules, néons, gros arrondis, ombres de carte, barres de compétences, nuages de logos,
carrousels, témoignages, apparitions en fondu montant partout, ressorts et rebonds, grain animé,
doré en aplat, noir ou blanc purs, texte centré par défaut, faux texte.

## 10. Trois tests

1. **La capture.** Une image fixe de l'acte tiendrait-elle comme page de magazine ?
2. **La soustraction.** Sans cet effet, le site serait-il meilleur ? Si oui, on le retire.
3. **La narration.** Ce mouvement dit-il quelque chose de Glwadys ? Sinon, il est décoratif.
