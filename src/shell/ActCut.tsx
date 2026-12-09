'use client';

import { useEffect, useRef } from 'react';

import {
  ACT_IDS,
  focusTarget,
  isActId,
  landingNode,
  readActPlace,
  recallRatio,
  rememberPlace,
  resolveTargetY,
} from '@/lib/acts';
import { gsap, ScrollTrigger } from '@/lib/gsap';
import { CUT, DUR, EASE, MQ } from '@/lib/motion';
import { glideScroll, isScrollLocked, restoreScroll, SHELL_EVENTS } from '@/lib/scrollControl';
import { keyBelongsToControl, SCROLL_KEYS } from '@/lib/scrollKeys';
import { settleScrubs } from '@/lib/scrub';

import styles from './ActCut.module.css';

interface Props {
  /** Intitulés des neuf actes, dans l'ordre du film (ceux de la navigation). */
  names: readonly string[];
}

type Phase = 'idle' | 'closing' | 'covered' | 'opening';

interface Destination {
  id: string;
  /** Fraction de l'acte à reprendre (rechargement, autre langue). */
  ratio?: number;
  /** Bas de page (touche Fin). */
  end?: boolean;
  /** Saut au clavier : ni focus déplacé, ni annonce. */
  quiet?: boolean;
  /** Changement de langue : on quitte la page une fois l'image masquée. */
  leave?: string;
}

/** Délai de grâce si l'Opening ne signale jamais qu'il est prêt. */
const READY_TIMEOUT = 6000;
/** Le saut est posé, mais `anticipatePin` lit encore la vitesse d'avant : on la laisse retomber. */
const SETTLE_MIN = 130;
const SETTLE_MAX = 600;
/** Attente maximale des images de l'acte d'arrivée avant de rouvrir. */
const PICTURES_MAX = 350;
/** Fin de scroll : l'URL et la mémoire de lecture suivent l'acte courant. */
const SYNC_DELAY = 260;

const FIRST_ACT = ACT_IDS[0];
const LAST_ACT = 'act-contact' satisfies (typeof ACT_IDS)[number];

const pad = (n: number) => String(n).padStart(2, '0');
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const samePath = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');
const maxScrollY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
const isReduced = () => window.matchMedia(MQ.reduced).matches;

