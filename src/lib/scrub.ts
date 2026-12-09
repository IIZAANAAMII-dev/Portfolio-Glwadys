'use client';

import { gsap, ScrollTrigger } from './gsap';
import { SCRUB } from './motion';

/**
 * Gouverneur de scrub : UNE seule étape de lissage par type d'entrée.
 *
 * - `direct` : Lenis lisse déjà la position (molette, trackpad). Les timelines
 *   scrubées suivent le scroll sans tween intermédiaire : pin et image ne font
 *   qu'un, les raccords entre films tombent à la frame exacte.
 * - `eased`  : scroll natif (doigt, clavier, barre de défilement). Chaque
 *   timeline retrouve le scrub numérique déclaré par son acte ; il fond à
 *   l'approche d'une borne pour que le raccord reste exact malgré le lissage.
 *
 * Les actes ne déclarent que `SCRUB.narrative` / `SCRUB.rail`.
 */
export type ScrubMode = 'direct' | 'eased';

/** `scrubDuration()` existe dans ScrollTrigger 3.15, pas dans ses déclarations. */
type Governed = ScrollTrigger & { scrubDuration?: (value: number | boolean) => void };

/** Plafond du lissage natif : un scrub numérique hors token y est ramené. */
const EASED_CAP = Math.max(SCRUB.narrative, SCRUB.rail);
/** Rattrapage d'un tween encore en vol quand Lenis reprend la main. */
const CONVERGE = 0.08;
/** Plancher : en dessous d'une frame, GSAP traite la durée comme nulle. */
const FLOOR = 0.02;
/** Part d'écran, avant chaque borne, sur laquelle le lissage fond vers zéro. */
const SEAM_REACH = 0.6;
/** Au-delà de ce nombre d'écrans en UN événement natif, c'est un saut : on coupe. */
const LEAP = 1.2;

let mode: ScrubMode = 'direct';
let lastY = 0;
let leapt = false;
const converging = new Set<Governed>();

/** `getTween()` rend 0 (et non un tween) quand le scrub est direct. */
function tweenOf(st: ScrollTrigger) {
  return (st.getTween() as gsap.core.Tween | 0 | undefined) || null;
}

function inFlight(tween: gsap.core.Tween) {
  return !tween.paused() && tween.progress() < 1;
}

/** Lissage natif voulu par l'acte ; 0 = lien direct déclaré (`SCRUB.exact`). */
function declared(st: ScrollTrigger) {
  const value = st.vars.scrub;
  return typeof value === 'number' && value > 0 ? Math.min(value, EASED_CAP) : 0;
}

function release(st: Governed, tween: gsap.core.Tween) {
  if (st.scrubDuration) st.scrubDuration(true);
  else tween.duration(FLOOR);
}

function drain() {
  converging.forEach((st) => {
    const tween = tweenOf(st);
    if (tween && inFlight(tween)) return;
    converging.delete(st);
    if (tween && mode === 'direct') release(st, tween);
  });
  if (!converging.size) gsap.ticker.remove(drain);
}

function bind(st: Governed) {
  const eased = declared(st);
  if (!eased) return;
  const tween = tweenOf(st);

  if (mode === 'eased') {
    converging.delete(st);
    if (!tween) st.scrubDuration?.(eased);
    else if (tween.duration() !== eased) tween.duration(eased);
    return;
  }
  if (!tween) return;
  if (inFlight(tween)) {
    // Couper un tween en vol ferait sauter l'image : il converge, puis se libère.
    tween.duration(CONVERGE);
    converging.add(st);
    gsap.ticker.add(drain);
  } else release(st, tween);
}

function apply() {
  (ScrollTrigger.getAll() as Governed[]).forEach(bind);
}

/**
 * Avant la mise à jour de ScrollTrigger : le lissage d'un film décroît
 * linéairement près de ses bornes. Sans cela l'image arrive en retard sur le
 * raccord et le film suivant « saute » de ce retard.
 */
function shape(y: number) {
  const reach = window.innerHeight * SEAM_REACH;
  for (const st of ScrollTrigger.getAll()) {
    const eased = declared(st);
    if (!eased) continue;
    const tween = tweenOf(st);
    if (!tween) continue;
    const edge = Math.min(y - st.start, st.end - y);
    if (edge <= 0) continue;
    const duration = Math.max(FLOOR, eased * Math.min(1, edge / reach));
    if (Math.abs(tween.duration() - duration) > 0.004) tween.duration(duration);
  }
}

/** Un film quitté est posé sur sa dernière frame : c'est elle que le raccord montre. */
function settleLeft() {
  for (const st of ScrollTrigger.getAll()) {
    if (st.isActive) continue;
    const tween = tweenOf(st);
    if (tween && inFlight(tween)) tween.progress(1);
  }
}

/** Après un saut : chaque scrub prend sa valeur finale, rien ne « rattrape » à l'écran. */
export function settleScrubs() {
  ScrollTrigger.update();
  for (const st of ScrollTrigger.getAll()) {
    const tween = tweenOf(st);
    if (tween && inFlight(tween)) tween.progress(1);
  }
}

// Phase de capture sur window : passe AVANT l'écouteur `document` de ScrollTrigger.
function beforeNativeUpdate() {
  const y = window.scrollY;
  const delta = Math.abs(y - lastY);
  lastY = y;
  if (mode !== 'eased') return;
  if (delta > window.innerHeight * LEAP) leapt = true;
  else shape(y);
}

// Phase de bouillonnement : ScrollTrigger vient de se mettre à jour.
function afterNativeUpdate() {
  if (mode !== 'eased') return;
  if (leapt) {
    leapt = false;
    settleScrubs();
  } else settleLeft();
}

export function getScrubMode() {
  return mode;
}

export function setScrubMode(next: ScrubMode) {
  if (next === mode) return;
  mode = next;
  apply();
}

/** Démarre le gouverneur ; rend son nettoyage. */
export function startScrubGovernor(initial: ScrubMode) {
  mode = initial;
  lastY = window.scrollY;
  leapt = false;
  apply();
  window.addEventListener('scroll', beforeNativeUpdate, { capture: true, passive: true });
  window.addEventListener('scroll', afterNativeUpdate, { passive: true });
  // Un changement de breakpoint recrée les triggers : ils reprennent le mode courant.
  ScrollTrigger.addEventListener('refresh', apply);

  return () => {
    window.removeEventListener('scroll', beforeNativeUpdate, { capture: true });
    window.removeEventListener('scroll', afterNativeUpdate);
    ScrollTrigger.removeEventListener('refresh', apply);
    gsap.ticker.remove(drain);
    converging.clear();
  };
}
