'use client';

import { useRef, type CSSProperties, type ReactNode } from 'react';

import type { Content } from '@/content';
import type { Locale } from '@/content/locales';
import {
  behindMedia,
  heroVertical,
  phoneFeed,
  phoneStory,
  socialPortal,
  socialSatellites,
} from '@/content/media';
import { gsap, ScrollTrigger, SPLIT_KEEP_NBSP, SplitText, useGSAP } from '@/lib/gsap';
import { MQ, SCRUB } from '@/lib/motion';
import { emitReady, isScrollLocked, lockScroll, unlockScroll } from '@/lib/scrollControl';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { registerVisualFilm } from '@/lib/visualQa';
import { Media } from '@/ui/Media';
import { NotebookFrame } from '@/ui/NotebookFrame';

import styles from './ActScrollStory.module.css';

interface Props {
  content: Content;
  locale: Locale;
}

/**
 * CHAPITRE 1 — « DÉVELOPPER ».
 *
 * Une chambre noire. Un seul objet traverse tout l'acte : L'OUVERTURE
 * (`[data-aperture]`), une fenêtre plein cadre dont seul le `clip-path`
 * change.
 *
 *   1. Black Room   — un filet de pantographe trace l'axe, le tirage s'ouvre
 *                     depuis lui, sous lumière inactinique (voile vin).
 *   2. Full Bleed   — poussée avant : le tirage est agrandi jusqu'à devenir
 *                     le cadre, puis trois photogrammes avancent.
 *   3. Projecteur   — la salle devient vin, l'ouverture se referme sur un
 *                     écran 9:16 sans téléphone dessiné ; quatre formats.
 *   4. Immersion    — l'écran se rouvre : la campagne devient la salle.
 *   5. Tirage       — l'ouverture se referme sur le tirage du carnet, puis la
 *                     lumière se rallume DEPUIS le tirage : relais ActProcess.
 *
 * Trois propriétaires, jamais deux sur la même propriété :
 *   · la partition scrubée possède les fenêtres, les images et les volets ;
 *   · l'ouverture autonome (intro) possède le dépliage, le nom, les repères ;
 *   · les textes de lecture sont VERROUILLÉS : le scroll décide seulement du
 *     moment, la révélation se joue ensuite en entier, dans le temps.
 */

/** Partition en hauteurs de viewport de scroll. */
const T = {
  develop: 0.14,
  socialIn: 1.0,
  frames: 1.62,
  frameStep: 0.62,
  contract: 3.54,
  montage: 4.24,
  transfer: 6.18,
  immersion: 6.88,
  print: 7.68,
  paper: 8.18,
  end: 8.74,
} as const;

const BEAT = 0.46;
const DEVELOP = 0.86;
const SCROLL_VH = Math.round(T.end * 100);
const MOBILE_RATIO = 0.74;
const SCROLL_VH_MOBILE = Math.round(SCROLL_VH * MOBILE_RATIO);

/* Longueur du film réservée en CSS tant que le pin n'existe pas : avant
   l'hydratation, les actes suivants ne remontent pas sous l'ouverture
   (aucun flash d'un autre acte, aucun décalage de mise en page, et une
   ancre profonde atterrit déjà au bon endroit). */
const FILM_RESERVE = {
  '--film-d': `${SCROLL_VH}svh`,
  '--film-m': `${SCROLL_VH_MOBILE}svh`,
} as CSSProperties;

/** Marge d'hystérésis des verrous, en unités de partition. */
const HYST = 0.04;
/** Un état doit tenir ce temps avant d'être joué : pas de rafale au scroll rapide. */
const LATCH_DELAY = 0.08;
/** Classe (globale) des lignes produites par SplitText. */
const LINE = 'gdLine';
const SEEN_KEY = 'gd:seen';

/** Sous son masque, jambages compris (line-height 0,8 : l'encre déborde la boîte). */
const NAME_HIDDEN = 125;

/**
 * L'ouverture, en secondes depuis que tout est prêt. Le nom en deux temps :
 * le prénom lettre à lettre, le tirage se déplie, un temps, puis le nom de
 * famille d'un seul geste, plus lent. Le décor vient ensuite.
 */
const INTRO = {
  first: 0.05,
  firstDur: 0.9,
  firstStagger: 0.03,
  print: 0.3,
  last: 0.72,
  lastDur: 1.2,
  marks: 1.1,
  chrome: 1.15,
  unlock: 1.5,
  ready: 1.85,
  seen: 2,
} as const;

const STORY_ACT_MARKERS = [
  { id: 'act-opening', start: 0 },
  { id: 'act-social', start: T.socialIn },
  { id: 'act-phone', start: T.contract },
  { id: 'act-immersion', start: T.transfer },
] as const;

/** Libellés de mise en scène (le contenu factuel reste dans `content`). */
const LABELS: Record<
  Locale,
  { develop: string; frame: string; layers: string; screen: string; reel: string; scroll: string; feed: string }
> = {
  fr: { develop: 'Développer', frame: 'Photogramme', layers: 'Les strates', screen: 'Écran 9:16', reel: 'Bobine 01', scroll: 'Défiler', feed: 'Studio / contenu' },
  en: { develop: 'Develop', frame: 'Frame', layers: 'The layers', screen: 'Screen 9:16', reel: 'Reel 01', scroll: 'Scroll', feed: 'Studio / content' },
  ko: { develop: '현상', frame: '프레임', layers: '레이어', screen: '스크린 9:16', reel: '릴 01', scroll: '스크롤', feed: '스튜디오 / 콘텐츠' },
};

/** Les trois photogrammes du monde social et la strate qu'ils incarnent. */
const SOCIAL_FRAMES = [
  { media: behindMedia[0]!, layer: 0, sizes: '(max-width: 1023px) 174vh, 100vw' },
  { media: behindMedia[1]!, layer: 1, sizes: '(max-width: 1023px) 93vh, 100vw' },
  { media: socialSatellites[0]!, layer: 4, sizes: '(max-width: 1023px) 93vh, 100vw' },
] as const;

/** Six vignettes distinctes : une grille qui se répète se lit comme un défaut. */
const FEED_CELLS = [
  phoneFeed[0]!,
  phoneFeed[1]!,
  phoneFeed[2]!,
  phoneFeed[3]!,
  socialSatellites[2]!,
  socialSatellites[1]!,
] as const;

/** Approche retouchée à la main sur deux paires du prénom (en em). */
const NAME_KERN: Record<string, number> = { wa: -0.012, ad: 0.014 };

function kerned(word: string): ReactNode[] {
  const chars = Array.from(word);
  return chars.map((char, index) => {
    const extra = NAME_KERN[`${char}${chars[index + 1] ?? ''}`];
    if (extra === undefined) return char;
    return (
      <span key={`${char}-${index}`} style={{ letterSpacing: `calc(var(--name-track) + ${extra}em)` }}>
        {char}
      </span>
    );
  });
}

/**
 * Le prénom lettre à lettre sans perdre l'approche de la fonte : une lettre
 * en inline-block perd le crénage natif, elle est donc recalée sur l'abscisse
 * qu'elle occupait dans le mot. `revert` rend les nœuds d'origine (ceux de
 * React), au pixel près.
 */
function splitChars(line: HTMLElement, className: string) {
  const originals = Array.from(line.childNodes);
  const glyphs: string[] = [];
  const lefts: number[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    for (let i = 0; i < text.length; ) {
      const size = (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
      range.setStart(node, i);
      range.setEnd(node, i + size);
      lefts.push(range.getBoundingClientRect().left);
      glyphs.push(text.slice(i, i + size));
      i += size;
    }
  }
  if (glyphs.length < 2) return null;
  const chars = glyphs.map((glyph) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = glyph;
    return span;
  });
  line.replaceChildren(...chars);
  const em = parseFloat(window.getComputedStyle(line).fontSize) || 1;
  const placed = chars.map((char) => char.getBoundingClientRect().left);
  chars.forEach((char, i) => {
    if (i === chars.length - 1) return;
    const drift = lefts[i + 1]! - lefts[i]! - (placed[i + 1]! - placed[i]!);
    if (Math.abs(drift) > 0.05) char.style.marginRight = `${drift / em}em`;
  });
  return { chars, revert: () => line.replaceChildren(...originals) };
}

