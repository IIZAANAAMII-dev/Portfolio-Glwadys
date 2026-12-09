'use client';

/**
 * Les neuf actes, dans l'ordre du film : mêmes ancres que la navigation.
 * Sert aux coupes d'obturateur, aux liens profonds et à la reprise de lecture.
 */
export const ACT_IDS = [
  'act-opening',
  'act-social',
  'act-phone',
  'act-immersion',
  'act-process',
  'act-work',
  'act-journey-scene',
  'act-expertise',
  'act-contact',
] as const;

export type ActId = (typeof ACT_IDS)[number];

/** Où en est la lecture : un acte, et la fraction parcourue jusqu'au suivant. */
export interface ActPlace {
  id: ActId;
  index: number;
  ratio: number;
}

interface Anchor {
  id: ActId;
  index: number;
  top: number;
}

const PLACE_KEY = 'gd:place';
/** Un passage de témoin entre langues n'est valable que pour le chargement qui suit. */
const HANDOFF_TTL = 15_000;

export function isActId(id: string): id is ActId {
  return (ACT_IDS as readonly string[]).includes(id);
}

function maxScroll() {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

/** Les ancres vivent hors des éléments épinglés : leur position documentaire est stable. */
function anchors(): Anchor[] {
  const y = window.scrollY;
  const list: Anchor[] = [];
  ACT_IDS.forEach((id, index) => {
    const node = document.getElementById(id);
    if (node) list.push({ id, index, top: node.getBoundingClientRect().top + y });
  });
  return list;
}

function span(list: Anchor[], k: number) {
  const here = list[k];
  const next = list[k + 1];
  if (!here) return 1;
  // Dernier acte : il reste au moins un écran, même si la page s'arrête avant.
  const end = next ? next.top : Math.max(maxScroll(), here.top + window.innerHeight);
  return Math.max(1, end - here.top);
}

/** Acte courant, selon la règle de la navigation : dernière ancre passée sous la mi-écran. */
export function readActPlace(): ActPlace | null {
  const list = anchors();
  if (!list.length) return null;
  const y = window.scrollY;
  const focus = y + window.innerHeight * 0.5;
  let k = 0;
  list.forEach((anchor, i) => {
    if (anchor.top <= focus) k = i;
  });
  const here = list[k];
  if (!here) return null;
  return { id: here.id, index: here.index, ratio: (y - here.top) / span(list, k) };
}

/**
 * Où la coupe pose l'image. L'ancre d'un acte sert à la navigation (elle
 * bascule le libellé au bon moment, parfois en plein raccord) ; un élément
 * `data-act-land="<id>"` désigne, lui, la première image composée de l'acte.
 */
export function landingNode(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-act-land="${id}"]`) ?? document.getElementById(id);
}

const LANDMARK =
  'section[aria-label], section[aria-labelledby], [role="region"][aria-label], [role="region"][aria-labelledby]';

/** Région nommée qui reçoit le focus à l'arrivée : jamais un repère masqué aux aides techniques. */
export function focusTarget(id: string): HTMLElement | null {
  const land = landingNode(id);
  if (!land) return null;
  const usable = (node: Element | null): node is HTMLElement =>
    node instanceof HTMLElement && !node.closest('[aria-hidden="true"]');
  if (land.matches(LANDMARK) && usable(land)) return land;
  const inside = Array.from(land.querySelectorAll(LANDMARK)).find(usable);
  if (inside) return inside;
  const around = land.closest(LANDMARK);
  if (usable(around)) return around;
  return usable(land) ? land : null;
}

/**
 * Position de scroll d'une cible. Sans `ratio`, on atterrit sur la première
 * image composée de l'acte (marge `scroll-margin-top` comprise) ; avec, on
 * reprend la lecture à la même fraction de l'acte.
 */
export function resolveTargetY(id: string, ratio?: number): number | null {
  const anchor = document.getElementById(id);
  const land = landingNode(id);
  if (!anchor || !land) return null;
  let y: number;
  if (ratio !== undefined && isActId(id)) {
    const list = anchors();
    const k = list.findIndex((item) => item.id === id);
    const top = anchor.getBoundingClientRect().top + window.scrollY;
    y = k >= 0 ? top + ratio * span(list, k) : top;
  } else {
    const margin = parseFloat(getComputedStyle(land).scrollMarginTop) || 0;
    y = land.getBoundingClientRect().top + window.scrollY - margin;
  }
  return Math.round(Math.min(maxScroll(), Math.max(0, y)));
}

function samePath(a: string, b: string) {
  const trim = (path: string) => path.replace(/\/+$/, '');
  return trim(a) === trim(b);
}

interface StoredPlace {
  path: string;
  id: ActId;
  ratio: number;
  at: number;
  handoff: boolean;
}

/** Mémorise la lecture pour un rechargement, ou pour l'autre langue (`handoff`). */
export function rememberPlace(path: string, place: ActPlace | null, handoff = false) {
  try {
    if (!place) {
      window.sessionStorage.removeItem(PLACE_KEY);
      return;
    }
    const stored: StoredPlace = { path, id: place.id, ratio: place.ratio, at: Date.now(), handoff };
    window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(stored));
  } catch {
    // Stockage indisponible (navigation privée stricte) : on atterrira au début de l'acte.
  }
}

/**
 * Fraction à reprendre pour l'acte visé par l'URL, sinon `undefined`.
 * Un rechargement ou un retour reprend là où on lisait ; une visite neuve
 * commence l'acte, sauf si l'autre langue vient de passer le témoin.
 */
export function recallRatio(id: string): number | undefined {
  try {
    const raw = window.sessionStorage.getItem(PLACE_KEY);
    if (!raw) return undefined;
    const stored = JSON.parse(raw) as Partial<StoredPlace>;
    if (stored.id !== id || typeof stored.ratio !== 'number' || typeof stored.path !== 'string') return undefined;
    if (!samePath(stored.path, window.location.pathname)) return undefined;
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const returning = entry?.type === 'reload' || entry?.type === 'back_forward';
    const handed = stored.handoff === true && Date.now() - (stored.at ?? 0) < HANDOFF_TTL;
    return returning || handed ? stored.ratio : undefined;
  } catch {
    return undefined;
  }
}
