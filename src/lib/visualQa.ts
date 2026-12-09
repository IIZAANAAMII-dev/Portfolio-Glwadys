'use client';

import type Lenis from 'lenis';

import { gsap, ScrollTrigger } from './gsap';
import { restoreScroll } from './scrollControl';
import { getScrubMode, type ScrubMode } from './scrub';
import { filmScrollPosition } from './visualQaMath';

type Film = { timeline: gsap.core.Timeline; states: Readonly<Record<string, number>> };

interface TriggerProbe {
  id: string | null;
  /** Nom local (CSS module) de l'élément déclencheur, pour s'y retrouver. */
  trigger: string | null;
  start: number;
  end: number;
  /** Progression CIBLE (position de scroll) et progression RENDUE (image). */
  progress: number;
  rendered: number | null;
  /** Scrub déclaré par l'acte, puis lissage réellement actif (`true` = direct). */
  scrub: number | boolean | null;
  smoothing: number | true | null;
  pinned: boolean;
  active: boolean;
}

interface EngineProbe {
  mounted: boolean;
  scrolling: boolean | 'native' | 'smooth';
  stopped: boolean;
  animated: number;
  target: number;
  limit: number;
  duration: number | null;
  lerp: number | null;
  /** Lissage en vigueur : `direct` (Lenis lisse) ou `eased` (scroll natif). */
  scrub: ScrubMode;
}

interface VisualQA {
  snapshot: () => {
    reducedMotion: boolean;
    scrollY: number;
    triggerCount: number;
    films: Record<string, { start: number; end: number; time: number; duration: number; states: Readonly<Record<string, number>> }>;
  };
  seek: (film: string, state: string | number) => number;
  triggers: () => TriggerProbe[];
  engine: () => EngineProbe;
  /** Courbe lue par CE bundle GSAP, échantillonnée à ¼, ½, ¾ ; `null` si le nom
   *  est inconnu (GSAP retomberait alors en silence sur sa courbe par défaut). */
  ease: (name: string) => number[] | null;
  /** Courbes déclarées par les animations vivantes (tweens et `defaults`). */
  eases: () => string[];
}

declare global {
  interface Window { __VISUAL_QA__?: VisualQA }
}

/** QA-only registry. It drives the REAL scroll owner; it never forces a
 * paused animation to a state that the visitor cannot reach. No public UI
 * or renderer depends on it. matchMedia owners unregister on teardown. */
const films = new Map<string, Film>();
let engine: Lenis | null = null;

function isEnabled() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('visualqa');
}

/** `ActProcess-module__x1y2__stage` → `stage`. */
function localName(node: Element | undefined) {
  if (!node) return null;
  const first = node.classList[0];
  if (!first) return node.tagName.toLowerCase();
  return first.split('__').pop() ?? first;
}

function install() {
  if (!isEnabled() || window.__VISUAL_QA__) return;
  window.__VISUAL_QA__ = {
    snapshot: () => ({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      scrollY: window.scrollY,
      triggerCount: ScrollTrigger.getAll().length,
      films: Object.fromEntries([...films].map(([id, { timeline, states }]) => [id, {
        start: timeline.scrollTrigger?.start ?? 0,
        end: timeline.scrollTrigger?.end ?? 0,
        time: timeline.time(), duration: timeline.duration(), states,
      }])),
    }),
    seek: (id, state) => {
      const film = films.get(id);
      if (!film?.timeline.scrollTrigger) throw new Error(`Film not available: ${id}`);
      const time = typeof state === 'number' ? state : film.states[state];
      if (time === undefined) throw new Error(`Unknown state: ${id}/${state}`);
      const trigger = film.timeline.scrollTrigger;
      const y = filmScrollPosition(trigger.start, trigger.end, film.timeline.duration(), time);
      restoreScroll(y);
      ScrollTrigger.update();
      return y;
    },
    // Mesure du retard image/scroll : `progress` suit le scroll, `rendered`
    // est ce que la timeline affiche réellement à cet instant.
    triggers: () => ScrollTrigger.getAll().map((st) => {
      // `getTween()` rend 0 (et non un tween) quand le scrub est direct.
      const tween = st.getTween() as gsap.core.Tween | 0 | undefined;
      const scrub = st.vars.scrub ?? null;
      return {
        id: typeof st.vars.id === 'string' ? st.vars.id : null,
        trigger: localName(st.trigger),
        start: st.start,
        end: st.end,
        progress: st.progress,
        rendered: st.animation ? st.animation.totalProgress() : null,
        scrub,
        smoothing: tween ? tween.duration() : scrub ? true : null,
        pinned: Boolean(st.pin),
        active: st.isActive,
      };
    }),
    engine: () => ({
      mounted: Boolean(engine),
      scrolling: engine?.isScrolling ?? false,
      stopped: engine?.isStopped ?? false,
      animated: engine?.animatedScroll ?? window.scrollY,
      target: engine?.targetScroll ?? window.scrollY,
      limit: engine?.limit ?? document.documentElement.scrollHeight - window.innerHeight,
      duration: engine?.options.duration ?? null,
      lerp: engine ? engine.options.lerp : null,
      scrub: getScrubMode(),
    }),
    ease: (name) => {
      const curve = gsap.parseEase(name) as gsap.EaseFunction | undefined;
      return typeof curve === 'function' ? [0.25, 0.5, 0.75].map((t) => curve(t)) : null;
    },
    eases: () => {
      const names = new Set<string>();
      for (const child of gsap.globalTimeline.getChildren(true, true, true)) {
        const vars = child.vars as gsap.TweenVars & { defaults?: gsap.TweenVars };
        for (const ease of [vars.ease, vars.defaults?.ease]) {
          if (typeof ease === 'string') names.add(ease);
          else if (typeof ease === 'function') names.add('(fonction)');
        }
      }
      return [...names].sort();
    },
  };
}

export function registerVisualFilm(id: string, timeline: gsap.core.Timeline, states: Readonly<Record<string, number>>) {
  if (!isEnabled()) return () => {};
  install();
  const film = { timeline, states };
  films.set(id, film);
  return () => { if (films.get(id) === film) films.delete(id); };
}

/** Le moteur de scroll se déclare pour que la QA lise son état réel. */
export function registerVisualEngine(lenis: Lenis | null) {
  if (!isEnabled()) return;
  install();
  engine = lenis;
}
