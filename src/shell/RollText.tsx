'use client';

import { useEffect, useRef } from 'react';

import { gsap } from '@/lib/gsap';
import { MQ } from '@/lib/motion';

import styles from './RollText.module.css';

interface Props {
  text: string;
  /** Rang de l'état : le sens du roulement suit l'évolution de ce nombre. */
  order: number;
  className?: string;
}

/**
 * Libellé qui change par roulement sous un masque d'une ligne (≈0,35 s,
 * expo.out). Le DOM de la bande est géré ici : React ne rend que le masque,
 * pour qu'un changement rapide puisse finir proprement l'état précédent.
 */
export function RollText({ text, order, className }: Props) {
  const mask = useRef<HTMLSpanElement>(null);
  const strip = useRef<HTMLSpanElement>(null);
  const last = useRef<{ text: string; order: number } | null>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const stripEl = strip.current;
    if (!stripEl) return;
    const previous = last.current;
    last.current = { text, order };

    const settle = () => {
      tween.current?.kill();
      tween.current = null;
      if (current.current) stripEl.replaceChildren(current.current);
      gsap.set(stripEl, { yPercent: 0 });
    };

    if (!previous) {
      stripEl.textContent = '';
      const first = document.createElement('span');
      first.textContent = text;
      stripEl.append(first);
      current.current = first;
      return;
    }
    if (previous.text === text) return;

    settle();
    const next = document.createElement('span');
    next.textContent = text;
    current.current = next;
    const down = order < previous.order;
    if (window.matchMedia(MQ.reduced).matches) {
      stripEl.replaceChildren(next);
      return;
    }
    if (down) stripEl.prepend(next);
    else stripEl.append(next);
    // Deux lignes empilées : la bande glisse d'une ligne, dans le sens du temps.
    gsap.set(stripEl, { yPercent: down ? -50 : 0 });
    tween.current = gsap.to(stripEl, {
      yPercent: down ? 0 : -50,
      duration: 0.35,
      ease: 'expo.out',
      overwrite: true,
      onComplete: settle,
    });
  }, [text, order]);

  useEffect(
    () => () => {
      tween.current?.kill();
    },
    [],
  );

  return (
    <span ref={mask} className={`${styles.mask} ${className ?? ''}`} aria-hidden="true">
      <span ref={strip} className={styles.strip} />
    </span>
  );
}
