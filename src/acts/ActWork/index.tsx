'use client';

import { useRef, type ReactNode } from 'react';

import type { Content } from '@/content';
import type { Locale } from '@/content/locales';
import {
  comptoirMedia,
  comptoirTexture,
  mgcMedia,
  yunaMedia,
  yunaShared,
  type MediaItem,
} from '@/content/media';
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap';
import { DUR, EASE, MQ, SCRUB, STAGGER } from '@/lib/motion';
import { Media } from '@/ui/Media';

import styles from './ActWork.module.css';
import {
  latchAll,
  latchLines,
  latchPlate,
  latchRise,
  latchRoll,
  latchRule,
  runCues,
  type Cue,
  type Latch,
} from './reveal';
import { WorkJourneyBridge } from './WorkJourneyBridge';

interface Props {
  content: Content;
  locale: Locale;
}

type Project = Content['work']['projects'][number];
type CaseLabels = Content['work']['caseLabels'];

/** Un bloc révélé : son ancre de mesure et son entrée. */
interface Block {
  anchor: HTMLElement;
  latch: Latch;
  /** Part de la hauteur d'écran à laquelle le haut du bloc déclenche l'entrée. */
  lead?: number;
}

/* Même `sizes` que le tirage du cadre de raccord : le navigateur choisit le
   même fichier, donc les mêmes pixels de part et d'autre du raccord. */
const PROOF_SIZES = '(max-width: 1023px) 54vw, 29vw';

/* Inclinaisons du collage Marseille Girls Club : posé de travers, puis redressé. */
const MGC_TILT = { from: [-3.2, 2.4, -4.4, 3.1], to: [-0.9, 0.6, -1.2, 0.8] } as const;
const MGC_TILT_MOBILE = { from: [-1.8, 1.4, 0, 0], to: [0, 0, 0, 0] } as const;
/* La pile d'origine des trois autres tirages : centre décalé (en largeur du
   tirage de tête) pour que chacun dépasse d'un bord, et inclinaison franche. */
const MGC_PILE = [
  { x: 0.2, y: -0.28, r: 7 },
  { x: -0.3, y: 0.34, r: -8 },
  { x: 0.36, y: 0.38, r: 5 },
] as const;

const pad = (value: number) => String(value).padStart(2, '0');

/** Compteur à deux valeurs : la bande remonte d'une ligne à l'entrée. */
function Roll({ from, to }: { from: string; to: string }) {
  return (
    <span className={styles.roll}>
      <span className={styles.rollStrip} data-roll-strip>
        <span aria-hidden="true">{from}</span>
        <span>{to}</span>
      </span>
    </span>
  );
}

/**
 * Tirage d'un projet. `bare` laisse le média strictement tel que dans le cadre
 * de raccord ; sinon une fenêtre le recadre pour la révélation et la profondeur.
 */
function Plate({
  item,
  locale,
  sizes,
  depth = false,
  bare = false,
  caption,
  children,
}: {
  item: MediaItem;
  locale: Locale;
  sizes: string;
  depth?: boolean;
  bare?: boolean;
  caption?: { key: string; label: string };
  children?: ReactNode;
}) {
  return (
    <figure className={styles.plate} data-plate={bare ? 'bare' : 'window'}>
      {!bare && <span className={styles.plateShadow} data-plate-shadow aria-hidden="true" />}
      <div
        className={bare ? undefined : styles.plateWindow}
        data-plate-window={bare ? undefined : ''}
        data-depth={depth ? '' : undefined}
      >
        <div className={styles.plateLayer} data-plate-depth={depth ? '' : undefined}>
          <div className={styles.plateLayer} data-plate-inner>
            <Media item={item} locale={locale} compact={!bare} sizes={sizes} />
          </div>
        </div>
      </div>
      {children}
      {caption && (
        <figcaption className={`${styles.plateCaption} micro`} data-plate-caption>
          <span className={styles.captionKey}>{caption.key}</span>
          <span>{caption.label}</span>
        </figcaption>
      )}
    </figure>
  );
}

