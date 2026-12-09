'use client';

/**
 * Point d'entrée GSAP unique.
 * Les plugins sont enregistrés une seule fois pour tout le projet : les
 * enregistrements dispersés sont une source classique de doublons.
 *
 * SplitText et ScrollTrigger font partie du paquet npm public depuis
 * GSAP 3.13 — aucune licence requise.
 */

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

/* `useGSAP` est un hook React, pas un plugin GSAP : le passer à
   registerPlugin() est sans effet et masque les vraies erreurs
   d'enregistrement. Il est simplement réexporté. */
gsap.registerPlugin(ScrollTrigger, SplitText);

/**
 * Aucun `ease` ni `duration` global : les timelines scrubées au scroll doivent
 * rester en `ease: 'none'`, et un défaut global se glisse dans les tweens qui
 * n'en déclarent pas — c'est ce qui produisait des décrochages au scroll rapide.
 * Seul `overwrite: 'auto'` est un défaut sain : il évite que deux timelines se
 * disputent la même propriété quand on scrolle dans les deux sens.
 */
gsap.defaults({ overwrite: 'auto' });

/**
 * Vrai pendant qu'un contexte GSAP se défait (changement de breakpoint,
 * démontage). Un onUpdate de scrub rejoué à ce moment-là ne doit rien écrire :
 * il repeindrait l'état d'un breakpoint qui n'existe plus.
 */
export function gsapReverting(): boolean {
  const core = gsap.core as unknown as { reverting?: () => unknown };
  return Boolean(core.reverting?.());
}

/**
 * À étaler dans chaque SplitText.create. Par défaut SplitText réduit les
 * blancs avec `/\s+/`, qui avale aussi les espaces insécables (U+00A0,
 * U+202F) : « raffinés : » pouvait alors passer à la ligne avant les
 * deux-points. On ne réduit ici que les blancs ordinaires.
 */
export const SPLIT_KEEP_NBSP = {
  reduceWhiteSpace: false,
  prepareText: (text: string) => text.replace(/[ \t\n\r\f]+/g, ' '),
};

export { gsap, ScrollTrigger, SplitText, useGSAP };
