'use client';

import { useEffect, type ReactNode } from 'react';
import Lenis, { type VirtualScrollData } from 'lenis';

import { readActPlace, resolveTargetY, type ActPlace } from '@/lib/acts';
import { gsap, ScrollTrigger } from '@/lib/gsap';
import { GLIDE } from '@/lib/motion';
import { isScrollLocked, registerLenis, restoreScroll } from '@/lib/scrollControl';
import { keyBelongsToControl, SCROLL_KEYS } from '@/lib/scrollKeys';
import { setScrubMode, settleScrubs, startScrubGovernor } from '@/lib/scrub';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { registerVisualEngine } from '@/lib/visualQa';

/** Écart entre deux événements molette : flux dense (trackpad) ↔ crans espacés (souris). */
const DENSE_MS = 20;
const SPARSE_MS = 64;
/** Fin de scroll : la lecture est relevée (acte + fraction) pour survivre à un redimensionnement. */
const PLACE_DELAY = 160;
/** La page a changé de hauteur hors refresh : on laisse les changements voisins se regrouper. */
const GROWTH_DELAY = 120;

/**
 * Moteur de scroll + pont GSAP.
 *
 * Règle : une seule étape de lissage par entrée.
 * - Molette / trackpad : Lenis lisse la position, les films la suivent en
 *   direct (`lib/scrub.ts`). Deux lissages empilés donnaient l'effet « miel »
 *   et une image en retard sur son pin à chaque raccord.
 * - Doigt, clavier, barre de défilement : scroll natif, scrub numérique court.
 *
 * Lenis 1.3 : `duration` l'emporte sur `lerp` dès qu'elle est fournie et
 * `touchMultiplier` n'agit qu'avec `syncTouch`. La config ne garde donc qu'un
 * modèle : une glisse expo-out bornée, plus courte quand le flux est dense.
 *
 * Le câblage `lenis.on('scroll', ScrollTrigger.update)` + ticker GSAP est
 * obligatoire : sans lui, ScrollTrigger et Lenis se désynchronisent et tous les
 * pins dérivent.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    // Ces événements publics de GSAP 3.15 sont absents de ses déclarations TS.
    const mediaEvents = gsap as typeof gsap & {
      addEventListener: (event: 'matchMediaInit' | 'matchMedia', callback: () => void) => void;
      removeEventListener: (event: 'matchMediaInit' | 'matchMedia', callback: () => void) => void;
    };
    const refreshState = ScrollTrigger as typeof ScrollTrigger & { isRefreshing?: boolean };
    let observedY = window.scrollY;
    // Où en est la lecture (acte + fraction), relevée au repos avec la taille
    // d'écran du moment. Une position en pixels ne survit pas à un
    // redimensionnement : les films sont mesurés en hauteurs d'écran, la même
    // valeur tomberait dans un autre acte.
    let place: (ActPlace & { w: number; h: number }) | null = null;
    let placeTimer = 0;
    let switching = false;
    let frame = 0;

    const notePlace = () => {
      if (switching || refreshState.isRefreshing || isScrollLocked()) return;
      const read = readActPlace();
      place = read ? { ...read, w: window.innerWidth, h: window.innerHeight } : null;
    };
    const observe = () => {
      if (!switching && !refreshState.isRefreshing) observedY = window.scrollY;
      window.clearTimeout(placeTimer);
      placeTimer = window.setTimeout(notePlace, PLACE_DELAY);
    };
    const backToPlace = () => {
      const y = place ? resolveTargetY(place.id, place.ratio) : null;
      if (!place || y === null) return false;
      if (Math.abs(y - window.scrollY) > 1) restoreScroll(y);
      place = { ...place, w: window.innerWidth, h: window.innerHeight };
      return true;
    };

    const beforeMedia = () => { switching = true; };
    const afterMedia = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // matchMedia démonte puis remesure les pins en passant par scroll=0 :
        // on revient au même endroit du même acte, sinon à la dernière position vue.
        if (!isScrollLocked() && !backToPlace()) restoreScroll(observedY);
        // Les films recréés se posent sur leur état final, sans rattrapage visible.
        settleScrubs();
        switching = false;
        observedY = window.scrollY;
      });
    };
    const pageHeight = () => document.documentElement.scrollHeight;
    // Hauteur de la page au dernier refresh : toutes les bornes de ScrollTrigger
    // ont été mesurées sur elle.
    let measured = pageHeight();
    let growthTimer = 0;

    // Remesure après un changement de taille d'écran : même acte, même fraction.
    // Taille inchangée (polices, images) : la position est laissée telle quelle.
    const onRefresh = () => {
      measured = pageHeight();
      if (switching || isScrollLocked() || !place) return;
      if (place.w === window.innerWidth && place.h === window.innerHeight) return;
      if (backToPlace()) settleScrubs();
      observedY = window.scrollY;
    };
    // Un acte qui change de hauteur après coup (mise en page reduced motion posée
    // après le montage, police tardive) laisse sinon des bornes périmées : sous
    // reduced motion, la capsule passait en mode Contact au milieu du Parcours.
    const remeasure = () => {
      if (switching || refreshState.isRefreshing || Math.abs(pageHeight() - measured) <= 1) return;
      ScrollTrigger.refresh();
    };
    const growth = new ResizeObserver(() => {
      if (switching || refreshState.isRefreshing || Math.abs(pageHeight() - measured) <= 1) return;
      window.clearTimeout(growthTimer);
      growthTimer = window.setTimeout(remeasure, GROWTH_DELAY);
    });

    notePlace();
    window.addEventListener('scroll', observe, { passive: true });
    ScrollTrigger.addEventListener('refresh', onRefresh);
    mediaEvents.addEventListener('matchMediaInit', beforeMedia);
    mediaEvents.addEventListener('matchMedia', afterMedia);
    growth.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(placeTimer);
      window.clearTimeout(growthTimer);
      growth.disconnect();
      window.removeEventListener('scroll', observe);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      mediaEvents.removeEventListener('matchMediaInit', beforeMedia);
      mediaEvents.removeEventListener('matchMedia', afterMedia);
    };
  }, []);

  useEffect(() => {
    // Reduced motion : scroll natif, aucun Lenis monté, aucun film scrubé.
    if (reduced) return;

    let alive = true;
    let cadence: number = SPARSE_MS;
    let lastWheel = 0;

    const lenis = new Lenis({
      duration: GLIDE.notch,
      smoothWheel: true,
      wheelMultiplier: 1,
      // Lu par Lenis à CHAQUE événement : la glisse suit la cadence réelle.
      // Un trackpad porte déjà son inertie ; le lisser longuement l'engluerait.
      virtualScroll: ({ event }: VirtualScrollData) => {
        if (event.type !== 'wheel') return true;
        const now = performance.now();
        cadence += (Math.min(now - lastWheel, SPARSE_MS) - cadence) * 0.35;
        lastWheel = now;
        const sparse = gsap.utils.clamp(0, 1, (cadence - DENSE_MS) / (SPARSE_MS - DENSE_MS));
        lenis.options.duration = GLIDE.stream + (GLIDE.notch - GLIDE.stream) * sparse;
        return true;
      },
    });
    registerLenis(lenis);
    registerVisualEngine(lenis);

    // Sans souris ni trackpad possibles, tout scroll sera natif.
    const stopGovernor = startScrubGovernor(ScrollTrigger.isTouch === 1 ? 'eased' : 'direct');

    const onScroll = () => {
      // Le mode suit l'entrée réellement à l'œuvre, avant la mise à jour des films.
      if (lenis.isScrolling === 'smooth') setScrubMode('direct');
      else if (lenis.isScrolling === 'native') setScrubMode('eased');
      ScrollTrigger.update();
    };
    lenis.on('scroll', onScroll);

    // Le doigt et le clavier défilent en natif : le mode bascule dès l'entrée,
    // pour que la toute première mise à jour soit déjà lissée.
    const onTouch = () => setScrubMode('eased');
    const onKey = (event: KeyboardEvent) => {
      if (!SCROLL_KEYS.has(event.key) || event.altKey || event.ctrlKey) return;
      if (keyBelongsToControl(event)) return;
      // Une glisse encore en cours réécrirait la position : le clavier serait avalé.
      if (!lenis.isStopped && lenis.isScrolling === 'smooth') {
        lenis.stop();
        lenis.start();
      }
      setScrubMode('eased');
    };
    window.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    window.addEventListener('keydown', onKey, { capture: true });

    // Une seule horloge. Lenis passe AVANT le rendu de GSAP : la position du
    // jour et les tweens qui en dépendent sortent dans la même frame.
    const raf = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(raf, false, true);
    // Onglet resté caché : GSAP ne doit pas « rattraper » le temps perdu.
    gsap.ticker.lagSmoothing(0);

    // Lenis ne remesure la page que 250 ms après un changement de taille :
    // sa limite doit suivre chaque refresh, sinon la fin du film est inatteignable.
    const onRefresh = () => lenis.resize();
    ScrollTrigger.addEventListener('refresh', onRefresh);

    // Les pins mesurent le layout : il doit être stabilisé (polices comprises).
    void document.fonts?.ready.then(() => {
      if (alive) ScrollTrigger.refresh();
    });

    return () => {
      alive = false;
      window.removeEventListener('touchstart', onTouch, { capture: true });
      window.removeEventListener('keydown', onKey, { capture: true });
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      lenis.off('scroll', onScroll);
      gsap.ticker.remove(raf);
      stopGovernor();
      lenis.destroy();
      registerLenis(null);
      registerVisualEngine(null);
    };
  }, [reduced]);

  return <>{children}</>;
}
