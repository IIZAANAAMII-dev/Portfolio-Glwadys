import { gsap } from '@/lib/gsap';
import { MQ } from '@/lib/motion';

type Follow = (value: number) => void;

interface Magnet {
  el: HTMLElement;
  inner: HTMLElement | null;
  strength: number;
  cx: number;
  cy: number;
  max: number;
  x: Follow;
  y: Follow;
  ix: Follow | null;
  iy: Follow | null;
}

const FINE = '(hover: hover) and (pointer: fine)';
const DEFAULT_STRENGTH = 0.25;
/** Course de l'étiquette interne, par rapport à la boîte : un peu de profondeur. */
const INNER_FACTOR = 1.5;

/**
 * Comportement délégué pour `[data-magnetic]` : la boîte suit le pointeur dans
 * ses limites (`data-magnetic-strength`, 0,25 par défaut), l'enfant
 * `[data-magnetic-inner]` voyage un peu plus. Retour sans dépassement quand le
 * pointeur sort, quand la page défile ou quand la fenêtre perd le focus.
 * Pointeur fin seulement, jamais en mouvement réduit.
 */
export function initMagnetic(): () => void {
  const fine = window.matchMedia(FINE);
  const reduced = window.matchMedia(MQ.reduced);
  const cache = new WeakMap<HTMLElement, Magnet>();
  let current: Magnet | null = null;
  let raf = 0;

  const enabled = () => fine.matches && !reduced.matches;

  const build = (el: HTMLElement): Magnet => {
    const inner = el.querySelector<HTMLElement>('[data-magnetic-inner]');
    const follow = (target: HTMLElement, prop: 'x' | 'y', duration: number) =>
      gsap.quickTo(target, prop, { duration, ease: 'power3.out' });
    const magnet: Magnet = {
      el,
      inner,
      strength: Number(el.dataset.magneticStrength) || DEFAULT_STRENGTH,
      cx: 0,
      cy: 0,
      max: 0,
      x: follow(el, 'x', 0.35),
      y: follow(el, 'y', 0.35),
      ix: inner ? follow(inner, 'x', 0.45) : null,
      iy: inner ? follow(inner, 'y', 0.45) : null,
    };
    cache.set(el, magnet);
    return magnet;
  };

  const release = (magnet: Magnet | null) => {
    if (!magnet) return;
    magnet.x(0);
    magnet.y(0);
    magnet.ix?.(0);
    magnet.iy?.(0);
  };

  const engage = (el: HTMLElement) => {
    const magnet = cache.get(el) ?? build(el);
    // Le centre est celui de la boîte au repos : on retranche le décalage en cours.
    const rect = el.getBoundingClientRect();
    magnet.cx = rect.left + rect.width / 2 - Number(gsap.getProperty(el, 'x'));
    magnet.cy = rect.top + rect.height / 2 - Number(gsap.getProperty(el, 'y'));
    magnet.max = Math.min(rect.width, rect.height) * 0.4;
    return magnet;
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || !enabled()) return;
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-magnetic]') : null;
    if (el !== (current?.el ?? null)) {
      release(current);
      current = el ? engage(el) : null;
    }
    if (!current) return;
    const clamp = gsap.utils.clamp(-current.max, current.max);
    const dx = clamp((event.clientX - current.cx) * current.strength);
    const dy = clamp((event.clientY - current.cy) * current.strength);
    current.x(dx);
    current.y(dy);
    current.ix?.(dx * (INNER_FACTOR - 1));
    current.iy?.(dy * (INNER_FACTOR - 1));
  };

  const drop = () => {
    release(current);
    current = null;
  };
  const onScroll = () => {
    if (raf || !current) return;
    raf = window.requestAnimationFrame(() => {
      raf = 0;
      drop();
    });
  };
  const onOut = (event: PointerEvent) => {
    if (!event.relatedTarget) drop();
  };

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerout', onOut, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('blur', drop);
  return () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerout', onOut);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('blur', drop);
    window.cancelAnimationFrame(raf);
    drop();
  };
}
