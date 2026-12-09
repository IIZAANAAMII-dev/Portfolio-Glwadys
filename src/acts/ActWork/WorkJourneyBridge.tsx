'use client';

import { useRef } from 'react';

import type { Content } from '@/content';
import type { Locale } from '@/content/locales';
import { comptoirMedia, mgcMedia, yunaMedia } from '@/content/media';
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap';
import { DUR, EASE, MQ, SCRUB, STAGGER } from '@/lib/motion';
import { Media } from '@/ui/Media';
import { JourneyOpeningFrame } from '@/acts/ActJourney/JourneyOpeningFrame';
import journeyStyles from '@/acts/ActJourney/ActJourney.module.css';

import styles from './WorkJourneyBridge.module.css';

interface Props {
  content: Content;
  locale: Locale;
}

const folioMedia = [yunaMedia[0]!, mgcMedia[0]!, comptoirMedia[0]!] as const;

type Span = readonly [start: number, end: number];

/**
 * Partition du pont, en fraction de sa course.
 * Bureau : les trois folios sont les premières images du rail du Parcours,
 * le rail avance et la carte 2021 vient se poser sur la tête de lecture.
 * Mobile : les folios se tournent comme les chapitres du Parcours.
 */
const DESKTOP = {
  thread: [0.02, 0.24] as Span,
  count: [0.08, 0.16] as Span,
  leave: 0.23,
  aperture: [0.26, 0.46] as Span,
  rail: [0.44, 0.95] as Span,
  retract: [0.93, 0.985] as Span,
};

const MOBILE = {
  thread: [0.02, 0.2] as Span,
  turns: [[0.1, 0.22], [0.32, 0.44]] as readonly Span[],
  leave: 0.5,
  aperture: [0.54, 0.72] as Span,
  handover: [0.76, 0.92] as Span,
  retract: [0.92, 0.985] as Span,
};

/** Part de la largeur d'écran parcourue par le rail entre les folios et la carte 2021. */
const RAIL_TRAVEL = 0.76;

const length = ([start, end]: Span) => end - start;
const pad = (value: number) => String(value).padStart(2, '0');

