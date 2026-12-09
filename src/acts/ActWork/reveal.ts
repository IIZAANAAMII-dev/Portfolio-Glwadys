'use client';

import { gsap, SPLIT_KEEP_NBSP, SplitText } from '@/lib/gsap';
import { DUR, EASE, STAGGER } from '@/lib/motion';

/**
 * Révélations « verrouillées » de l'acte Projets.
 *
 * Un texte de lecture n'est jamais lié au scrub : il entre une fois, en temps
 * réel, puis tient. Il n'est rembobiné que lorsqu'il est invisible (hors champ
 * ou sous un cache), pour pouvoir rejouer proprement au passage suivant.
 */
export interface Latch {
  readonly shown: boolean;
  /** Joue l'entrée ; `immediate` pose l'état final sans transition. */
  show: (immediate?: boolean) => void;
  /** Rembobine sans transition : à n'appeler que lorsque le bloc est invisible. */
  hide: () => void;
}

/** Seuils d'une révélation, dans l'unité du pilote (pixels de scroll ou progression). */
export interface Cue {
  latch: Latch;
  showAt: number;
  hideAt: number;
  /** Au-delà, le bloc est déjà passé : inutile d'animer ce que personne ne voit. */
  pastAt: number;
}

/**
 * Évalue une feuille de repères. `immediate` sert aux refresh et aux
 * atterrissages en cours d'acte : l'état juste, sans rejouer d'entrée.
 */
export function runCues(cues: readonly Cue[], position: number, immediate: boolean): void {
  for (const cue of cues) {
    if (position >= cue.showAt) {
      if (!cue.latch.shown) cue.latch.show(immediate || position > cue.pastAt);
      else if (immediate) cue.latch.show(true);
    } else if (position < cue.hideAt && cue.latch.shown) {
      cue.latch.hide();
    }
  }
}

/* Les entrées vivent dans des timelines en pause : un délai porté par la
   position survit aux rembobinages, contrairement à `delay` sur un tween. */
function latchOf(animation: () => gsap.core.Animation | undefined): Latch {
  let shown = false;
  return {
    get shown() {
      return shown;
    },
    show(immediate = false) {
      shown = true;
      const anim = animation();
      if (!anim) return;
      if (immediate) anim.progress(1).pause();
      else if (anim.progress() < 1) anim.play();
    },
    hide() {
      shown = false;
      animation()?.pause(0);
    },
  };
}

/** Plusieurs révélations pilotées comme une seule. */
export function latchAll(...latches: Latch[]): Latch {
  return {
    get shown() {
      return latches[0]?.shown ?? false;
    },
    show(immediate = false) {
      latches.forEach((latch) => latch.show(immediate));
    },
    hide() {
      latches.forEach((latch) => latch.hide());
    },
  };
}

interface LineOptions {
  delay?: number;
  /** Ordre de la cascade : `end` quand le cache se retire par le bas. */
  from?: 'start' | 'end';
  /** Course des lignes en % de leur hauteur ; les titres serrés ont besoin de plus. */
  travel?: number;
  /** `auto` pour un titre (aria-label), `none` pour un paragraphe : le texte reste lu tel quel. */
  aria?: 'auto' | 'none';
}

/** Lignes montant derrière leur masque. Se recoupe seul aux changements de largeur et de fonte. */
export function latchLines(element: HTMLElement, options: LineOptions = {}): Latch {
  const { delay = 0, from = 'start', travel = 112, aria = 'none' } = options;
  let anim: gsap.core.Timeline | undefined;
  const latch = latchOf(() => anim);

  SplitText.create(element, {
    ...SPLIT_KEEP_NBSP,
    type: 'lines',
    mask: 'lines',
    linesClass: 'wk-line',
    autoSplit: true,
    aria,
    onSplit(self) {
      const count = Math.max(1, self.lines.length);
      anim = gsap.timeline({ paused: true }).fromTo(
        self.lines,
        { yPercent: travel },
        {
          yPercent: 0,
          duration: DUR.editorial + 0.1,
          ease: EASE.reveal,
          stagger: { amount: Math.min(STAGGER.base * (count - 1), 0.32), from },
        },
        delay,
      );
      // Recoupe pendant que le bloc est visible : on reste sur l'état final.
      if (latch.shown) anim.progress(1);
      return anim;
    },
  });

  return latch;
}