function ProjectSection({
  project,
  locale,
  labels,
  index,
  handoff,
}: {
  project: Project;
  locale: Locale;
  labels: CaseLabels;
  index: number;
  handoff: { title: string; sentence: string };
}) {
  const root = useRef<HTMLElement>(null);
  const media =
    project.id === 'yuna'
      ? [...yunaMedia, yunaShared]
      : project.id === 'mgc'
        ? mgcMedia
        : comptoirMedia;
  const evidence = project.caseStudy.evidence;

  useGSAP(
    () => {
      const rootEl = root.current;
      if (!rootEl) return;
      const q = gsap.utils.selector(rootEl);
      const one = (selector: string) => q<HTMLElement>(selector)[0];
      const track = one('[data-project-track]');
      const visual = one('[data-project-visual]');
      const dossier = one('[data-project-dossier]');
      if (!track || !visual || !dossier) return;
      const isYuna = project.id === 'yuna';
      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: MQ.desktop,
          isMobile: MQ.mobile,
          isReduced: MQ.reduced,
          isFine: MQ.finePointer,
        },
        (context) => {
          const { isDesktop, isReduced, isFine } = context.conditions as {
            isDesktop: boolean;
            isReduced: boolean;
            isFine: boolean;
          };
          /* Changer de requête rejoue tout ce contexte, et l'annulation des
             tweens superposés peut laisser un état de départ en ligne (un
             tirage décalé, une fenêtre fermée) : on repart d'un style vierge. */
          context.ignore(() => {
            const layers = q<HTMLElement>(
              '[data-project-media], [data-plate], [data-plate-window], [data-plate-depth], [data-plate-inner], [data-plate-shadow], [data-plate-caption], [data-comptoir-depth], [data-comptoir-drift], [data-comptoir-media]',
            );
            const prints = one('[data-comptoir-media]')?.parentElement;
            gsap.set(prints ? [...layers, prints] : layers, {
              clearProps: 'transform,translate,rotate,scale,clipPath,opacity,visibility',
            });
          });
          if (isReduced) return;

          if (isYuna) {
            // Le cadre épinglé d'ActProcess contient déjà cette couverture :
            // la section ne se montre qu'à la frontière physique, et rend la
            // main à ActProcess quand on remonte.
            gsap.set(rootEl, { autoAlpha: 0 });
            ScrollTrigger.create({
              trigger: rootEl,
              start: 'top top',
              end: 'bottom top',
              onEnter: () => gsap.set(rootEl, { autoAlpha: 1 }),
              onEnterBack: () => gsap.set(rootEl, { autoAlpha: 1 }),
              onLeaveBack: () => gsap.set(rootEl, { autoAlpha: 0 }),
              onRefresh: (self) => {
                gsap.set(rootEl, { autoAlpha: self.scroll() >= self.start ? 1 : 0 });
              },
            });
          }

          /* ------------------------------------------------------------
             Entrées verrouillées. `first` = premier écran (sous le cache
             pour Yuna, au fil du scroll sinon) ; `flow` = le reste.
             ------------------------------------------------------------ */
          const first: Block[] = [];
          const flow: Block[] = [];
          // Le cache de Yuna se retire par le bas : la cascade part du bas.
          const order = isYuna ? 'end' : 'start';

          // En-tête de folio : métadonnées en cascade, compteur, filet de l'onglet.
          const head = one('[data-project-head]');
          if (head) {
            first.push({
              anchor: head,
              latch: latchAll(
                latchRise(q('[data-project-meta] > span'), { y: 10 }),
                latchRise(q('[data-project-tab] [data-rise]'), { y: 10, delay: 0.14 }),
                latchRoll(q('[data-project-tab] [data-roll-strip]'), { delay: 0.24 }),
                latchRule(q('[data-project-tab] [data-rule]'), { delay: 0.2 }),
              ),
              lead: 0.92,
            });
          }

          const name = one('[data-project-name]');
          if (name) {
            first.push({
              anchor: name,
              latch: latchLines(name, { aria: 'auto', travel: 150, from: order }),
              lead: 0.84,
            });
          }

          const copyBlock = one('[data-project-copy-block]');
          const copy = one('[data-project-copy]');
          if (copyBlock && copy) {
            first.push({
              anchor: copyBlock,
              latch: latchAll(
                latchRule(q('[data-project-copy-block] [data-rule]')),
                latchLines(copy, { delay: 0.1 }),
              ),
            });
          }

          // Sur bureau, le collage de MGC entre par sa distribution, pas par des fenêtres.
          const dealsCollage = project.id === 'mgc' && isDesktop;
          q<HTMLElement>('[data-plate="window"]').forEach((figure) => {
            if (dealsCollage) return;
            first.push({
              anchor: figure,
              latch: latchPlate(figure, { from: isYuna ? 'bottom' : 'top' }),
              lead: 0.9,
            });
          });
          // Le tirage de raccord reste immobile ; seule sa légende entre.
          q<HTMLElement>('[data-plate="bare"] [data-plate-caption]').forEach((caption) => {
            first.push({ anchor: caption, latch: latchRise([caption], { y: 10 }) });
          });

          const band = one('[data-project-band]');
          if (band) {
            flow.push({
              anchor: band,
              latch: latchAll(
                latchRise(q('[data-project-note]'), { y: 10 }),
                latchRule(q('[data-project-band] [data-rule]'), { delay: 0.08 }),
                latchRise(q('[data-project-band] li'), { y: 10, delay: 0.16 }),
              ),
              lead: 0.95,
            });
          }

          const heading = one('[data-case-heading]');
          const caseName = one('[data-case-name]');
          if (heading && caseName) {
            flow.push({
              anchor: heading,
              latch: latchAll(
                latchRise(q('[data-case-heading] [data-rise]'), { y: 10 }),
                latchRoll(q('[data-case-heading] [data-roll-strip]'), { delay: 0.12 }),
                latchLines(caseName, { delay: 0.06, travel: 150 }),
              ),
            });
          }

          const decision = one('[data-case-decision]');
          const decisionCopy = one('[data-case-decision-copy]');
          if (decision && decisionCopy) {
            flow.push({
              anchor: decision,
              latch: latchAll(
                latchRise(q('[data-case-decision] [data-rise]'), { y: 10 }),
                latchLines(decisionCopy, { delay: 0.08 }),
              ),
            });
          }

          const grid = one('[data-case-grid]');
          const rows = q<HTMLElement>('[data-case-row]');
          const topRule = q<HTMLElement>('[data-case-grid] > [data-rule="top"]');
          const bottomRule = q<HTMLElement>('[data-case-grid] > [data-rule="bottom"]');
          const rowText = (row: HTMLElement) => Array.from(row.querySelectorAll('[data-rise]'));
          const rowRule = (row: HTMLElement) => Array.from(row.querySelectorAll('[data-rule]'));
          if (grid && isDesktop) {
            // Trois colonnes côte à côte : la grille se trace, puis se remplit.
            flow.push({
              anchor: grid,
              latch: latchAll(
                latchRule(topRule),
                latchRule(rows.flatMap(rowRule), { axis: 'y', delay: 0.14, stagger: STAGGER.base }),
                ...rows.map((row, rowIndex) =>
                  latchRise(rowText(row), { delay: 0.2 + rowIndex * STAGGER.base }),
                ),
                latchRule(bottomRule, { delay: 0.3 }),
              ),
            });
          } else if (grid) {
            // Lignes empilées : chacune entre quand on y arrive.
            flow.push({ anchor: grid, latch: latchRule(topRule), lead: 0.92 });
            rows.forEach((row) => {
              flow.push({
                anchor: row,
                latch: latchAll(latchRule(rowRule(row)), latchRise(rowText(row), { delay: 0.08 })),
              });
            });
            if (bottomRule[0]) {
              flow.push({ anchor: bottomRule[0], latch: latchRule(bottomRule), lead: 0.92 });
            }
          }

          const rail = one('[data-case-proofs]');
          if (rail) {
            flow.push({
              anchor: rail,
              latch: latchAll(
                latchRise(q('[data-case-proofs] [data-rise="label"]'), { y: 10 }),
                ...q<HTMLElement>('[data-case-proof]').map((proof, proofIndex) =>
                  latchRise(Array.from(proof.children), {
                    delay: 0.1 + proofIndex * STAGGER.base,
                    stagger: STAGGER.tight,
                  }),
                ),
              ),
              lead: 0.92,
            });
          }

          /* ------------------------------------------------------------
             Pilotes. Un seul déclencheur par projet lit le scroll réel ;
             les positions sont mesurées au refresh, jamais par image.
             ------------------------------------------------------------ */
          const stick = () => Math.max(0, track.offsetHeight - visual.offsetHeight);
          const flowBlocks = isYuna ? flow : [...first, ...flow];
          let flowCues: Cue[] = [];
          let viewport = { width: window.innerWidth, height: window.innerHeight };

          const measureFlow = (scroll: number): Cue[] => {
            viewport = { width: window.innerWidth, height: window.innerHeight };
            // Après l'épinglage CSS, le visuel repart de la fin de sa course.
            const visualRect = visual.getBoundingClientRect();
            const visualTop = track.getBoundingClientRect().top + scroll + stick();
            return flowBlocks.map(({ anchor, latch, lead = 0.88 }) => {
              const rect = anchor.getBoundingClientRect();
              const top = visual.contains(anchor)
                ? visualTop + rect.top - visualRect.top
                : rect.top + scroll;
              return {
                latch,
                showAt: top - viewport.height * lead,
                hideAt: top - viewport.height * 1.03,
                pastAt: top + rect.height,
              };
            });
          };

          ScrollTrigger.create({
            trigger: rootEl,
            start: 'top bottom',
            end: 'bottom top',
            onRefresh: (self) => {
              flowCues = measureFlow(self.scroll());
              runCues(flowCues, self.scroll(), true);
            },
            onUpdate: (self) => runCues(flowCues, self.scroll(), false),
          });

          /* ------------------------------------------------------------
             Profondeur au pointeur : quelques pour cent, jamais plus que
             la marge de recadrage. Position lue dans la fenêtre, sans
             mesure de mise en page.
             ------------------------------------------------------------ */
          let armed = !isYuna;
          const drifts: { x: gsap.QuickToFunc; y: gsap.QuickToFunc; amount: number }[] = [];
          const settleDrift = () => drifts.forEach(({ x, y }) => { x(0); y(0); });
          let removePointer = () => {};
          if (isFine) {
            const add = (el: HTMLElement | undefined, unit: 'px' | '%', amount: number) => {
              if (!el) return;
              const vars = { duration: DUR.editorial, ease: EASE.move };
              drifts.push({
                x: gsap.quickTo(el, unit === '%' ? 'xPercent' : 'x', vars),
                y: gsap.quickTo(el, unit === '%' ? 'yPercent' : 'y', vars),
                amount,
              });
            };
            if (isYuna) add(one('[data-plate="bare"]'), 'px', 14);
            if (project.id === 'mgc') add(one('[data-depth] [data-plate-inner]'), '%', 2.4);
            if (project.id === 'comptoir') {
              add(one('[data-comptoir-drift]'), '%', 1.4);
              add(one('[data-comptoir-media]'), 'px', -12);
            }
            const onMove = (event: PointerEvent) => {
              if (!armed) return;
              const nx = event.clientX / viewport.width - 0.5;
              const ny = event.clientY / viewport.height - 0.5;
              drifts.forEach(({ x, y, amount }) => { x(-nx * amount); y(-ny * amount); });
            };
            visual.addEventListener('pointermove', onMove, { passive: true });
            visual.addEventListener('pointerleave', settleDrift, { passive: true });
            removePointer = () => {
              visual.removeEventListener('pointermove', onMove);
              visual.removeEventListener('pointerleave', settleDrift);
            };
          }

          /* ------------------------------------------------------------
             Mouvements liés au scroll : uniquement des images et des
             calques, jamais du texte de lecture.
             ------------------------------------------------------------ */
          const mediaEls = q<HTMLElement>('[data-project-media]');
          const toggleLayers = (layers: (HTMLElement | undefined)[]) => ({ isActive }: { isActive: boolean }) => {
            gsap.set(layers.filter(Boolean), { willChange: isActive ? 'transform' : 'auto' });
          };

          if (isYuna) {
            const handoffEl = one('[data-yuna-handoff]');
            if (handoffEl) {
              let blindCues: Cue[] = [];
              // Le pointeur ne déplace le tirage qu'une fois la page tournée :
              // pendant le raccord il doit rester superposé à son double.
              const pointerLatch: Latch = {
                get shown() { return armed; },
                show: () => { armed = true; },
                hide: () => { armed = false; settleDrift(); },
              };
              const measureBlind = () => {
                const visualRect = visual.getBoundingClientRect();
                const height = handoffEl.offsetHeight || viewport.height;
                blindCues = first.map(({ anchor, latch }) => {
                  // Le cache découvre la page de bas en haut : un bloc entre
                  // dès que son pied sort de sous le bord.
                  const bottom = anchor.getBoundingClientRect().bottom - visualRect.top;
                  const showAt = gsap.utils.clamp(0.02, 0.96, 1 - bottom / height + 0.02);
                  return { latch, showAt, hideAt: showAt - 0.05, pastAt: 2 };
                });
                blindCues.push({ latch: pointerLatch, showAt: 0.995, hideAt: 0.98, pastAt: 2 });
              };

              // Le dernier cadrage de la stratégie et le premier de Yuna
              // partagent leur géométrie : la page tourne autour du même tirage.
              gsap.fromTo(
                handoffEl,
                { clipPath: 'inset(0% 0% 0% 0%)' },
                {
                  clipPath: 'inset(0% 0% 100% 0%)',
                  ease: EASE.scrub,
                  // Les entrées suivent le cache tel qu'il est rendu, lissage compris.
                  onUpdate(this: gsap.core.Tween) {
                    runCues(blindCues, this.progress(), false);
                  },
                  scrollTrigger: {
                    trigger: track,
                    start: 'top top',
                    end: () => `+=${stick()}`,
                    scrub: SCRUB.narrative,
                    invalidateOnRefresh: true,
                    onRefresh: (self) => {
                      measureBlind();
                      runCues(blindCues, self.progress, true);
                    },
                    onToggle: ({ isActive }) => {
                      gsap.set(handoffEl, { willChange: isActive ? 'clip-path' : 'auto' });
                    },
                  },
                },
              );
            }

            // Une fois la page tournée, les tirages glissent à des vitesses
            // légèrement différentes : le grand flotte au-dessus des petits.
            const rates = [-0.05, 0.03, -0.085, -0.02];
            gsap
              .timeline({
                defaults: { ease: EASE.scrub },
                scrollTrigger: {
                  trigger: track,
                  start: () => `top+=${stick()} top`,
                  end: 'bottom top',
                  scrub: SCRUB.narrative,
                  invalidateOnRefresh: true,
                  onToggle: toggleLayers(mediaEls),
                },
              })
              .to(mediaEls, { y: (i: number) => window.innerHeight * (rates[i] ?? 0) }, 0);
          }

          if (project.id === 'mgc') {
            const tilt = isDesktop ? MGC_TILT : MGC_TILT_MOBILE;
            const rates = isDesktop ? [0.05, 0.09, 0.03, 0.12] : [0.03, 0.06, 0, 0];
            const depthEl = one('[data-plate-depth]');
            const [lead, ...dealt] = mediaEls;
            const prints = mediaEls.map((el) => el.querySelector<HTMLElement>('[data-plate]') ?? el);
            if (depthEl) gsap.set(depthEl, { scale: 1.1 });
            const tl = gsap.timeline({
              defaults: { ease: EASE.scrub },
              scrollTrigger: {
                trigger: visual,
                start: 'top bottom',
                end: 'bottom top',
                scrub: SCRUB.narrative,
                invalidateOnRefresh: true,
                onToggle: toggleLayers([...mediaEls, ...prints, depthEl]),
              },
            });
            // L'image principale glisse moins vite que son cadre.
            if (depthEl) tl.fromTo(depthEl, { yPercent: -3.4 }, { yPercent: 3.4, duration: 1 }, 0);

            if (isDesktop && lead && dealt.length > 0) {
              /* Le collage est distribué depuis une pile : la photo de la
                 communauté arrive seule avec la page, les autres glissées
                 dessous, puis chacune part vers sa place en se redressant.
                 La parallaxe passe aux tirages pour laisser les cases libres. */
              const centre = (el: HTMLElement) => ({
                x: el.offsetLeft + el.offsetWidth / 2,
                y: el.offsetTop + el.offsetHeight / 2,
              });
              const pile = (i: number, axis: 'x' | 'y') => {
                const slot = dealt[i];
                const spot = MGC_PILE[i];
                if (!slot || !spot) return 0;
                return centre(lead)[axis] + spot[axis] * lead.offsetWidth - centre(slot)[axis];
              };
              tl.fromTo(
                prints,
                { y: (i: number) => window.innerHeight * (rates[i] ?? 0) },
                { y: (i: number) => -window.innerHeight * (rates[i] ?? 0), duration: 1 },
                0,
              )
                .fromTo(
                  lead,
                  { rotation: tilt.from[0] },
                  { rotation: tilt.to[0], duration: 0.3, ease: EASE.handoff },
                  0.16,
                );
              /* Un tween par tirage : en `stagger`, les suivants perdraient leur
                 place dans la pile quand le scrub repasse avant leur départ. */
              dealt.forEach((slot, i) => {
                tl.fromTo(
                  slot,
                  { x: () => pile(i, 'x'), y: () => pile(i, 'y'), rotation: MGC_PILE[i]?.r ?? 0 },
                  { x: 0, y: 0, rotation: tilt.to[i + 1] ?? 0, duration: 0.2, ease: EASE.handoff },
                  0.19 + i * 0.035,
                );
              });
            } else {
              tl.fromTo(
                mediaEls,
                { y: (i: number) => window.innerHeight * (rates[i] ?? 0) },
                { y: (i: number) => -window.innerHeight * (rates[i] ?? 0), duration: 1 },
                0,
              ).fromTo(
                mediaEls,
                { rotation: (i: number) => tilt.from[i] ?? 0 },
                { rotation: (i: number) => tilt.to[i] ?? 0, duration: 0.42 },
                0.08,
              );
            }
          }

          if (project.id === 'comptoir') {
            const macro = one('[data-comptoir-depth]');
            const prints = one('[data-comptoir-media]')?.parentElement ?? undefined;
            const tl = gsap.timeline({
              defaults: { ease: EASE.scrub },
              scrollTrigger: {
                trigger: visual,
                start: 'top bottom',
                end: 'bottom top',
                scrub: SCRUB.narrative,
                invalidateOnRefresh: true,
                onToggle: toggleLayers([macro, prints]),
              },
            });
            /* Le geste unique du Comptoir : un zoom macro très lent et continu
               sur la matière, que le titre contredit d'une dérive inverse. Les
               tirages, eux, défilent un peu plus vite que la page. */
            if (macro) {
              tl.fromTo(macro, { yPercent: -5, scale: 1.1 }, { yPercent: 5, scale: 1.22, duration: 1 }, 0);
            }
            const title = one('[data-project-name]');
            if (title) {
              tl.fromTo(
                title,
                { y: () => window.innerHeight * 0.035 },
                { y: () => -window.innerHeight * 0.035, duration: 1 },
                0,
              );
            }
            if (prints) {
              tl.fromTo(
                prints,
                { y: () => window.innerHeight * 0.05 },
                { y: () => -window.innerHeight * 0.05, duration: 1 },
                0,
              );
            }
          }

          return () => removePointer();
        },
      );
      return () => mm.revert();
    },
    { scope: root },
  );

  const caseRows = [
    [labels.challenge, project.caseStudy.challenge],
    [labels.direction, project.caseStudy.direction],
    [labels.outcome, project.caseStudy.outcome],
  ] as const;

  return (
    <section ref={root} className={styles.project} data-project={project.id} aria-labelledby={`${project.id}-title`}>
      <div className={styles.visualTrack} data-project-track>
        <div className={styles.projectVisual} data-project-visual>
          {project.id === 'yuna' && (
            <div className={styles.yunaHandoff} data-yuna-handoff aria-hidden="true">
              <span className={`${styles.handoffIndex} micro`}>06 / Portfolio</span>
              <span className={`${styles.handoffTitle} display`}>{handoff.title}</span>
              <span className={styles.handoffStatement}>{handoff.sentence}</span>
              <span className={styles.handoffRule} />
              <div className={styles.handoffProof}>
                <Media item={yunaMedia[0]!} locale={locale} sizes={PROOF_SIZES} />
                <span className={`${styles.handoffStamp} micro`}>Campaign / Yuna Bijoux</span>
                <span className={styles.handoffCrop} />
              </div>
            </div>
          )}
          {project.id === 'comptoir' && (
            <div className={styles.macro}>
              <div className={styles.macroLayer} data-comptoir-depth>
                <div className={styles.macroLayer} data-comptoir-drift>
                  <Media item={comptoirTexture} locale={locale} className="fill-frame" sizes="(max-width: 1023px) 180svh, 100vw" />
                </div>
              </div>
            </div>
          )}

          <div className={styles.folioHead} data-project-head>
            <div className={`${styles.meta} micro`} data-project-meta>
              <span>{project.role}</span>
              <span>{project.place}</span>
              <span>{project.period}</span>
            </div>
            <span className={`${styles.chapterTab} micro`} aria-hidden="true" data-project-tab>
              <span className={styles.tabLabel} data-rise>
                <Roll from={pad(index)} to={pad(index + 1)} />
                <span>File / {project.id}</span>
              </span>
              <span className={styles.hairline} data-rule />
            </span>
          </div>

          <h3 id={`${project.id}-title`} className={`${styles.name} display`} data-project-name>
            {project.name}
          </h3>
          <div className={styles.summaryBlock} data-project-copy-block>
            <span className={styles.hairline} data-rule aria-hidden="true" />
            <p className={`${styles.summary} lead`} data-project-copy>
              {project.summary}
            </p>
          </div>

          {project.id !== 'comptoir' &&
            media.map((item, mediaIndex) => (
              <div
                className={styles.media}
                data-project-media
                data-project-slot={mediaIndex + 1}
                key={item.id}
              >
                {mediaIndex === 0 && project.id === 'yuna' ? (
                  <Plate
                    item={item}
                    locale={locale}
                    sizes={PROOF_SIZES}
                    bare
                    caption={evidence[0] && { key: evidence[0].value, label: evidence[0].label }}
                  >
                    {/* Le tampon et les repères de coupe restent : c'est le même tirage. */}
                    <span className={`${styles.handoffStamp} micro`} aria-hidden="true">Campaign / Yuna Bijoux</span>
                    <span className={styles.handoffCrop} aria-hidden="true" />
                  </Plate>
                ) : (
                  <Plate
                    item={item}
                    locale={locale}
                    sizes="(max-width: 1023px) 65vw, 32vw"
                    depth={mediaIndex === 0}
                    caption={
                      mediaIndex === 0 && evidence[0]
                        ? { key: evidence[0].value, label: evidence[0].label }
                        : undefined
                    }
                  />
                )}
              </div>
            ))}

          {project.id === 'comptoir' && (
            <div className={styles.comptoirMedia}>
              <div className={styles.comptoirPrints} data-comptoir-media>
                {media.map((item, mediaIndex) => (
                  <div className={styles.comptoirPrint} key={item.id}>
                    <Plate
                      item={item}
                      locale={locale}
                      sizes="(max-width: 1023px) 70vw, 22vw"
                      caption={
                        mediaIndex === 1 && evidence[1]
                          ? { key: evidence[1].value, label: evidence[1].label }
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={styles.band} data-project-band>
            <p className={styles.visualNote} data-project-note>{labels.visualNote}</p>
            <span className={styles.hairline} data-rule aria-hidden="true" />
            <ul className={`${styles.skills} micro`}>
              {project.skills.map((skill) => (
                <li key={skill}>{skill}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className={styles.dossier} data-project-dossier>
        <div className={styles.dossierHeading} data-case-heading>
          <span className={`${styles.caseTag} micro`} data-rise>
            <span>Case /</span>
            <Roll from={pad(index)} to={pad(index + 1)} />
          </span>
          <span className={`${styles.dossierName} display`} data-case-name>{project.name}</span>
        </div>

        <div className={styles.editorialDecision} data-case-decision>
          <h4 className="micro" data-rise>{labels.decision}</h4>
          <p data-case-decision-copy>{project.caseStudy.editorialDecision}</p>
        </div>

        <div className={styles.caseGrid} data-case-grid>
          <span className={styles.gridRule} data-rule="top" aria-hidden="true" />
          {caseRows.map(([label, copy], rowIndex) => (
            <article className={styles.caseRow} data-case-row key={label}>
              <span className={styles.rowRule} data-rule aria-hidden="true" />
              <span className={`${styles.caseNumber} micro`} data-rise>
                <span className={styles.swap}>
                  <span className={styles.swapStrip}>
                    <span>{pad(rowIndex + 1)}</span>
                    <span aria-hidden="true">{pad(rowIndex + 1)} / {pad(caseRows.length)}</span>
                  </span>
                </span>
              </span>
              <h4 className={`${styles.caseLabel} micro`} data-rise>{label}</h4>
              <p data-rise>{copy}</p>
            </article>
          ))}
          <span className={styles.gridRule} data-rule="bottom" aria-hidden="true" />
        </div>

        <div className={styles.proofRail} data-case-proofs>
          <span className={`${styles.proofLabel} micro`} data-rise="label">{labels.evidence}</span>
          {evidence.map((proof) => (
            <div className={styles.proof} data-case-proof key={`${proof.value}-${proof.label}`}>
              <strong>{proof.value}</strong>
              <span className="micro">{proof.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ActWork({ content, locale }: Props) {
  return (
    <div className={styles.act} aria-labelledby="work-title">
      <h2 id="work-title" className="visually-hidden">{content.work.heading}</h2>
      {content.work.projects.map((project, index) => (
        <ProjectSection
          project={project}
          locale={locale}
          labels={content.work.caseLabels}
          index={index}
          handoff={{ title: content.work.heading, sentence: content.strategy.sentence }}
          key={project.id}
        />
      ))}
      <WorkJourneyBridge content={content} locale={locale} />
    </div>
  );
}