/** Une phrase par bloc : la coupe de ligne suit le sens, pas la largeur. */
function sentences(text: string): string[] {
  const parts = text.match(/[^.!?。]+[.!?。]+/g)?.map((part) => part.trim()).filter(Boolean);
  return parts && parts.length > 0 ? parts : [text];
}

type ActMarkerStyle = CSSProperties & {
  '--marker-top': string;
  '--marker-height': string;
  '--marker-mobile-top': string;
  '--marker-mobile-height': string;
};

function markerStart(start: number, ratio: number) {
  if (start === 0) return 0;
  return ((0.5 + start * ratio) / (1 + T.end * ratio)) * 100;
}

function markerStyle(index: number): ActMarkerStyle {
  const marker = STORY_ACT_MARKERS[index]!;
  const next = STORY_ACT_MARKERS[index + 1];
  const desktopTop = markerStart(marker.start, 1);
  const desktopEnd = next ? markerStart(next.start, 1) : 100;
  const mobileTop = markerStart(marker.start, MOBILE_RATIO);
  const mobileEnd = next ? markerStart(next.start, MOBILE_RATIO) : 100;
  return {
    '--marker-top': `${desktopTop}%`,
    '--marker-height': `${desktopEnd - desktopTop}%`,
    '--marker-mobile-top': `${mobileTop}%`,
    '--marker-mobile-height': `${mobileEnd - mobileTop}%`,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Index d'étape avec hystérésis : ne bascule qu'une fois la frontière franchie. */
function stepIndex(raw: number, current: number, max: number, margin = 0.08) {
  let next = current;
  if (raw >= current + 1 + margin) next = Math.floor(raw - margin);
  else if (raw < current - margin) next = Math.floor(raw + margin);
  return Math.max(-1, Math.min(max, next));
}

function windowOn(t: number, was: boolean, from: number, to: number) {
  return was ? t >= from - HYST && t < to + HYST : t >= from && t < to;
}

interface FilmState {
  chrome: boolean;
  front: boolean;
  behind: boolean;
  caption: number;
  phone: boolean;
  beat: number;
  immersion: boolean;
}

const REST: FilmState = { chrome: false, front: false, behind: false, caption: -1, phone: false, beat: -1, immersion: false };

const keyOf = (s: FilmState) =>
  `${+s.chrome}${+s.front}${+s.behind}${s.caption}${+s.phone}${s.beat}${+s.immersion}`;

/** Seulement les sorties : ce qui est affiché et ne l'est plus dans `next`. */
function exitsOf(next: FilmState, have: FilmState): FilmState | null {
  const out: FilmState = {
    chrome: have.chrome && next.chrome,
    front: have.front && next.front,
    behind: have.behind && next.behind,
    caption: next.caption < 0 ? -1 : have.caption,
    phone: have.phone && next.phone,
    beat: next.beat < 0 ? -1 : have.beat,
    immersion: have.immersion && next.immersion,
  };
  return keyOf(out) === keyOf(have) ? null : out;
}

/**
 * Composition posée pour `prefers-reduced-motion` : mêmes scènes, mêmes
 * bandes de couleur (encre → vin → image), une image dominante par scène,
 * aucune transformation en cours. Rendue À LA PLACE de la version animée.
 */
function ReducedStory({ content, locale }: Props) {
  const { hero, opening, social, phone, immersion } = content;
  const formats = [phoneFeed[0]!, phoneFeed[2]!, phoneStory, socialPortal];
  return (
    <div className={styles.reducedStory}>
      <article className={`${styles.reducedPanel} ${styles.reducedInk} ${styles.reducedCover}`}>
        <span className="micro">01 / {opening.edition}</span>
        <figure className={styles.reducedHero}>
          <Media item={heroVertical} locale={locale} preload={false} sizes="(max-width: 1023px) 64vw, 28vw" />
        </figure>
        <h2 className={styles.reducedName}>
          <span>{hero.firstName}</span>
          <span>{hero.lastName}</span>
        </h2>
        <p className="lead">{opening.tagline}</p>
      </article>

      <article className={`${styles.reducedPanel} ${styles.reducedInk}`}>
        <span className="micro">02 / {social.heading}</span>
        <h2 className="display">{social.front}</h2>
        <p className="lead">{social.frontStatement}</p>
        <div className={styles.reducedStrip}>
          {SOCIAL_FRAMES.map(({ media }) => (
            <Media key={media.id} item={media} locale={locale} compact sizes="(max-width: 1023px) 30vw, 22vw" />
          ))}
        </div>
        <h3 className="title">{social.behind}</h3>
        <p className="lead">{social.statement}</p>
        <ol className={styles.reducedLayers}>
          {social.layers.map((layer, index) => (
            <li key={layer}><span className="micro">{pad(index + 1)}</span>{layer}</li>
          ))}
        </ol>
      </article>

      <article className={`${styles.reducedPanel} ${styles.reducedWine}`}>
        <span className="micro">03 / {phone.heading}</span>
        <ol className={styles.reducedFormats}>
          {phone.beats.map((beat, index) => (
            <li key={beat}>
              <Media item={formats[index]!} locale={locale} compact sizes="(max-width: 1023px) 40vw, 18vw" />
              <strong>{beat}</strong>
              <p>{phone.notes[index]}</p>
            </li>
          ))}
        </ol>
      </article>

      <article className={`${styles.reducedPanel} ${styles.reducedImmersion}`}>
        <div className={styles.reducedBleed}>
          <Media item={socialPortal} locale={locale} className={styles.fill} sizes="100vw" />
        </div>
        <span className="micro">04 / {immersion.heading}</span>
        <h2 className="display">{immersion.heading}</h2>
        <p className="lead">{immersion.statement}</p>
      </article>
    </div>
  );
}

export function ActScrollStory({ content, locale }: Props) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const labels = LABELS[locale];
  const { opening, hero, social, phone, immersion } = content;

  useGSAP(
    () => {
      const rootEl = root.current;
      const stageEl = stage.current;
      if (!rootEl || !stageEl) return;

      const q = gsap.utils.selector(stageEl);
      const one = <E extends HTMLElement>(sel: string): E | null => q<E>(sel)[0] ?? null;

      const aperture = one('[data-aperture]');
      const apertureIntro = one('[data-aperture-intro]');
      const heroSlot = one('[data-slot="hero"]');
      const screenSlot = one('[data-slot="screen"]');
      const printImage = one('[data-notebook-frame="story"] [data-notebook-frame-image]');
      if (!aperture || !apertureIntro || !heroSlot || !screenSlot || !printImage) return;

      const html = document.documentElement;
      const sendReady = () => {
        if (html.dataset.shellReady !== 'true') emitReady();
      };

      const mm = gsap.matchMedia();

      mm.add({ isDesktop: MQ.desktop, isMobile: MQ.mobile, isFine: MQ.finePointer, isReduced: MQ.reduced }, (ctx, contextSafe) => {
        const { isDesktop, isFine, isReduced } = ctx.conditions as {
          isDesktop: boolean;
          isFine: boolean;
          isReduced: boolean;
        };
        /* Tout ce qui anime APRÈS la construction (verrous, pointeur, promesses)
           passe par `safe`, rattaché au contexte de CETTE media query : il est
           nettoyé à chaque changement de media comme au démontage. Jamais le
           contexte du hook : appelé d'ici, il s'emboîterait dans celui-ci en
           boucle et le changement de media échouerait (pile saturée). */
        const safe = <F extends (...args: never[]) => unknown>(fn: F): F => (contextSafe ? (contextSafe(fn) as F) : fn);

        if (isReduced) {
          unlockScroll();
          sendReady();
          return;
        }

        /* ---------- ACTEURS ---------- */
        const trace = one('[data-trace]');
        const marks = q<HTMLElement>('[data-mark]');
        const armsX = q<HTMLElement>('[data-mark-arm="x"]');
        const armsY = q<HTMLElement>('[data-mark-arm="y"]');
        const metas = q<HTMLElement>('[data-chrome-bit]');
        const chromeHosts = q<HTMLElement>('[data-chrome-host]');
        const nameWraps = q<HTMLElement>('[data-name]');
        const nameDepths = q<HTMLElement>('[data-name-depth]');
        const nameLines = q<HTMLElement>('[data-name-line]');
        const tagline = one('[data-chrome-tagline]');
        const cueParts = q<HTMLElement>('[data-cue-part]');
        const cueDrop = one('[data-cue-drop]');
        const safelight = one('[data-safelight]');
        const burn = one('[data-burn]');
        const scrim = one('[data-scrim]');
        const heroLayer = one('[data-reel-layer="hero"]');
        const heroBox = one('[data-hero-box]');
        const heroImg = one<HTMLImageElement>('[data-hero-box] img');

        const socialLayers = q<HTMLElement>('[data-reel-layer="social"]');
        const socialImages = q<HTMLElement>('[data-reel-layer="social"] [data-reel-image]');
        const stripFill = one('[data-strip-fill]');
        const stripItems = q<HTMLElement>('[data-strip-item]');

        const room = one('[data-room]');
        const glow = one('[data-glow]');
        const formats = q<HTMLElement>('[data-format]');
        const formatImages = q<HTMLElement>('[data-format] [data-format-image]');
        const railItems = q<HTMLElement>('[data-rail-item]');
        const railFills = q<HTMLElement>('[data-rail-fill]');
        const campaign = one('[data-reel-layer="campaign"]');
        const campaignImage = one('[data-reel-layer="campaign"] [data-reel-image]');
        const campaignPan = one('[data-campaign-pan]');

        const light = one('[data-light]');
        const notebookFolio = one('[data-notebook-frame="story"] [data-notebook-folio]');

        if (!heroLayer || !heroBox || !campaign || !campaignImage || !campaignPan || !room || !glow || !light) return;

        /* ---------- GÉOMÉTRIE ----------
           Les fenêtres sont pilotées par des variables CSS NUMÉRIQUES que le
           CSS compose en `clip-path: inset(...)` : des nombres s'interpolent
           toujours, une chaîne clip-path est normalisée par le navigateur.
           Chaque fenêtre est mesurée sur un gabarit CSS invisible, et
           seulement au refresh : aucune lecture de layout par image. */
        type Box = { t: number; r: number; b: number; l: number };
        const boxOf = (el: HTMLElement): Box => {
          const s = stageEl.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return {
            t: ((r.top - s.top) / s.height) * 100,
            r: ((s.right - r.right) / s.width) * 100,
            b: ((s.bottom - r.bottom) / s.height) * 100,
            l: ((r.left - s.left) / s.width) * 100,
          };
        };
        const SCREEN_RADIUS = isDesktop ? 30 : 24;
        const windowOf = (el: HTMLElement, radius: number) => ({
          '--o-ap-t': () => boxOf(el).t,
          '--o-ap-r': () => boxOf(el).r,
          '--o-ap-b': () => boxOf(el).b,
          '--o-ap-l': () => boxOf(el).l,
          '--o-ap-rad': radius,
        });
        const FULL = { '--o-ap-t': 0, '--o-ap-r': 0, '--o-ap-b': 0, '--o-ap-l': 0, '--o-ap-rad': 0 };
        const heroWindow = windowOf(heroSlot, 0);
        const screenWindow = windowOf(screenSlot, SCREEN_RADIUS);
        const printWindow = windowOf(printImage, 0);
        const lightPrint = {
          '--o-lt-t': () => boxOf(printImage).t,
          '--o-lt-r': () => boxOf(printImage).r,
          '--o-lt-b': () => boxOf(printImage).b,
          '--o-lt-l': () => boxOf(printImage).l,
        };
        const LIGHT_FULL = { '--o-lt-t': 0, '--o-lt-r': 0, '--o-lt-b': 0, '--o-lt-l': 0 };

        /* Le tirage au repos montre la photographie presque entière, à une
           échelle où elle est nette ; la poussée avant l'agrandit ensuite
           jusqu'au plein cadre. L'origine du bloc est le point focal. */
        const heroPose = () => {
          const s = stageEl.getBoundingClientRect();
          const r = heroSlot.getBoundingClientRect();
          const w = heroBox.offsetWidth;
          const h = heroBox.offsetHeight;
          const scale = Math.max(r.width / w, r.height / h) * 1.04;
          return {
            scale,
            x: r.left - s.left + r.width / 2 - (heroBox.offsetLeft + w * 0.5),
            y: r.top - s.top + r.height / 2 - (heroBox.offsetTop + h * 0.56),
          };
        };

        /* Les repères de cadrage partent des coins du tirage vers les coins
           du cadre : le spectateur voit le cadrage s'agrandir. */
        const markTravel = (index: number, axis: 'x' | 'y') => {
          const s = stageEl.getBoundingClientRect();
          const r = heroSlot.getBoundingClientRect();
          const inset = isDesktop ? 28 : 16;
          if (axis === 'x') return index % 2 === 0 ? s.left + inset - r.left : s.right - inset - r.right;
          return index < 2 ? s.top + inset - r.top : s.bottom - inset - r.bottom;
        };

        /* ---------- ÉTATS INITIAUX ---------- */
        gsap.set(aperture, { ...heroWindow, autoAlpha: 1 });
        gsap.set(apertureIntro, { '--o-intro': 50 });
        gsap.set(heroLayer, { scale: 1.1, x: 0, y: 0 });
        gsap.set(marks, { autoAlpha: 1, x: 0, y: 0 });
        gsap.set(armsX, { scaleX: 0 });
        gsap.set(armsY, { scaleY: 0 });
        gsap.set(nameLines, { yPercent: NAME_HIDDEN });
        gsap.set(nameWraps, { xPercent: 0, autoAlpha: 1 });
        gsap.set(safelight, { autoAlpha: 0.48 });
        gsap.set(burn, { autoAlpha: 1 });
        gsap.set(scrim, { autoAlpha: 0 });

        gsap.set(socialLayers, { '--o-wipe': 100 });
        gsap.set(socialImages, { yPercent: 12, scale: 1.08 });
        gsap.set(stripFill, { scaleX: 0 });
        // Une strate à venir reste lisible (≥ 4,5:1 sur la pénombre) : seul l'éclat change.
        gsap.set(stripItems, { opacity: 0.7 });

        gsap.set(room, { autoAlpha: 0 });
        gsap.set(glow, { autoAlpha: 0, scale: 0.7 });
        gsap.set(formats, { '--o-wipe': 100 });
        gsap.set(formatImages, { yPercent: 10 });
        gsap.set(railItems, { opacity: 0.5 });
        gsap.set(railFills, { scaleX: 0 });
        gsap.set(campaign, { '--o-wipe': 100 });
        gsap.set(campaignImage, { yPercent: 8, scale: 1 });
        // Desktop 16:9 : la marcheuse est à 32 % de l'image. La caméra la
        // recentre dans l'écran 9:16, puis repanote vers le plein cadre.
        gsap.set(campaignPan, { xPercent: isDesktop ? 18 : 0 });

        gsap.set(light, { autoAlpha: 0 });
        gsap.set(notebookFolio, { autoAlpha: 0 });

        /* ================================================================
           TEXTES VERROUILLÉS (D1). Un verrou = une révélation complète jouée
           dans le temps (lignes masquées qui montent) et une sortie courte et
           simultanée. Les lignes restent dans l'arbre d'accessibilité : seul
           le masque les cache.
           ================================================================ */
        interface Latch {
          set: (on: boolean, snap: boolean) => void;
          kill: () => void;
        }
        const makeLatch = (
          hosts: HTMLElement[],
          splitTargets: HTMLElement[],
          compose: (show: gsap.core.Timeline) => void,
          onShow?: () => void,
          onHide?: () => void,
        ): Latch => {
          let on = false;
          let show: gsap.core.Timeline | null = null;
          let hide: gsap.core.Tween | null = null;
          const build = safe(() => {
            show?.kill();
            const next = gsap.timeline({ paused: true, defaults: { overwrite: false } });
            compose(next);
            next.progress(on ? 1 : 0);
            show = next;
          });
          const splits = splitTargets.map((target) =>
            SplitText.create(target, {
              ...SPLIT_KEEP_NBSP,
              type: 'lines',
              mask: 'lines',
              linesClass: LINE,
              autoSplit: true,
              // Un titre porte un nom accessible ; un paragraphe non : ses
              // lignes sont simplement lues dans l'ordre.
              aria: target.matches('h1, h2, h3') ? 'auto' : 'none',
              onSplit: () => {
                build();
              },
            }),
          );
          build();
          gsap.set(hosts, { autoAlpha: 1 });
          return {
            set: (next, snap) => {
              if (!show) return;
              hide?.kill();
              hide = null;
              on = next;
              if (snap) {
                gsap.set(hosts, { opacity: 1 });
                show.pause().progress(next ? 1 : 0);
                if (next) onShow?.();
                else onHide?.();
                return;
              }
              if (next) {
                if (show.progress() === 1) {
                  // Sortie interrompue : on rend l'opacité, sans rejouer l'entrée.
                  gsap.to(hosts, { opacity: 1, duration: 0.24, ease: 'power2.out', overwrite: true });
                } else {
                  gsap.set(hosts, { opacity: 1 });
                  show.timeScale(1).play();
                }
                onShow?.();
                return;
              }
              onHide?.();
              const current = show;
              hide = gsap.to(hosts, {
                opacity: 0,
                duration: 0.3,
                ease: 'power2.out',
                overwrite: true,
                onComplete: () => {
                  current.pause().progress(0);
                  gsap.set(hosts, { opacity: 1 });
                },
              });
            },
            kill: () => {
              hide?.kill();
              show?.kill();
              splits.forEach((split) => split.revert());
              gsap.set(hosts, { clearProps: 'opacity,visibility' });
            },
          };
        };

        /** Bloc éditorial : voile, micro-titres (fondu), titres et phrases (lignes). */
        const makeCopy = (host: HTMLElement | null): Latch | null => {
          if (!host) return null;
          const shades = Array.from(host.querySelectorAll<HTMLElement>('[data-shade]'));
          const fades = Array.from(host.querySelectorAll<HTMLElement>('[data-fade]'));
          const targets = Array.from(host.querySelectorAll<HTMLElement>('[data-lines]'));
          return makeLatch([host], targets, (show) => {
            if (shades.length) show.fromTo(shades, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power2.out' }, 0);
            if (fades.length) {
              show.fromTo(fades, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.07 }, 0);
            }
            // Rôles : le titre mène (long, grande course), la phrase suit
            // (plus court, plus petit) — jamais un décalage uniforme.
            let at = 0.05;
            targets.forEach((target) => {
              const lines = Array.from(target.querySelectorAll<HTMLElement>(`.${LINE}`));
              if (!lines.length) return;
              const lead = target.dataset.lines === 'lead';
              show.fromTo(
                lines,
                { yPercent: lead ? 128 : 116 },
                { yPercent: 0, duration: lead ? 0.95 : 0.78, ease: 'expo.out', stagger: lead ? 0.1 : 0.06 },
                at,
              );
              at += lead ? 0.12 + (lines.length - 1) * 0.1 : 0.06 + (lines.length - 1) * 0.06;
            });
          });
        };

        /** Rouleau : un seul élément lisible à la fois, qui tourne dans le sens du scroll. */
        interface Roller {
          go: (index: number, forward: boolean, snap: boolean) => void;
          kill: () => void;
        }
        const makeRoller = (host: HTMLElement | null, mode: 'roll' | 'fade', travel = 140, shell = false): Roller | null => {
          if (!host) return null;
          const items = Array.from(host.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
          let current = -1;
          gsap.set(items, mode === 'roll' ? { yPercent: travel } : { opacity: 0, y: 12 });
          // `shell` : l'hôte porte un fond, il ne paraît qu'avec un élément.
          gsap.set(host, { visibility: 'inherit', opacity: shell ? 0 : 1 });
          return {
            go: (index, forward, snap) => {
              if (index === current) return;
              const dir = forward ? 1 : -1;
              const out = items[current];
              const inn = items[index];
              current = index;
              if (shell) {
                gsap.to(host, { opacity: index < 0 ? 0 : 1, duration: snap ? 0 : 0.3, ease: 'power2.out', overwrite: true });
              }
              if (mode === 'roll') {
                if (out) gsap.to(out, { yPercent: -travel * dir, duration: snap ? 0 : 0.62, ease: 'expo.out', overwrite: true });
                if (inn) {
                  gsap.fromTo(
                    inn,
                    { yPercent: travel * dir },
                    { yPercent: 0, duration: snap ? 0 : 0.78, ease: 'expo.out', overwrite: true },
                  );
                }
                return;
              }
              if (out) gsap.to(out, { opacity: 0, y: -8 * dir, duration: snap ? 0 : 0.26, ease: 'power2.out', overwrite: true });
              if (inn) {
                gsap.fromTo(
                  inn,
                  { opacity: 0, y: 10 * dir },
                  { opacity: 1, y: 0, duration: snap ? 0 : 0.6, delay: snap ? 0 : 0.1, ease: 'power3.out', overwrite: true },
                );
              }
            },
            kill: () => {
              gsap.killTweensOf(items);
              gsap.set(items, { clearProps: 'transform,opacity' });
              gsap.set(host, { clearProps: 'opacity,visibility' });
            },
          };
        };

        /* Le chrome de l'ouverture : libellés, phrase, repère de scroll.
           Décor et soutien : fondus courts, la phrase seule se déplace. */
        const cueLoop = cueDrop
          ? gsap.fromTo(
              cueDrop,
              { yPercent: -101 },
              { yPercent: 101, duration: 1.5, ease: 'power2.inOut', repeat: 2, repeatDelay: 1.1, paused: true },
            )
          : null;
        const chrome = makeLatch(
          chromeHosts,
          [],
          (show) => {
            show.fromTo(metas, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.06 }, 0);
            if (tagline) show.fromTo(tagline, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out' }, 0.12);
            show.fromTo(cueParts, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out', stagger: 0.1 }, 0.95);
          },
          // Trois passages puis le repos : une boucle sans fin exigerait une pause.
          () => cueLoop?.delay(1.6).restart(true),
          () => cueLoop?.pause(0),
        );
        const front = makeCopy(one('[data-latch="front"]'));
        const behind = makeCopy(one('[data-latch="behind"]'));
        const phoneChrome = makeCopy(one('[data-latch="phone"]'));
        const immersionCopy = makeCopy(one('[data-latch="immersion"]'));
        const captionRoll = makeRoller(one('[data-roll="caption"]'), 'roll', 240, true);
        const wordRoll = makeRoller(one('[data-roll="word"]'), 'roll');
        const countRoll = makeRoller(one('[data-roll="count"]'), 'roll');
        const noteRoll = makeRoller(one('[data-roll="note"]'), 'fade');

        /* ---------- PROFONDEUR AU POINTEUR (repos uniquement) ----------
           Le tirage recule, le nom avance : quelques pixels, jamais plus.
           Écrit sur des enveloppes que ni l'intro ni le scroll ne touchent. */
        let depthOn = false;
        let neutral = () => {};
        let removePointer = () => {};
        if (isFine) {
          const opts = { duration: 0.9, ease: 'power3.out' };
          const layerX = gsap.quickTo(heroLayer, 'x', opts);
          const layerY = gsap.quickTo(heroLayer, 'y', opts);
          const nameX = nameDepths.map((el) => gsap.quickTo(el, 'x', opts));
          const nameY = nameDepths.map((el) => gsap.quickTo(el, 'y', opts));
          const move = (nx: number, ny: number) => {
            layerX(-nx * 6);
            layerY(-ny * 4);
            nameX.forEach((to, i) => to(nx * (i === 0 ? 9 : 14)));
            nameY.forEach((to, i) => to(ny * (i === 0 ? 5 : 7)));
          };
          neutral = () => move(0, 0);
          const onMove = (event: PointerEvent) => {
            if (!depthOn || event.pointerType === 'touch') return;
            move((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
          };
          window.addEventListener('pointermove', onMove, { passive: true });
          removePointer = () => window.removeEventListener('pointermove', onMove);
        }

        /* ---------- MACHINE D'ÉTATS DES VERROUS ---------- */
        let released = false;
        let want: FilmState = { ...REST };
        let have: FilmState = { ...REST };
        let pending = keyOf(have);
        let lastT = 0;
        let forward = true;

        const apply = safe((snap: boolean, target?: FilmState) => {
          const next = target ?? want;
          if (next.chrome !== have.chrome) {
            chrome.set(next.chrome, snap);
            depthOn = next.chrome;
            if (!depthOn) neutral();
          }
          if (next.front !== have.front) front?.set(next.front, snap);
          if (next.behind !== have.behind) behind?.set(next.behind, snap);
          if (next.caption !== have.caption) captionRoll?.go(next.caption, forward, snap);
          if (next.phone !== have.phone) phoneChrome?.set(next.phone, snap);
          if (next.beat !== have.beat) {
            wordRoll?.go(next.beat, forward, snap);
            noteRoll?.go(next.beat, forward, snap);
          }
          countRoll?.go(next.phone ? Math.max(0, next.beat) : -1, forward, snap);
          if (next.immersion !== have.immersion) immersionCopy?.set(next.immersion, snap);
          have = { ...next };
        });
        const settle = gsap.delayedCall(LATCH_DELAY, () => apply(false)).pause();

        /* ================================================================
           PARTITION SCROLLÉE — `ease: none` par défaut, aucune action
           latérale : l'aller et le retour rejouent les mêmes images.
           ================================================================ */
        const tl = gsap.timeline({
          defaults: { ease: 'none', overwrite: false },
          onUpdate: () => evaluate('wait'),
          scrollTrigger: {
            trigger: rootEl,
            id: 'opening-film',
            start: 'top top',
            end: `+=${isDesktop ? SCROLL_VH : SCROLL_VH_MOBILE}%`,
            pin: stageEl,
            pinSpacing: true,
            scrub: SCRUB.narrative,
            invalidateOnRefresh: true,
          },
        });

        /** `wait` : anti-rafale ; `now` : joué tout de suite ; `snap` : posé sans animation. */
        function evaluate(mode: 'wait' | 'now' | 'snap', at?: number) {
          const t = at ?? tl.time();
          const jump = Math.abs(t - lastT) > 1.2;
          if (t !== lastT) forward = t > lastT;
          lastT = t;
          const phoneOn = windowOn(t, want.phone, T.contract + 0.38, T.transfer - 0.1);
          const captionOn = t >= T.frames + 0.08 && t < T.contract - 0.06;
          const next: FilmState = {
            chrome: released && t < T.develop + 0.03 + (want.chrome ? HYST : 0),
            front: windowOn(t, want.front, T.socialIn - 0.08, T.frames - 0.06),
            behind: windowOn(t, want.behind, T.frames + 0.2, T.contract - 0.06),
            // Frontières au milieu de chaque volet (photogramme 0,38, écran 0,2) :
            // à l'aller comme au retour, le libellé change pendant que l'image
            // change, jamais à côté.
            caption: captionOn ? Math.max(0, stepIndex((t - T.frames - 0.19) / T.frameStep, Math.max(0, want.caption), 2)) : -1,
            phone: phoneOn,
            beat: phoneOn ? stepIndex((t - T.montage - 0.1) / BEAT, want.beat, 3) : -1,
            immersion: windowOn(t, want.immersion, T.immersion - 0.06, T.print - 0.18),
          };
          want = next;
          const key = keyOf(next);
          if (key === keyOf(have) || mode !== 'wait' || jump) {
            pending = key;
            settle.pause();
            if (key !== keyOf(have)) apply(mode === 'snap' || jump);
            return;
          }
          // En plein geste, ce qui quitte sa scène sort aussitôt : un texte ne
          // reste jamais collé sur l'image suivante. Seule l'entrée attend.
          const leaving = exitsOf(next, have);
          if (leaving) apply(false, leaving);
          if (key === keyOf(have)) {
            pending = key;
            settle.pause();
            return;
          }
          if (key !== pending) {
            pending = key;
            settle.restart(true);
          }
        }

        /* ---- 1 → 2 : LE TIRAGE DEVIENT LE CADRE (poussée avant) ---- */
        tl.addLabel('hero', 0)
          // immediateRender:true : l'état « tirage » est l'état AVANT ces deux
          // tweens ; il est remesuré et réappliqué à chaque refresh.
          .fromTo(aperture, { ...heroWindow }, { ...FULL, duration: DEVELOP, ease: 'power2.inOut', immediateRender: true }, T.develop)
          .fromTo(
            heroBox,
            { scale: () => heroPose().scale, x: () => heroPose().x, y: () => heroPose().y },
            { scale: 1, x: 0, y: 0, duration: DEVELOP, ease: 'power2.inOut', immediateRender: true, force3D: false },
            T.develop,
          )
          .fromTo(safelight, { autoAlpha: 0.48 }, { autoAlpha: 0, duration: 0.7, ease: 'power1.in', immediateRender: false }, T.develop + 0.12)
          .fromTo(burn, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.4, immediateRender: false }, T.develop + 0.04)
          .to(trace, { autoAlpha: 0, duration: 0.24 }, T.develop)
          .fromTo(marks, { x: 0, y: 0 }, {
            x: (i: number) => markTravel(i, 'x'),
            y: (i: number) => markTravel(i, 'y'),
            duration: DEVELOP,
            ease: 'power2.inOut',
            immediateRender: false,
          }, T.develop)
          .fromTo(marks, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2, immediateRender: false }, T.socialIn - 0.1)
          // Le nom chevauche l'ouverture : son mouvement EST la chorégraphie,
          // il reste donc lié au scroll (exception D1).
          .to(nameWraps, {
            xPercent: (i: number) => (i === 0 ? -64 : 64),
            autoAlpha: 0,
            duration: 0.64,
            ease: 'power2.in',
          }, T.develop + 0.04)
          .to(scrim, { autoAlpha: 1, duration: 0.4 }, T.develop + 0.5)
          // Le plein cadre tenu ne se fige pas : une poussée lente répond au scroll.
          .to(heroBox, { scale: 1.035, duration: T.frames - T.socialIn + 0.3, force3D: false }, T.socialIn)
          .addLabel('social', T.socialIn);

        /* ---- 2 : TROIS PHOTOGRAMMES AVANCENT (bobine) ---- */
        const layerCount = Math.max(1, stripItems.length);
        let lit = -1;
        socialLayers.forEach((layer, index) => {
          const at = T.frames + index * T.frameStep;
          const image = socialImages[index];
          const previous = socialImages[index - 1];
          const reached = SOCIAL_FRAMES[index]?.layer ?? index;
          tl.to(layer, { '--o-wipe': 0, duration: 0.38, ease: 'power3.inOut' }, at);
          if (image) tl.to(image, { yPercent: 0, scale: 1, duration: 0.5, ease: 'power2.out' }, at);
          // Contre-mouvement : l'image quittée remonte, la profondeur se lit.
          if (index === 0) {
            tl.to(heroBox, { y: () => -0.07 * stageEl.offsetHeight, duration: 0.38, ease: 'power3.inOut', force3D: false }, at);
          } else if (previous) {
            tl.to(previous, { yPercent: -7, duration: 0.38, ease: 'power3.inOut' }, at);
          }
          // La tête de lecture avance jusqu'à la strate que le photogramme incarne.
          if (stripFill) tl.to(stripFill, { scaleX: (reached + 1) / layerCount, duration: 0.38, ease: 'power3.inOut' }, at);
          const rows = stripItems.slice(lit + 1, reached + 1);
          if (rows.length) tl.to(rows, { opacity: 1, duration: 0.2, stagger: 0.04 }, at + 0.12);
          lit = reached;
        });

        /* ---- 2 → 3 : LA SALLE DEVIENT VIN, LE CADRE DEVIENT ÉCRAN ---- */
        tl.addLabel('phone', T.contract)
          .to(scrim, { autoAlpha: 0, duration: 0.3 }, T.contract)
          .to(room, { autoAlpha: 1, duration: 0.4 }, T.contract)
          .fromTo(aperture, { ...FULL }, { ...screenWindow, duration: 0.62, ease: 'power3.inOut', immediateRender: false }, T.contract)
          .to(glow, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'power2.out' }, T.contract + 0.2);

        /* ---- 3 : QUATRE FORMATS DANS LA MÊME LUMIÈRE ---- */
        const formatLayers = [...formats, campaign];
        const formatPics = [...formatImages, campaignImage];
        formatLayers.forEach((layer, index) => {
          const at = T.montage + index * BEAT;
          const last = index === formatLayers.length - 1;
          const rail = railItems[index];
          const fill = railFills[index];
          const pic = formatPics[index];
          tl.to(layer, { '--o-wipe': 0, duration: 0.2, ease: 'power3.inOut' }, at)
            .to(glow, { scale: 1.06 + (index % 2) * 0.08, duration: 0.2 }, at);
          if (pic) tl.to(pic, { yPercent: 0, duration: 0.3, ease: 'power2.out' }, at);
          if (rail) tl.to(rail, { opacity: 1, duration: 0.1 }, at);
          // La jauge de l'étape se remplit avec le scroll : rien ne reste figé.
          if (fill) tl.to(fill, { scaleX: 1, duration: last ? T.transfer - at : BEAT }, at);
          if (!last && rail) tl.to(rail, { opacity: 0.5, duration: 0.1 }, at + BEAT - 0.04);
        });

        /* ---- 3 → 4 : L'ÉCRAN SE ROUVRE, LA CAMPAGNE DEVIENT LA SALLE ---- */
        tl.addLabel('portal', T.transfer)
          .fromTo(aperture, { ...screenWindow }, { ...FULL, duration: 0.64, ease: 'power3.inOut', immediateRender: false }, T.transfer)
          .to(campaignPan, { xPercent: 0, duration: 0.64, ease: 'power3.inOut' }, T.transfer)
          .to(glow, { autoAlpha: 0, duration: 0.3 }, T.transfer + 0.2)
          .to(campaignImage, { scale: 1.07, duration: T.print - T.transfer }, T.transfer)
          .to(scrim, { autoAlpha: 1, duration: 0.3 }, T.immersion - 0.2)
          .to(scrim, { autoAlpha: 0, duration: 0.2 }, T.print - 0.1);

        /* ---- 4 → 5 : LE CADRE SE REFERME SUR LE TIRAGE, LA LUMIÈRE REVIENT ----
           La lumière (sol ivoire + carnet) est un second cadre rectangulaire :
           elle s'expose DANS la fenêtre du tirage, puis s'ouvre depuis lui.
           Aucun calque translucide sur le vin : pas de rose intermédiaire. */
        tl.addLabel('print', T.print)
          .fromTo(aperture, { ...FULL }, { ...printWindow, duration: 0.46, ease: 'power3.inOut', immediateRender: false }, T.print)
          .to(light, { autoAlpha: 1, duration: 0.16, ease: 'power1.inOut' }, T.print + 0.3)
          .set(aperture, { autoAlpha: 0 }, T.paper)
          .fromTo(light, { ...lightPrint }, { ...LIGHT_FULL, duration: 0.42, ease: 'power3.inOut', immediateRender: true }, T.paper)
          .to(notebookFolio, { autoAlpha: 1, duration: 0.12 }, T.end - 0.16)
          .to({}, { duration: 0.01 }, T.end - 0.01);

        const unregisterQA = registerVisualFilm('opening', tl, {
          hero: 0.06,
          develop: T.develop + 0.43,
          social: T.socialIn + 0.4,
          moodboard: T.frames + 0.5,
          planning: T.frames + T.frameStep + 0.5,
          direction: T.frames + T.frameStep * 2 + 0.5,
          screen: T.montage - 0.04,
          feed: T.montage + 0.3,
          focus: T.montage + BEAT + 0.3,
          story: T.montage + BEAT * 2 + 0.3,
          campaign: T.montage + BEAT * 3 + 0.3,
          immersion: T.immersion + 0.4,
          print: T.paper - 0.02,
          paper: T.end - 0.05,
          seam: T.end,
        });

        /* La réserve CSS cède la place au pin dès que son espacement existe. */
        const goLive = () => {
          const st = tl.scrollTrigger;
          if (st && st.end > st.start) rootEl.dataset.live = '';
        };
        const onRefresh = () => {
          goLive();
          evaluate('snap');
        };
        ScrollTrigger.addEventListener('refresh', onRefresh);
        goLive();

        /* ================================================================
           OUVERTURE AUTONOME. Construite en pause, jouée quand la police du
           nom et l'image du tirage sont réellement prêtes. Rôles : le nom
           mène (il se lève le premier, sur le noir), le tirage soutient, les
           repères et libellés ne sont que du décor.
           ================================================================ */
        let played = false;
        /* Contrat « intro ↔ sauts » : déjà prêt, lien profond ou page déjà
           scrollée (reload, retour arrière) → tout est posé, rien n'est rejoué,
           le scroll n'est jamais verrouillé. */
        const hash = window.location.hash;
        const skip = html.dataset.shellReady === 'true' || (hash.length > 1 && hash !== '#act-opening') || window.scrollY > 2;
        const scrollTime = () => {
          const st = tl.scrollTrigger;
          if (!st || st.end <= st.start) return 0;
          return gsap.utils.clamp(0, 1, (window.scrollY - st.start) / (st.end - st.start)) * T.end;
        };
        const open = gsap.timeline({ paused: true, defaults: { ease: 'expo.out', overwrite: false } });
        open
          .to(apertureIntro, { '--o-intro': 0, duration: 1.15, ease: 'power3.inOut' }, INTRO.print)
          .to(heroLayer, { scale: 1, duration: 1.5, ease: 'power3.out' }, INTRO.print)
          .add(() => {
            released = true;
            if (skip) evaluate('snap', scrollTime());
            else evaluate('now');
          }, INTRO.chrome)
          .to(armsX, { scaleX: 1, duration: 0.55, stagger: 0.03 }, INTRO.marks)
          .to(armsY, { scaleY: 1, duration: 0.55, stagger: 0.03 }, INTRO.marks + 0.06)
          .add(() => unlockScroll(), INTRO.unlock)
          .add(() => sendReady(), INTRO.ready)
          .add(() => {
            if (!played) return;
            try {
              window.sessionStorage.setItem(SEEN_KEY, '1');
            } catch {
              /* stockage indisponible : l'intro complète sera simplement rejouée */
            }
          }, INTRO.seen);

        /* Le nom n'entre dans l'ouverture que si elle est réellement jouée :
           découpé à ce moment-là, police chargée, mesures justes. */
        const [firstLine, lastLine] = nameLines;
        let named = false;
        let unsplit: (() => void) | null = null;
        const stageName = () => {
          if (named) return;
          named = true;
          const split = firstLine ? splitChars(firstLine, styles.nameChar ?? '') : null;
          if (firstLine && split) {
            unsplit = split.revert;
            gsap.set(firstLine, { yPercent: 0 });
            gsap.set(split.chars, { yPercent: NAME_HIDDEN });
            const landed = INTRO.first + INTRO.firstDur + INTRO.firstStagger * (split.chars.length - 1);
            open
              .to(split.chars, { yPercent: 0, duration: INTRO.firstDur, stagger: INTRO.firstStagger }, INTRO.first)
              // Les lettres posées, le mot redevient un mot (crénage natif).
              .add(() => {
                unsplit?.();
                unsplit = null;
              }, landed + 0.05);
          } else if (firstLine) {
            open.to(firstLine, { yPercent: 0, duration: INTRO.firstDur }, INTRO.first);
          }
          if (lastLine) open.to(lastLine, { yPercent: 0, duration: INTRO.lastDur }, INTRO.last);
        };

        let cancelled = false;
        let started = skip;
        let cap = 0;

        // Les premières images du filet sont une animation CSS (fluide même
        // pendant l'hydratation) ; GSAP reprend la valeur atteinte.
        const crept = Number(gsap.getProperty(trace, 'scaleX')) || 0;
        gsap.set(trace, { animation: 'none', scaleX: skip ? 1 : Math.max(0.1, crept), autoAlpha: 1 });

        const finishNow = safe(() => {
          started = true;
          window.clearTimeout(cap);
          gsap.set(trace, { scaleX: 1 });
          if (!named) gsap.set(nameLines, { yPercent: 0 });
          open.progress(1);
        });
        const onPageShow = (event: PageTransitionEvent) => {
          // Restauration bfcache en cours d'intro : on conclut, sans rejouer.
          if (event.persisted && open.progress() < 1) finishNow();
        };
        window.addEventListener('pageshow', onPageShow);

        if (skip) {
          gsap.set(nameLines, { yPercent: 0 });
          open.progress(1);
        } else {
          lockScroll();
          // Lenis est créé après cet effet : le verrou est reposé une fois qu'il existe.
          gsap.delayedCall(0.08, () => {
            if (isScrollLocked()) lockScroll();
          });

          let seen = false;
          try {
            seen = window.sessionStorage.getItem(SEEN_KEY) === '1';
          } catch {
            seen = false;
          }
          const fontSet: FontFaceSet | undefined = document.fonts;
          const fontsLate = fontSet ? fontSet.status !== 'loaded' : false;
          const traceTo = trace ? gsap.quickTo(trace, 'scaleX', { duration: 0.7, ease: 'power3.out' }) : null;
          const base = Math.max(0.1, crept);
          let done = 0;
          const advance = (weight: number) => {
            done += weight;
            if (!cancelled && !started) traceTo?.(base + (0.9 - base) * Math.min(1, done));
          };
          const faceOf = (el: Element | null | undefined, text: string) => {
            if (!el || !fontSet) return Promise.resolve();
            const cs = window.getComputedStyle(el);
            return fontSet.load(`${cs.fontStyle} ${cs.fontWeight} 1em ${cs.fontFamily}`, text).then(
              () => undefined,
              () => undefined,
            );
          };
          const fontsReady = Promise.all([
            faceOf(nameLines[0], `${hero.firstName}${hero.lastName}`),
            faceOf(tagline, opening.tagline),
            faceOf(metas[0], opening.edition),
          ]).then(() => advance(0.4));
          const imageReady = (heroImg ? heroImg.decode().then(() => undefined, () => undefined) : Promise.resolve()).then(() => advance(0.6));

          const go = safe(() => {
            if (cancelled || started) return;
            started = true;
            played = true;
            window.clearTimeout(cap);
            traceTo?.(1);
            // UN seul refresh, et seulement si des polices sont arrivées entre-temps.
            if (fontsLate) ScrollTrigger.refresh();
            stageName();
            // Visite répétée dans la session : même geste, plus court.
            open.timeScale(seen ? 2.2 : 1).play();
          });
          cap = window.setTimeout(go, 2500);
          void Promise.all([fontsReady, imageReady])
            // Les polices secondaires ont un court délai de grâce, pas un droit de veto.
            .then(() => (fontSet ? Promise.race([fontSet.ready, new Promise((resolve) => window.setTimeout(resolve, 350))]) : undefined))
            .then(go);
        }

        return () => {
          cancelled = true;
          unsplit?.();
          delete rootEl.dataset.live;
          window.clearTimeout(cap);
          window.removeEventListener('pageshow', onPageShow);
          ScrollTrigger.removeEventListener('refresh', onRefresh);
          removePointer();
          unregisterQA();
          open.kill();
          cueLoop?.kill();
          [chrome, front, behind, phoneChrome, immersionCopy].forEach((latch) => latch?.kill());
          [captionRoll, wordRoll, countRoll, noteRoll].forEach((roller) => roller?.kill());
          unlockScroll();
        };
      });

      /* Filet de sécurité : un scroll verrouillé est un défaut bloquant. */
      const release = () => unlockScroll();
      window.addEventListener('keydown', release, { once: true });
      const safety = window.setTimeout(() => {
        release();
        sendReady();
      }, 4200);

      return () => {
        mm.revert();
        window.removeEventListener('keydown', release);
        window.clearTimeout(safety);
        unlockScroll();
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className={`act ${styles.act}`} style={FILM_RESERVE} aria-label={opening.edition}>
      <div className={styles.actMarkers} aria-hidden="true">
        {STORY_ACT_MARKERS.map((marker, index) => (
          <span className={styles.actMarker} id={marker.id} key={marker.id} style={markerStyle(index)} />
        ))}
      </div>

      <div ref={stage} className={styles.stage}>
        <h1 className="visually-hidden">
          {hero.firstName} {hero.lastName} — {opening.tagline}
        </h1>

        <div className={styles.motionStory}>
          {/* Les sols. Encre (stage) → vin (salle de projection). */}
          <div className={styles.room} data-room aria-hidden="true" />
          <div className={styles.glow} data-glow aria-hidden="true" />

          {/* Gabarits invisibles : la géométrie est écrite en CSS, mesurée en JS. */}
          <span className={`${styles.heroGeom} ${styles.traceSlot}`} aria-hidden="true">
            <span className={styles.trace} data-trace />
          </span>
          <span className={`${styles.heroGeom} ${styles.heroSlot}`} data-slot="hero" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span className={styles.mark} data-mark data-corner={i} key={i}>
                <i data-mark-arm="x" />
                <i data-mark-arm="y" />
              </span>
            ))}
          </span>
          <span className={`${styles.screenGeom} ${styles.screenSlot}`} data-slot="screen" aria-hidden="true" />

          {/* ---------- L'OUVERTURE ---------- */}
          <div className={styles.aperture} data-aperture aria-hidden="true">
            <div className={styles.apertureIntro} data-aperture-intro>
              <div className={`${styles.layer} ${styles.heroLayer}`} data-reel-layer="hero">
                <div className={styles.heroBox} data-hero-box>
                  <Media item={heroVertical} locale={locale} className={styles.fill} sizes="(max-width: 1023px) 70vh, 100vw" />
                </div>
              </div>

              {SOCIAL_FRAMES.map(({ media, sizes }) => (
                <div className={styles.layer} data-reel-layer="social" key={media.id}>
                  <div className={styles.reelImage} data-reel-image>
                    <Media item={media} locale={locale} className={styles.fill} loading="eager" sizes={sizes} />
                  </div>
                </div>
              ))}

              {/* Formats : posés dans la géométrie exacte de l'écran. */}
              <div className={`${styles.screenGeom} ${styles.formats}`}>
                <div className={`${styles.format} ${styles.feed}`} data-format>
                  <div className={styles.formatImage} data-format-image>
                    <div className={styles.feedHead}>
                      <span>GD</span>
                      <strong>{labels.feed}</strong>
                    </div>
                    <div className={styles.feedGrid}>
                      {FEED_CELLS.map((m) => (
                        <Media key={m.id} item={m} locale={locale} compact className={styles.feedCell} sizes="(max-width: 1023px) 34vw, 21vh" />
                      ))}
                    </div>
                  </div>
                </div>
                <div className={styles.format} data-format>
                  <div className={styles.formatImage} data-format-image>
                    <Media item={phoneFeed[2]!} locale={locale} className={styles.fill} sizes="(max-width: 1023px) 132vw, 84vh" />
                  </div>
                  <span className={styles.reelBar}><i /></span>
                </div>
                <div className={styles.format} data-format>
                  <div className={styles.formatImage} data-format-image>
                    <Media item={phoneStory} locale={locale} className={styles.fill} sizes="(max-width: 1023px) 74vw, 47vh" />
                  </div>
                  <span className={styles.storyBar}><i /><i /><i /></span>
                </div>
              </div>

              <div className={styles.layer} data-reel-layer="campaign">
                <div className={styles.campaignPan} data-campaign-pan>
                  <div className={styles.reelImage} data-reel-image>
                    <Media item={socialPortal} locale={locale} className={styles.fill} loading="eager" sizes="max(100vw, 207vh)" />
                  </div>
                </div>
              </div>

              <span className={styles.safelight} data-safelight />
              <span className={styles.burn} data-burn><i /><i /></span>
              <span className={styles.scrim} data-scrim />
            </div>
          </div>

          {/* ---------- 1 · BLACK ROOM ---------- */}
          <div className={styles.openingChrome} data-chrome-host>
            <span className={`${styles.edition} micro`} data-chrome-bit>{opening.edition}</span>
            <span className={`${styles.axis} micro`} data-chrome-bit>{opening.axis}</span>
            <span className={`${styles.counter} micro`} data-chrome-bit>00 — {labels.develop}</span>
          </div>

          <div className={`${styles.name} ${styles.nameFirst}`} data-name aria-hidden="true">
            <span className={styles.nameDepth} data-name-depth>
              <span className={styles.mask}><span data-name-line>{kerned(hero.firstName)}</span></span>
            </span>
          </div>
          <div className={`${styles.name} ${styles.nameLast}`} data-name aria-hidden="true">
            <span className={styles.nameDepth} data-name-depth>
              <span className={styles.mask}><span data-name-line>{kerned(hero.lastName)}</span></span>
            </span>
          </div>
          {/* Le h1 porte déjà la phrase : ce jumeau visuel est muet. */}
          <p className={`${styles.tagline} lead`} data-chrome-host aria-hidden="true">
            <span data-chrome-tagline>{opening.tagline}</span>
          </p>
          <div className={styles.cue} data-chrome-host aria-hidden="true">
            <span className={`${styles.cueLabel} micro`} data-cue-part>{labels.scroll}</span>
            <span className={styles.cueLine} data-cue-part><i data-cue-drop /></span>
          </div>

          {/* ---------- 2 · FULL BLEED ---------- */}
          <div className={`${styles.copy} ${styles.frontCopy}`} data-latch="front">
            <span className={styles.shade} data-shade aria-hidden="true" />
            <span className={`${styles.chapter} micro`} data-fade>02 / {social.heading}</span>
            <h2 className={styles.frontTitle} data-lines="lead">{social.front}</h2>
            <p className={`${styles.statement} ${styles.frontStatement} lead`}>
              {sentences(social.frontStatement).map((sentence) => (
                <span className={styles.sentence} data-lines="support" key={sentence}>{sentence} </span>
              ))}
            </p>
          </div>

          <div className={`${styles.frameCaption} ${styles.roll} micro`} data-roll="caption" aria-hidden="true">
            {SOCIAL_FRAMES.map(({ layer }, index) => (
              <span key={layer}>{labels.frame} {pad(index + 2)} — {social.layers[layer]}</span>
            ))}
          </div>

          <div className={`${styles.copy} ${styles.behindCopy}`} data-latch="behind">
            <span className={styles.shade} data-shade aria-hidden="true" />
            <span className={`${styles.chapter} micro`} data-fade>02.2 / {labels.layers}</span>
            <h3 className={styles.behindTitle} data-lines="lead">{social.behind}</h3>
            <p className={`${styles.statement} ${styles.behindStatement} lead`}>
              {sentences(social.statement).map((sentence) => (
                <span className={styles.sentence} data-lines="support" key={sentence}>{sentence} </span>
              ))}
            </p>
            <div className={styles.strip} data-fade>
              <span className={styles.stripTrack}><span className={styles.stripFill} data-strip-fill /></span>
              <ol className={styles.stripList}>
                {social.layers.map((layer, index) => (
                  <li data-strip-item key={layer}>
                    <span className={styles.stripNo}>{pad(index + 1)}</span>
                    {layer}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* ---------- 3 · PROJECTEUR ---------- */}
          <div className={styles.phoneCopy} data-latch="phone">
            <span className={`${styles.chapter} ${styles.phoneChapter} micro`} data-fade>03 / {phone.heading}</span>
            <span className={`${styles.phoneMeta} micro`} data-fade aria-hidden="true">{labels.screen} · {labels.reel}</span>
            <div className={styles.phoneHead}>
              <div className={`${styles.beatCount} micro`} data-fade aria-hidden="true">
                <span className={styles.roll} data-roll="count">
                  {phone.beats.map((beat, index) => (
                    <span key={beat}>{pad(index + 1)}</span>
                  ))}
                </span>
                <span>/ {pad(phone.beats.length)}</span>
              </div>
              <div className={`${styles.beatWords} ${styles.roll}`} data-roll="word" aria-hidden="true">
                {phone.beats.map((beat) => (
                  <span key={beat}>{beat}</span>
                ))}
              </div>
              <ol className={styles.rail} data-fade aria-hidden="true">
                {phone.beats.map((beat, index) => (
                  <li data-rail-item key={beat}>
                    <span className={styles.railLabel}><i>{pad(index + 1)}</i><b>{beat}</b></span>
                    <span className={styles.railTrack}><span className={styles.railFill} data-rail-fill /></span>
                  </li>
                ))}
              </ol>
            </div>
            <div className={styles.beatNotes} data-roll="note">
              {phone.notes.map((note, index) => (
                <p key={note}>
                  <span className="visually-hidden">{phone.beats[index]} — </span>
                  {note}
                </p>
              ))}
            </div>
          </div>

          {/* ---------- 4 · IMMERSION ---------- */}
          <div className={`${styles.copy} ${styles.immersionCopy}`} data-latch="immersion">
            <span className={styles.shade} data-shade aria-hidden="true" />
            <span className={`${styles.chapter} micro`} data-fade>04 / {immersion.heading}</span>
            <h2 className={styles.immersionTitle} data-lines="lead">{immersion.heading}</h2>
            <p className={`${styles.statement} ${styles.immersionStatement} lead`}>
              {sentences(immersion.statement).map((sentence) => (
                <span className={styles.sentence} data-lines="support" key={sentence}>{sentence} </span>
              ))}
            </p>
          </div>

          {/* ---------- 5 · TIRAGE → relais ActProcess ----------
              La lumière rallumée : sol ivoire + carnet, dans un même cadre. */}
          <div className={styles.light} data-light aria-hidden="true">
            <div className={styles.paperRoom} />
            <NotebookFrame locale={locale} marker="story" />
          </div>
        </div>

        {reduced && <ReducedStory content={content} locale={locale} />}
      </div>
    </section>
  );
}