interface RiseOptions {
  delay?: number;
  y?: number;
  stagger?: number;
  duration?: number;
}

/** Petits éléments : légère montée et apparition, en cascade courte. */
export function latchRise(targets: readonly Element[], options: RiseOptions = {}): Latch {
  const { delay = 0, y = 14, stagger = STAGGER.tight, duration = DUR.editorial } = options;
  if (targets.length === 0) return latchOf(() => undefined);
  const anim = gsap
    .timeline({ paused: true })
    .fromTo(
      targets,
      { y, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration, ease: EASE.reveal, stagger },
      delay,
    );
  return latchOf(() => anim);
}

interface RuleOptions {
  delay?: number;
  axis?: 'x' | 'y';
  stagger?: number;
}

/** Filet tracé depuis son origine : gauche pour un horizontal, haut pour un vertical. */
export function latchRule(targets: readonly Element[], options: RuleOptions = {}): Latch {
  const { delay = 0, axis = 'x', stagger = STAGGER.tight } = options;
  if (targets.length === 0) return latchOf(() => undefined);
  const prop = axis === 'x' ? 'scaleX' : 'scaleY';
  const anim = gsap
    .timeline({ paused: true })
    .fromTo(
      targets,
      { [prop]: 0, transformOrigin: axis === 'x' ? 'left center' : 'center top' },
      { [prop]: 1, duration: DUR.editorial, ease: EASE.editorial, stagger },
      delay,
    );
  return latchOf(() => anim);
}

/** Compteur : la bande de deux valeurs remonte d'une ligne. */
export function latchRoll(strips: readonly Element[], options: { delay?: number } = {}): Latch {
  const { delay = 0 } = options;
  if (strips.length === 0) return latchOf(() => undefined);
  const anim = gsap
    .timeline({ paused: true })
    .fromTo(
      strips,
      { yPercent: 50 },
      { yPercent: 0, duration: DUR.editorial, ease: EASE.editorial },
      delay,
    );
  return latchOf(() => anim);
}

interface PlateOptions {
  delay?: number;
  /** Bord d'où s'ouvre le diaphragme. */
  from?: 'top' | 'bottom';
}

/**
 * Révélation maison d'une image : la fenêtre s'ouvre depuis un filet pendant
 * que l'image, légèrement agrandie, se pose. L'ombre et la légende suivent.
 */
export function latchPlate(figure: HTMLElement, options: PlateOptions = {}): Latch {
  const { delay = 0, from = 'top' } = options;
  const windowEl = figure.querySelector<HTMLElement>('[data-plate-window]');
  const inner = figure.querySelector<HTMLElement>('[data-plate-inner]');
  const shadow = figure.querySelector<HTMLElement>('[data-plate-shadow]');
  const caption = figure.querySelector<HTMLElement>('[data-plate-caption]');
  if (!windowEl || !inner) return latchOf(() => undefined);

  const closed = from === 'top' ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)';
  const anim = gsap
    .timeline({ paused: true })
    .fromTo(
      windowEl,
      { clipPath: closed },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: DUR.cinematic - 0.1, ease: EASE.editorial },
      delay,
    )
    .fromTo(
      inner,
      { scale: 1.14 },
      { scale: 1, duration: DUR.cinematic, ease: EASE.move },
      delay,
    );
  if (shadow) {
    anim.fromTo(
      shadow,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: DUR.base, ease: EASE.scrub },
      delay + 0.3,
    );
  }
  if (caption) {
    anim.fromTo(
      caption,
      { y: 10, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: DUR.editorial, ease: EASE.reveal },
      delay + 0.4,
    );
  }
  return latchOf(() => anim);
}