/** Identifiant visé par un fragment d'URL, s'il désigne une destination du film. */
function targetOf(hash: string) {
  let id = hash.replace(/^#/, '');
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  if (id !== 'main' && !id.startsWith('act-')) return null;
  return document.getElementById(id) ? id : null;
}

function canTakeFocus(node: HTMLElement) {
  return node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
}

/** Les images de l'acte d'arrivée, décodées avant qu'on rouvre dessus. */
function picturesReady() {
  const { innerWidth: w, innerHeight: h } = window;
  const waiting = Array.from(document.images).filter((img) => {
    if (img.complete) return false;
    const box = img.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < h && box.right > 0 && box.left < w;
  });
  return Promise.all(waiting.map((img) => img.decode().catch(() => undefined)));
}

/** Après un saut, un pin peut rester « anticipé » à tort tant que sa vitesse n'est pas retombée. */
function pinsCoherent() {
  const y = window.scrollY;
  // `isActive` reste indéfini tant qu'un trigger n'a jamais changé d'état.
  return ScrollTrigger.getAll().every((st) => !st.pin || Boolean(st.isActive) === (y > st.start && y < st.end));
}

/**
 * Coupe d'obturateur : le seul chemin pour changer d'acte autrement qu'en
 * scrollant. Un saut natif ferait défiler trente écrans de film en accéléré.
 *
 * Un seul écouteur délégué traite tous les liens `#act-…`, le lien
 * d'évitement, les liens de langue, Début/Fin, les liens profonds et la
 * reprise après rechargement. L'image se referme, la page saute sous
 * l'obturateur, chaque film se pose sur son état final, puis l'image se rouvre.
 */
export function ActCut({ names }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLParagraphElement>(null);
  const labels = useRef(names);

  useEffect(() => {
    labels.current = names;
  }, [names]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const html = document.documentElement;

    let alive = true;
    let phase: Phase = 'idle';
    let run = 0;
    let next: Destination | null = null;
    let guarded = false;
    let syncTimer = 0;
    let leaveTimer = 0;

    const setPhase = (value: Phase) => {
      phase = value;
      el.dataset.state = value;
    };

    // Un tween interrompu résout aussi : la séquence en cours se sait périmée
    // par son jeton et s'arrête d'elle-même.
    const animate = (vars: gsap.TweenVars) =>
      new Promise<void>((resolve) => {
        gsap.to(el, { ...vars, overwrite: true, onComplete: resolve, onInterrupt: resolve });
      });

    const shut = () => {
      if (isReduced()) return animate({ opacity: 1, duration: CUT.dip, ease: EASE.move });
      // Reprise en cours de réouverture : la durée suit ce qu'il reste à fermer.
      const slit = Number(gsap.getProperty(el, '--slit')) || 0;
      return animate({ '--slit': 0, duration: CUT.close * Math.max(0.35, slit), ease: EASE.cut });
    };

    const unshut = () =>
      isReduced()
        ? animate({ opacity: 0, duration: CUT.dip, ease: EASE.move })
        : animate({ '--slit': 1, duration: CUT.open, ease: EASE.aperture });

    /* ---------- ENTRÉES PENDANT LA COUPE ---------- */

    const swallow = (event: Event) => {
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    const swallowKeys = (event: KeyboardEvent) => {
      if (!SCROLL_KEYS.has(event.key) || event.ctrlKey || event.altKey) return;
      if (keyBelongsToControl(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Image masquée : la page ne doit pas bouger dessous. Capture sur window,
    // donc avant Lenis et ScrollTrigger.
    const guard = (on: boolean) => {
      if (on === guarded) return;
      guarded = on;
      const active = { capture: true, passive: false };
      if (on) {
        window.addEventListener('wheel', swallow, active);
        window.addEventListener('touchmove', swallow, active);
        window.addEventListener('keydown', swallowKeys, true);
      } else {
        window.removeEventListener('wheel', swallow, active);
        window.removeEventListener('touchmove', swallow, active);
        window.removeEventListener('keydown', swallowKeys, true);
      }
    };

    /* ---------- ARRIVÉE ---------- */

    // Les neuf cartons sont rendus par le serveur ; on n'en désigne qu'un, sur
    // <html>, comme le script de démarrage le fait avant l'hydratation.
    const showSlate = (id: string) => {
      if (!isActId(id) || isReduced()) {
        delete el.dataset.slate;
        return;
      }
      html.dataset.cutAct = id;
      el.dataset.slate = 'on';
    };

    const writeHash = (id: string) => {
      const url = new URL(window.location.href);
      url.hash = id;
      if (url.href === window.location.href) return;
      try {
        // `replaceState` : Retour continue de quitter le site, jamais de remonter le film.
        window.history.replaceState(null, '', url);
      } catch {
        // Quota d'écritures d'historique atteint : l'URL suivra au prochain acte.
      }
    };

    // Un acte reçoit le focus sur sa région nommée ; le lien d'évitement, sur <main>.
    const focusNode = (id: string) => (isActId(id) ? focusTarget(id) : document.getElementById(id));

    const arrive = (id: string) => {
      let node = focusNode(id);
      // Région encore masquée par le raccord : son point d'atterrissage la remplace.
      if (node && !canTakeFocus(node) && isActId(id)) {
        const land = landingNode(id);
        if (land && !land.closest('[aria-hidden="true"]') && canTakeFocus(land)) node = land;
      }
      if (isActId(id)) writeHash(id === FIRST_ACT ? '' : id);
      if (!node) return;
      if (!node.hasAttribute('tabindex')) {
        // Cible de saut, pas un contrôle : focalisable par script, sans anneau.
        node.setAttribute('tabindex', '-1');
        node.style.outline = 'none';
      }
      node.focus({ preventScroll: true });
      const label = isActId(id) ? labels.current[ACT_IDS.indexOf(id)] : undefined;
      if (live.current && label) live.current.textContent = label;
    };

    const jump = (y: number) => {
      restoreScroll(y);
      settleScrubs();
    };

    const land = (dest: Destination) => {
      const resolve = () => (dest.end ? maxScrollY() : resolveTargetY(dest.id, dest.ratio));
      const y = resolve();
      if (y === null) return;
      jump(y);
      // Les pins viennent de changer d'état : l'ancre est remesurée sur place.
      for (let pass = 0; pass < 2; pass++) {
        const again = resolve();
        if (again === null || Math.abs(again - window.scrollY) < 2) break;
        jump(again);
      }
      if (dest.quiet) {
        // Début / Fin au clavier : le focus reste où il est, l'adresse suit l'acte.
        if (isActId(dest.id)) writeHash(dest.id === FIRST_ACT ? '' : dest.id);
        return;
      }
      const node = focusNode(dest.id);
      // Une ancre atterrit 1 px AVANT son acte, encore masqué : il ne peut pas
      // recevoir le focus. On franchit la borne ; l'image du raccord est la même.
      if (node && dest.ratio === undefined && !canTakeFocus(node)) {
        jump(Math.min(maxScrollY(), window.scrollY + 2));
      }
      arrive(dest.id);
    };

    const stable = async () => {
      if (isReduced()) {
        await frame();
        return;
      }
      const from = performance.now();
      let calm = 0;
      while (performance.now() - from < SETTLE_MAX) {
        await frame();
        ScrollTrigger.update();
        calm = pinsCoherent() ? calm + 1 : 0;
        if (calm >= 2 && performance.now() - from >= SETTLE_MIN) break;
      }
      settleScrubs();
      await Promise.race([picturesReady(), wait(PICTURES_MAX)]);
      await frame();
    };

    /* ---------- LA SÉQUENCE ---------- */

    const rest = () => {
      setPhase('idle');
      delete el.dataset.slate;
      delete html.dataset.cutAct;
      gsap.set(el, { '--slit': 1, clearProps: 'opacity' });
    };

    const drive = async () => {
      const token = ++run;
      const stale = () => token !== run || !alive;
      guard(true);
      // Le carton est imprimé sur les lames : il apparaît quand elles se
      // referment sur lui, et l'ouverture le tranche.
      if (next) showSlate(next.id);

      if (phase !== 'covered') {
        if (isReduced() && phase === 'idle') gsap.set(el, { '--slit': 0, opacity: 0 });
        setPhase('closing');
        await shut();
        if (stale()) return;
      }
      setPhase('covered');
      const since = performance.now();

      // Un nouveau clic pendant la coupe remplace simplement la destination.
      for (;;) {
        if (next) {
          const dest = next;
          next = null;
          showSlate(dest.id);
          if (dest.leave) {
            window.location.assign(dest.leave);
            // Navigation refusée ou annulée : on ne laisse pas la page dans le noir.
            leaveTimer = window.setTimeout(() => void drive(), 4000);
            return;
          }
          land(dest);
          await stable();
          if (stale()) return;
          continue;
        }
        const left = isReduced() ? 0 : CUT.hold * 1000 - (performance.now() - since);
        if (left <= 0) break;
        await wait(left);
        if (stale()) return;
      }

      guard(false);
      setPhase('opening');
      await unshut();
      if (stale()) return;
      rest();
    };

    const request = (dest: Destination) => {
      next = dest;
      if (phase === 'idle' || phase === 'opening') void drive();
    };

    /** Choisit le trajet : rien, une glisse courte, ou la coupe. */
    const go = (dest: Destination) => {
      if (phase === 'closing' || phase === 'covered') {
        request(dest);
        return;
      }
      const y = dest.end ? maxScrollY() : resolveTargetY(dest.id, dest.ratio);
      if (y === null) return;
      if (isScrollLocked()) {
        // L'Opening tient encore le scroll : on ne déplace que le focus.
        if (!dest.quiet) arrive(dest.id);
        return;
      }
      const distance = Math.abs(y - window.scrollY);
      if (phase === 'idle' && distance <= window.innerHeight * CUT.near) {
        // Le focus suit l'image : il ne se pose qu'une fois la glisse arrivée.
        const reach = () => {
          if (!dest.quiet) arrive(dest.id);
        };
        if (distance > 1) glideScroll(y, DUR.editorial, reach);
        else reach();
        return;
      }
      request(dest);
    };

    /* ---------- ÉCOUTEURS ---------- */

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')) return;
      if (link.origin !== window.location.origin) return;
      const here = samePath(link.pathname, window.location.pathname);

      if (link.hreflang && !here) {
        // Autre langue : même acte, même fraction parcourue, sous l'obturateur.
        // L'URL part du lien lui-même : chemin de base et slash final compris.
        event.preventDefault();
        const url = new URL(link.href);
        url.search = window.location.search;
        const place = isScrollLocked() ? null : readActPlace();
        if (place && place.index > 0) {
          url.hash = place.id;
          rememberPlace(url.pathname, place, true);
        } else rememberPlace(url.pathname, null);
        request({ id: place?.id ?? FIRST_ACT, leave: url.href });
        return;
      }
      if (!here) return;
      const id = targetOf(link.hash);
      if (id) {
        event.preventDefault();
        go({ id });
      } else if (link.hreflang && !link.hash) {
        // Langue déjà affichée : recharger la page ferait perdre la lecture.
        event.preventDefault();
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.shiftKey) return;
      const home = event.key === 'Home' || (event.metaKey && event.key === 'ArrowUp');
      const end = event.key === 'End' || (event.metaKey && event.key === 'ArrowDown');
      if ((!home && !end) || keyBelongsToControl(event) || isScrollLocked()) return;
      // En natif, Fin ferait défiler tout le film en une frame.
      event.preventDefault();
      go(home ? { id: FIRST_ACT, quiet: true } : { id: LAST_ACT, end: true, quiet: true });
    };

    // Fragment modifié à la main : le saut natif a peut-être été écrasé par
    // une glisse en cours, on repasse par le chemin sûr.
    const onHash = () => {
      const id = targetOf(window.location.hash);
      if (id) go({ id });
    };

    const sync = () => {
      if (phase !== 'idle' || isScrollLocked()) return;
      const place = readActPlace();
      if (!place) return;
      rememberPlace(window.location.pathname, place);
      writeHash(place.index > 0 ? place.id : '');
    };
    const onScroll = () => {
      window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(sync, SYNC_DELAY);
    };
    const onHide = () => {
      if (phase === 'idle' && !isScrollLocked()) rememberPlace(window.location.pathname, readActPlace());
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onHide();
    };
    // Page rendue par le cache de navigation, telle qu'on l'avait quittée :
    // un obturateur fermé par un départ doit se rouvrir.
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted || phase === 'idle') return;
      window.clearTimeout(leaveTimer);
      next = null;
      setPhase('covered');
      void drive();
    };

    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onVisibility);

    /* ---------- LIEN PROFOND, RECHARGEMENT, RETOUR ---------- */

    // Notre restauration est la seule : le navigateur ne connaît pas la
    // hauteur des films au moment où il voudrait replacer la page.
    ScrollTrigger.clearScrollMemory('manual');

    const bootId = targetOf(window.location.hash);
    let onReady: (() => void) | null = null;
    let readyTimer = 0;

    if (bootId && bootId !== FIRST_ACT && bootId !== 'main') {
      // Déjà fermé par la CSS dès la première peinture ; le composant prend la main.
      gsap.set(el, { '--slit': 0 });
      setPhase('covered');
      guard(true);
      showSlate(bootId);

      const start = async () => {
        // Les polices déplacent les bornes des films : on saute après elles.
        await Promise.race([document.fonts?.ready ?? Promise.resolve(), wait(1200)]);
        await frame();
        if (!alive) return;
        next = { id: bootId, ratio: recallRatio(bootId) };
        void drive();
      };
      onReady = () => {
        if (!onReady) return;
        document.removeEventListener(SHELL_EVENTS.ready, onReady);
        window.clearTimeout(readyTimer);
        onReady = null;
        void start();
      };
      document.addEventListener(SHELL_EVENTS.ready, onReady);
      readyTimer = window.setTimeout(() => onReady?.(), READY_TIMEOUT);
      if (html.dataset.shellReady === 'true') onReady();
    } else if (html.dataset.cut === 'boot') {
      // Fragment sans destination : l'obturateur fermé par la CSS se rouvre proprement.
      gsap.set(el, { '--slit': 0 });
      setPhase('covered');
      void drive();
    }
    html.removeAttribute('data-cut');

    return () => {
      alive = false;
      run++;
      guard(false);
      gsap.killTweensOf(el);
      window.clearTimeout(syncTimer);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(readyTimer);
      if (onReady) document.removeEventListener(SHELL_EVENTS.ready, onReady);
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <>
      <div ref={root} className={styles.shutter} aria-hidden="true" data-act-cut>
        <span className={styles.rule} />
        <div className={styles.slate}>
          {/* Même libellé que la capsule de navigation. */}
          {ACT_IDS.map((id, i) => (
            <span key={id} className={styles.entry} data-slate-act={id}>
              <span className={`${styles.index} micro`}>
                ACT {pad(i + 1)} / {pad(ACT_IDS.length)}
              </span>
              <span className={`${styles.name} title`}>{names[i]}</span>
            </span>
          ))}
        </div>
      </div>
      <p ref={live} className="visually-hidden" aria-live="polite" />
    </>
  );
}
