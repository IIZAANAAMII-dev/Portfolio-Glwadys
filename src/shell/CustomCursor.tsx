'use client';

import { useRef } from 'react';

import type { Locale } from '@/content/locales';
import { gsap, useGSAP } from '@/lib/gsap';
import { MQ } from '@/lib/motion';
import { SHELL_EVENTS } from '@/lib/scrollControl';

import styles from './CustomCursor.module.css';
import { initMagnetic } from './magnetic';

type CursorMode = 'view' | 'drag' | 'link' | 'open';

/** Vocabulaire du curseur : un verbe par mode, dans les trois langues. */
const VERBS: Record<CursorMode, Record<Locale, string>> = {
  view: { fr: 'Voir', en: 'View', ko: '보기' },
  drag: { fr: 'Glisser', en: 'Drag', ko: '드래그' },
  link: { fr: 'Lire', en: 'Read', ko: '읽기' },
  open: { fr: 'Ouvrir', en: 'Open', ko: '열기' },
};

const isMode = (value: string | undefined): value is CursorMode =>
  value !== undefined && value in VERBS;

interface Target {
  mode: CursorMode;
  label: string;
}

function localeOf(): Locale {
  const lang = document.documentElement.lang.slice(0, 2);
  return lang === 'en' || lang === 'ko' ? lang : 'fr';
}

/** Seuls les éléments qui portent `data-cursor` parlent : ailleurs, curseur natif. */
function targetFor(element: Element | null): Target | null {
  const host = element?.closest<HTMLElement>('[data-cursor]');
  if (!host || !isMode(host.dataset.cursor)) return null;
  const mode = host.dataset.cursor;
  return { mode, label: host.dataset.cursorLabel?.trim() || VERBS[mode][localeOf()] };
}

/**
 * Curseur éditorial : au repos le curseur natif ; au-dessus d'un
 * `[data-cursor]` il se remplace par un viseur à repères d'angle qui grandit
 * et laisse rouler un verbe sous un masque d'une ligne. Une seule écriture de
 * position par image (ticker GSAP). Absent au toucher et en mouvement réduit.
 * Entièrement décoratif pour les technologies d'assistance.
 */
export function CustomCursor() {
  const root = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const rootEl = root.current;
      const moverEl = mover.current;
      const wordEl = word.current;
      if (!rootEl || !moverEl || !wordEl) return;

      const html = document.documentElement;
      const finePointer = window.matchMedia(MQ.finePointer);
      const reducedMotion = window.matchMedia(MQ.reduced);
      let enabled = false;
      let target: Target | null = null;
      let px = -100;
      let py = -100;
      let dirty = false;
      let scrollRaf = 0;

      gsap.set(moverEl, { xPercent: -50, yPercent: -50 });
      const moveX = gsap.quickTo(moverEl, 'x', { duration: 0.12, ease: 'power3.out' });
      const moveY = gsap.quickTo(moverEl, 'y', { duration: 0.12, ease: 'power3.out' });

      // Une écriture par image, quel que soit le nombre d'événements pointermove.
      const tick = () => {
        if (!dirty) return;
        dirty = false;
        moveX(px);
        moveY(py);
      };

      const roll = (next: Target) => {
        wordEl.textContent = next.label;
        gsap.fromTo(
          wordEl,
          { yPercent: 110 },
          { yPercent: 0, duration: 0.35, ease: 'expo.out', overwrite: true },
        );
      };

      const apply = (next: Target | null) => {
        if (next?.mode === target?.mode && next?.label === target?.label) return;
        target = next;
        if (!next) {
          rootEl.dataset.active = 'false';
          return;
        }
        rootEl.dataset.mode = next.mode;
        rootEl.dataset.active = 'true';
        roll(next);
      };

      const hide = () => {
        rootEl.dataset.pressed = 'false';
        apply(null);
      };

      const syncAvailability = () => {
        enabled =
          finePointer.matches && !reducedMotion.matches && html.dataset.shellReady === 'true';
        if (enabled) html.dataset.customCursor = 'true';
        else {
          delete html.dataset.customCursor;
          hide();
        }
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!enabled || event.pointerType === 'touch') return;
        px = event.clientX;
        py = event.clientY;
        dirty = true;
        apply(targetFor(event.target instanceof Element ? event.target : null));
      };

      // Les cibles défilent sous un pointeur immobile : on réévalue, une fois par image.
      const onScroll = () => {
        if (!enabled || scrollRaf || px < 0) return;
        scrollRaf = window.requestAnimationFrame(() => {
          scrollRaf = 0;
          apply(targetFor(document.elementFromPoint(px, py)));
        });
      };

      const onPointerDown = (event: PointerEvent) => {
        if (!enabled || event.pointerType === 'touch') return;
        rootEl.dataset.pressed = 'true';
      };
      const onPointerUp = () => {
        rootEl.dataset.pressed = 'false';
      };
      const onPointerOut = (event: PointerEvent) => {
        if (!event.relatedTarget) hide();
      };

      syncAvailability();
      gsap.ticker.add(tick);
      const stopMagnetic = initMagnetic();
      document.addEventListener(SHELL_EVENTS.ready, syncAvailability);
      document.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerdown', onPointerDown, { passive: true });
      document.addEventListener('pointerup', onPointerUp, { passive: true });
      document.addEventListener('pointerout', onPointerOut, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('blur', hide);
      finePointer.addEventListener('change', syncAvailability);
      reducedMotion.addEventListener('change', syncAvailability);

      return () => {
        gsap.ticker.remove(tick);
        stopMagnetic();
        window.cancelAnimationFrame(scrollRaf);
        document.removeEventListener(SHELL_EVENTS.ready, syncAvailability);
        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointerout', onPointerOut);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('blur', hide);
        finePointer.removeEventListener('change', syncAvailability);
        reducedMotion.removeEventListener('change', syncAvailability);
        delete html.dataset.customCursor;
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} className={styles.cursor} data-active="false" data-pressed="false" aria-hidden="true">
      <span ref={mover} className={styles.mover}>
        <span className={styles.ring}>
          <span className={styles.mask}>
            <span ref={word} className={styles.word} />
          </span>
        </span>
      </span>
    </div>
  );
}
