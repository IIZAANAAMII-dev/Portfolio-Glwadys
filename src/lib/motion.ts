/**
 * Grammaire de mouvement du site.
 * Référence : docs/motion-system.md
 *
 * Ce fichier est le miroir TypeScript des tokens de mouvement de tokens.css.
 * Toute valeur d'animation vient d'ici. Aucun nombre magique dans un acte.
 */

/** Easings. Chaque easing a un rôle et ne sert pas ailleurs. */
export const EASE = {
  /** Révélations : rapide, décidé, atterrissage net. */
  reveal: 'expo.out',
  /** Déplacements et entrées standard. */
  move: 'power3.out',
  /** Transitions entre actes, symétriques. */
  handoff: 'power2.inOut',
  /** Obligatoire sur tout ce qui est scrubé au scroll. */
  scrub: 'none',
  /** Les gestes rares et forts : portail, chaos→ordre. */
  editorial: 'power4.out',
  /** Fermeture d'obturateur : accélère vers le noir, la coupe tombe net. */
  cut: 'power2.in',
  /** Réouverture d'obturateur : part du filet, s'ouvre, se pose — le geste de l'ouverture du film. */
  aperture: 'power3.inOut',
} as const;

/** Durées. Aucune animation ne dépasse `cinematic`. */
export const DUR = {
  snap: 0.35,
  base: 0.6,
  editorial: 0.9,
  cinematic: 1.2,
} as const;

/**
 * Coupe d'obturateur entre deux actes (navigation, lien profond, langue).
 * Fermeture brève, tenue juste assez longue pour lire le carton, réouverture
 * ample : l'œil accepte le noir s'il s'ouvre aussitôt sur l'image posée.
 */
export const CUT = {
  close: 0.3,
  hold: 0.24,
  open: 0.65,
  /** Reduced motion : un simple creux d'opacité, aller puis retour. */
  dip: 0.06,
  /** En deçà (en hauteurs d'écran), le trajet se fait en glissant, sans coupe. */
  near: 1.5,
} as const;

export const STAGGER = {
  tight: 0.06,
  base: 0.09,
} as const;

/**
 * Valeurs de scrub = lissage appliqué quand le scroll est NATIF (doigt, clavier,
 * barre de défilement) : rien d'autre ne lisse alors la position.
 *
 * À la molette et au trackpad, Lenis lisse déjà le scroll : le moteur
 * (`lib/scrub.ts`) lie ces mêmes timelines directement à la position, pour ne
 * jamais empiler deux lissages. Les actes n'ont rien à savoir : ils déclarent
 * un token, le moteur choisit selon l'entrée réellement utilisée.
 *
 * Toute valeur numérique hors token est ramenée au plafond `narrative`.
 */
export const SCRUB = {
  /** Séquences narratives. */
  narrative: 0.3,
  /** Rails horizontaux : un cran plus direct. */
  rail: 0.24,
  /** Portail, jauge de progression : liaison 1:1 quelle que soit l'entrée. */
  exact: true,
} as const;

/**
 * Glisse de Lenis (secondes, expo-out) après le DERNIER événement molette.
 * `notch` : crans espacés d'une souris, chaque cran doit fondre dans le suivant.
 * `stream` : flux dense d'un trackpad, qui porte déjà sa propre inertie.
 */
export const GLIDE = {
  notch: 0.8,
  stream: 0.4,
} as const;

/** Contextes de `gsap.matchMedia()`. */
export const MQ = {
  desktop: '(min-width: 1024px)',
  mobile: '(max-width: 1023px)',
  /** Pointeur fin réellement disponible : condition du curseur custom. */
  finePointer: '(min-width: 1024px) and (pointer: fine)',
  reduced: '(prefers-reduced-motion: reduce)',
} as const;

/**
 * Budget de scroll par acte, en pourcentage de la hauteur du viewport.
 * Défini avant le build (docs/motion-system.md) pour que la longueur totale
 * reste tenue. Le sens de correction par défaut est vers le bas.
 */
export const SCROLL = {
  hero: 180,
  social: 368,
  phone: 576,
  immersion: 408,
  contactSheet: 200,
  moodboard: 200,
  strategy: 230,
  journey: 390, // Six distinct cinematic beats, paced to remain readable.
  expertise: 460, // Seven full editorial chapter readings, then one paper handoff.
} as const;

/** Le mobile recompose et raccourcit : ~70 % du budget desktop. */
export const MOBILE_SCROLL_RATIO = 0.7;

/** `+=Nvh` pour un ScrollTrigger, ajusté au contexte. */
export function scrollLength(vh: number, isMobile = false): string {
  const value = isMobile ? Math.round(vh * MOBILE_SCROLL_RATIO) : vh;
  return `+=${value}%`;
}