export function WorkJourneyBridge({ content, locale }: Props) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const projects = content.work.projects;

  useGSAP(
    () => {
      const rootEl = root.current;
      const stageEl = stage.current;
      if (!rootEl || !stageEl) return;

      const q = gsap.utils.selector(stageEl);
      const folioLayer = q<HTMLElement>('[data-bridge-folios]')[0];
      const folios = q<HTMLElement>('[data-bridge-folio]');
      const folioImages = q<HTMLElement>('[data-bridge-folio-image]');
      const folioMetas = q<HTMLElement>('[data-bridge-folio-meta]');
      const thread = q<HTMLElement>('[data-bridge-thread]')[0];
      const threadLine = q<HTMLElement>('[data-bridge-thread-line]')[0];
      const threadMark = q<HTMLElement>('[data-bridge-thread-mark]')[0];
      const chrome = q<HTMLElement>('[data-bridge-rise]');
      const nextFrame = q<HTMLElement>('[data-bridge-next-frame]')[0];
      const nextEntries = q<HTMLElement>('[data-bridge-next-frame] [data-journey-entry]');
      const first = nextEntries[0];
      const nextTrack = first?.parentElement;
      if (!folioLayer || folios.length === 0 || !thread || !threadLine || !threadMark) return;
      if (!nextFrame || !first || !nextTrack) return;

      const mm = gsap.matchMedia();
      mm.add(
        { isDesktop: MQ.desktop, isMobile: MQ.mobile, isReduced: MQ.reduced },
        (context) => {
          const { isDesktop, isReduced } = context.conditions as {
            isDesktop: boolean;
            isReduced: boolean;
          };
          /* Changer de requête rejoue tout ce contexte, et l'annulation des
             tweens superposés peut laisser un folio incliné ou décalé : on
             repart d'un style vierge (le rail et les pages tournées diffèrent). */
          context.ignore(() => {
            gsap.set([...folios, folioLayer, ...folioImages, ...folioMetas, nextTrack], {
              clearProps: 'transform,translate,rotate,scale,clipPath,opacity,visibility,marginLeft,marginTop',
            });
            gsap.set(stageEl, { clearProps: 'top' });
          });
          if (isReduced) return;

          /* ------------------------------------------------------------
             Double de la première image du Parcours. Mêmes valeurs que
             le directeur d'ActJourney à sa progression zéro.
             ------------------------------------------------------------ */
          const settleClone = () => {
            nextEntries.forEach((entry, index) => {
              const focus = index === 0 ? 1 : 0;
              gsap.set(entry, {
                scale: isDesktop ? 0.94 + focus * 0.06 : 1,
                autoAlpha: isDesktop ? 0.8 + focus * 0.2 : focus,
                y: isDesktop ? (1 - focus) * 12 : 0,
                clipPath: isDesktop || index === 0 ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
                zIndex: index === 0 ? 1 : 0,
              });
              const media = entry.querySelector<HTMLElement>('[data-journey-media]');
              if (media) gsap.set(media, { scale: 0.94 + focus * 0.06, y: (1 - focus) * 16 });
            });
            if (!isDesktop) gsap.set(nextTrack, { x: 0, y: -first.offsetTop });
          };

          // Position de repos de la piste : la première carte sur la tête de lecture.
          const restX = () => window.innerWidth * 0.28 - first.offsetLeft;
          const travel = () => window.innerWidth * RAIL_TRAVEL;

          /* Le vrai film décale parfois sa piste après ses propres mesures.
             On lit donc sa première image — mais seulement quand il est
             réellement posé dessus, sinon on recopierait un rail en marche. */
          let pendingRead = true;
          const readRealFrame = () => {
            // La scène réelle est le plus proche parent commun de sa première carte et de sa jauge.
            const scene = document.getElementById('act-journey-scene');
            const realFirst = scene?.querySelector<HTMLElement>('[data-journey-entry]');
            const realProgress = scene?.querySelector<HTMLElement>('[data-journey-progress]');
            let realStage = realFirst?.parentElement ?? null;
            while (realStage && realProgress && !realStage.contains(realProgress)) {
              realStage = realStage.parentElement;
            }
            if (!realStage || !realFirst || !realProgress) {
              pendingRead = false;
              return;
            }
            if (Number(gsap.getProperty(realProgress, 'scaleY')) !== 0) return;
            pendingRead = false;
            const actual = realFirst.getBoundingClientRect();
            const actualStage = realStage.getBoundingClientRect();
            // L'écart se corrige par une marge : aucune concurrence avec le tween de la piste.
            if (isDesktop) {
              gsap.set(nextTrack, {
                marginLeft: actual.left - actualStage.left - window.innerWidth * 0.28,
                marginTop: 0,
              });
            } else {
              const base = nextTrack.offsetTop - (parseFloat(getComputedStyle(nextTrack).marginTop) || 0);
              gsap.set(nextTrack, { marginLeft: 0, marginTop: actual.top - actualStage.top - base });
            }
          };

          /* ScrollTrigger arrondit au pixel le départ d'un épinglage : la vraie
             scène se fige décalée de la fraction de sa position dans la page, et
             un tiers de pixel suffit à faire sauter le texte d'une ligne au
             raccord. La scène du pont se fige au même décalage. Mesuré après
             chaque rafraîchissement complet, quand la mise en page est posée. */
          const alignStage = () => {
            const pinned = document.querySelector<HTMLElement>('#act-journey-scene .pin-spacer > *');
            let offset = 0;
            if (pinned && getComputedStyle(pinned).position === 'fixed') {
              offset = parseFloat(pinned.style.top) || 0;
            } else if (pinned) {
              const top = pinned.getBoundingClientRect().top + window.scrollY;
              offset = top - Math.round(top);
            }
            // Sans `autoRound`, GSAP arrondit les px et la fraction disparaît.
            gsap.set(stageEl, { top: offset, autoRound: false });
          };
          ScrollTrigger.addEventListener('refresh', alignStage);
          alignStage();

          /* ------------------------------------------------------------
             Chrome du pont : entre une fois quand la scène arrive, sort
             vite juste avant l'ouverture, ne reste jamais à demi visible.
             ------------------------------------------------------------ */
          const part = isDesktop ? DESKTOP : MOBILE;
          const counts: Span = isDesktop
            ? DESKTOP.count
            : [MOBILE.turns[0]![0] + 0.06, MOBILE.turns[1]![0] + 0.06];
          const chromeIn = gsap
            .timeline({ paused: true })
            .fromTo(
              chrome,
              { y: 12, autoAlpha: 0 },
              { y: 0, autoAlpha: 1, duration: DUR.editorial, ease: EASE.reveal, stagger: STAGGER.tight },
            );
          let entered = false;
          let left = false;
          let count = 0;
          const applyChrome = (immediate: boolean) => {
            const on = entered && !left;
            if (immediate) chromeIn.progress(on ? 1 : 0).pause();
            else if (on) chromeIn.timeScale(1).play();
            else chromeIn.timeScale(2.8).reverse();
          };
          const syncFilm = (progress: number, immediate: boolean) => {
            const nextCount = progress < counts[0] ? 1 : progress < counts[1] ? 2 : 3;
            if (nextCount !== count) {
              count = nextCount;
              stageEl.dataset.count = String(count);
            }
            // Hystérésis : on ne rejoue pas l'entrée pour un tremblement de scroll.
            const nextLeft = left ? progress > part.leave - 0.03 : progress >= part.leave;
            if (nextLeft !== left || immediate) {
              left = nextLeft;
              applyChrome(immediate);
            }
            if (pendingRead) readRealFrame();
          };

          ScrollTrigger.create({
            trigger: rootEl,
            start: 'top 58%',
            onEnter: () => {
              entered = true;
              applyChrome(false);
            },
            onRefresh: (self) => {
              entered = self.scroll() >= self.start;
              applyChrome(true);
            },
          });
          // Remise à zéro seulement quand la scène est entièrement sortie par le bas.
          ScrollTrigger.create({
            trigger: rootEl,
            start: 'top bottom',
            onLeaveBack: () => {
              entered = false;
              applyChrome(true);
            },
          });

          /* ------------------------------------------------------------
             Arrivée de la scène : les tirages montent un peu plus vite
             que la page et se posent quand elle s'épingle.
             ------------------------------------------------------------ */
          /* Le double de la première image n'a jamais son propre calque :
             promu, il n'est pas peint au même sous-pixel que la vraie scène et
             tout le cadre frémit au raccord (mesuré en 1440 × 900). Pendant la
             course du rail, GSAP le promeut seul (translate3d). */
          const moving = [...folios, folioLayer, threadLine, threadMark];
          const lifts = isDesktop ? [0.1, 0.17, 0.07] : [0.07, 0, 0];
          gsap
            .timeline({
              defaults: { ease: EASE.scrub },
              scrollTrigger: {
                trigger: rootEl,
                start: 'top bottom',
                end: 'top top',
                scrub: SCRUB.narrative,
                invalidateOnRefresh: true,
              },
            })
            .fromTo(
              isDesktop ? folios : [folioLayer],
              { y: (i: number) => window.innerHeight * (lifts[i] ?? 0) },
              { y: 0, duration: 1 },
              0,
            );

          /* ------------------------------------------------------------
             Le film du pont.
             ------------------------------------------------------------ */
          const hairline = () => thread.offsetLeft;
          const closed = () =>
            `inset(0px ${Math.max(0, stageEl.clientWidth - hairline())}px 0px ${hairline()}px)`;

          gsap.set(nextFrame, { autoAlpha: 1 });
          settleClone();

          const tl = gsap.timeline({
            defaults: { ease: EASE.scrub },
            onUpdate(this: gsap.core.Timeline) {
              syncFilm(this.progress(), false);
            },
            scrollTrigger: {
              trigger: rootEl,
              start: 'top top',
              end: 'bottom bottom',
              scrub: SCRUB.narrative,
              invalidateOnRefresh: true,
              onRefresh: (self) => {
                settleClone();
                pendingRead = true;
                readRealFrame();
                syncFilm(self.progress, true);
              },
              onToggle: ({ isActive }) => {
                gsap.set(moving, { willChange: isActive ? 'transform, clip-path' : 'auto' });
              },
            },
          });

          // Le fil se tire depuis son repère : c'est déjà la tête de lecture du Parcours.
          tl.fromTo(threadMark, { scale: 0 }, { scale: 1, duration: 0.04 }, 0.005)
            .fromTo(
              threadLine,
              { scaleY: 0 },
              { scaleY: 1, duration: length(part.thread) },
              part.thread[0],
            )
            // Le Parcours s'ouvre depuis ce filet, sous les folios.
            .fromTo(
              nextFrame,
              { clipPath: closed },
              { clipPath: 'inset(0px 0px 0px 0px)', duration: length(part.aperture) },
              part.aperture[0],
            );

          if (isDesktop) {
            const tilt = [-2.6, 1.5, 2.3];
            /* Un tween par folio : en `stagger`, les cibles suivantes perdent
               leur état de départ quand le scrub repasse avant leur début, et
               se redressent d'un coup. */
            folios.forEach((folio, i) => {
              tl.fromTo(folio, { rotation: tilt[i] ?? 0 }, { rotation: 0, duration: 0.18 }, 0.03 + i * 0.03);
            });
            tl
              // Le rail avance : les folios passent sous la colonne de lecture,
              // la carte 2021 arrive à la même vitesse et s'arrête sur le filet.
              .fromTo(
                folios,
                { x: 0 },
                { x: () => -travel(), duration: length(DESKTOP.rail) },
                DESKTOP.rail[0],
              )
              .fromTo(
                nextTrack,
                { x: () => restX() + travel() },
                { x: restX, duration: length(DESKTOP.rail) },
                DESKTOP.rail[0],
              );
          } else {
            /* Chaque folio recouvre le précédent de gauche à droite, comme un
               chapitre. Comme dans le Parcours, la légende sortante se dissout
               avant le tour de page et l'entrante n'arrive qu'après : jamais
               deux noms coupés l'un dans l'autre. */
            const ink = (span: Span) => length(span) * 0.24;
            MOBILE.turns.forEach((turn, index) => {
              const folio = folios[index + 1];
              const image = folioImages[index + 1];
              const outgoing = folioMetas[index];
              const incoming = folioMetas[index + 1];
              if (!folio) return;
              tl.fromTo(
                folio,
                { clipPath: 'inset(0% 100% 0% 0%)' },
                { clipPath: 'inset(0% 0% 0% 0%)', duration: length(turn) },
                turn[0],
              );
              if (image) tl.fromTo(image, { scale: 1.12 }, { scale: 1, duration: length(turn) }, turn[0]);
              if (outgoing) tl.to(outgoing, { autoAlpha: 0, duration: ink(turn) }, turn[0]);
              if (incoming) {
                tl.fromTo(incoming, { autoAlpha: 0 }, { autoAlpha: 1, duration: ink(turn) }, turn[1] - ink(turn));
              }
            });
            // Dernier tour de page : la carte 2021 était déjà dessous.
            const lastMeta = folioMetas[folioMetas.length - 1];
            if (lastMeta) {
              tl.to(lastMeta, { autoAlpha: 0, duration: ink(MOBILE.handover) }, MOBILE.handover[0]);
            }
            tl.fromTo(
              folioLayer,
              { clipPath: 'inset(0% 0% 0% 0%)' },
              { clipPath: 'inset(0% 0% 0% 100%)', duration: length(MOBILE.handover) },
              MOBILE.handover[0],
            );
          }

          // Le fil se rembobine dans son repère et laisse la tête de lecture du Parcours.
          tl.to(threadLine, { scaleY: 0, duration: length(part.retract) }, part.retract[0]).to(
            threadMark,
            { scale: 0, duration: 0.015 },
            0.985,
          );

          return () => ScrollTrigger.removeEventListener('refresh', alignStage);
        },
      );
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className={styles.bridge} data-work-journey-bridge aria-hidden="true">
      <span id="act-journey-handoff" className={styles.journeyMarker} />
      <div ref={stage} className={styles.stage} data-count="1">
        <span className={`${styles.chapter} micro`} data-bridge-rise>
          06 / Portfolio
        </span>
        <span className={`${styles.heading} title`} data-bridge-rise>
          {content.work.heading}
        </span>
        <span className={`${styles.range} micro`} data-bridge-rise>
          Folio 01 — {pad(projects.length)}
        </span>

        <div className={styles.guide}>
          <p className={styles.statement} data-bridge-rise>
            {content.strategy.sentence}
          </p>
          <ol className={styles.index}>
            {projects.map((project, index) => (
              <li className={styles.indexItem} data-bridge-rise key={project.id}>
                <span className={styles.indexNo}>{pad(index + 1)}</span>
                <strong className={styles.indexName}>{project.name}</strong>
              </li>
            ))}
          </ol>
          <div className={styles.current} data-bridge-rise>
            {projects.map((project, index) => (
              <span key={project.id}>
                {pad(index + 1)} / {pad(projects.length)} — {project.name}
              </span>
            ))}
          </div>
        </div>

        <div className={styles.nextFrame} data-bridge-next-frame>
          <div className={journeyStyles.stage}>
            <JourneyOpeningFrame content={content} locale={locale} preview />
          </div>
        </div>

        <div className={styles.folios} data-bridge-folios>
          {projects.map((project, index) => {
            const year = project.period.match(/20\d{2}/)?.[0] ?? content.journey.entries[index]?.year;
            return (
              <article className={styles.folio} data-bridge-folio key={project.id}>
                <div className={styles.folioWindow}>
                  <div className={styles.folioImage} data-bridge-folio-image>
                    <Media item={folioMedia[index]!} locale={locale} className="fill-frame" sizes="(max-width: 1023px) 92vw, 22vw" />
                  </div>
                </div>
                <footer className={styles.folioMeta} data-bridge-folio-meta>
                  <span className={`${styles.folioNo} micro`}>Folio {pad(index + 1)}</span>
                  <span className={styles.folioYear}>{year}</span>
                  <strong className={styles.folioName}>{project.name}</strong>
                </footer>
              </article>
            );
          })}
        </div>

        <span className={styles.thread} data-bridge-thread>
          <span className={styles.threadLine} data-bridge-thread-line />
          <span className={styles.threadMark} data-bridge-thread-mark />
        </span>
      </div>
    </section>
  );
}
