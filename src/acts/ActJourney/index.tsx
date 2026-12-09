'use client';

import { useRef } from 'react';

import type { Content } from '@/content';
import type { Locale } from '@/content/locales';
import { gsap, gsapReverting, ScrollTrigger, useGSAP } from '@/lib/gsap';
import { DUR, EASE, MQ, SCROLL, SCRUB, scrollLength } from '@/lib/motion';
import { ExpertiseOpeningFrame } from '@/acts/ActExpertise/ExpertiseOpeningFrame';
import expertiseStyles from '@/acts/ActExpertise/ActExpertise.module.css';

import { JourneyOpeningFrame } from './JourneyOpeningFrame';

import styles from './ActJourney.module.css';

interface Props {
  content: Content;
  locale: Locale;
}

export function ActJourney({ content, locale }: Props) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const rootEl = root.current;
      const stageEl = stage.current;
      const trackEl = track.current;
      if (!rootEl || !stageEl || !trackEl) return;
      const q = gsap.utils.selector(stageEl);

      const mm = gsap.matchMedia();
      mm.add(
        { isDesktop: MQ.desktop, isMobile: MQ.mobile, isReduced: MQ.reduced },
        (context) => {
          const { isDesktop, isReduced } = context.conditions as {
            isDesktop: boolean;
            isMobile: boolean;
            isReduced: boolean;
          };
          if (isReduced) return;

          // The Work bridge already renders this exact frame at its end.
          // Hide incoming section background until that sticky film ends.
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

          const entries = q<HTMLElement>('[data-journey-entry]');
          const chapters = q<HTMLButtonElement>('[data-journey-chapter]');
          const mobileNow = q<HTMLElement>('[data-journey-now]');
          const media = q<HTMLElement>('[data-journey-media]');
          const shifts = q<HTMLElement>('[data-journey-shift]');
          const progressBar = q<HTMLElement>('[data-journey-progress]')[0];
          const counter = q<HTMLElement>('[data-journey-counter]')[0];
          const handoff = q<HTMLElement>('[data-journey-handoff]')[0];
          if (!progressBar || !counter || !handoff || entries.length === 0) return;

          const last = entries.length - 1;
          // Part de la timeline qui appartient au rail ; le reste est le raccord.
          const RAIL = 0.82;
          const driver = { value: 0 };
          let activeIndex = -1;

          // Mesures mises en cache : aucune lecture de layout dans le scrub.
          let offsets: number[] = [];
          let railStart = 0;
          let railTravel = 1;
          let trackX = 0;
          const measure = () => {
            offsets = entries.map((entry) => entry.offsetLeft);
            railStart = offsets[0] ?? 0;
            railTravel = Math.max(1, (offsets[last] ?? 0) - railStart);
            trackX = window.innerWidth * 0.28;
          };

          const setActive = (nextActive: number) => {
            if (activeIndex === nextActive) return;
            activeIndex = nextActive;
            // Compteur à rouleau : un seul tween court, jamais de texte réécrit.
            gsap.to(counter, {
              yPercent: -(nextActive / entries.length) * 100,
              duration: DUR.editorial,
              ease: EASE.reveal,
              overwrite: true,
            });
            chapters.forEach((chapter, index) => {
              const on = index === nextActive;
              chapter.tabIndex = on ? 0 : -1;
              if (on) {
                chapter.dataset.active = 'true';
                chapter.setAttribute('aria-current', 'step');
              } else {
                delete chapter.dataset.active;
                chapter.removeAttribute('aria-current');
              }
            });
            mobileNow.forEach((node, index) => {
              if (index === nextActive) node.setAttribute('data-active', 'true');
              else node.removeAttribute('data-active');
            });
            entries.forEach((entry, index) => {
              if (index === nextActive) entry.dataset.active = 'true';
              else delete entry.dataset.active;
            });
          };

          // Écritures de scrub : jamais enregistrées dans le contexte. Un
          // `gsap.set` lancé depuis un onUpdate y serait conservé à chaque image
          // (mémoire qui croît à chaque passage), puis rejoué à l'envers au
          // changement de breakpoint. Le nettoyage ci-dessous remet tout à plat.
          const updateFocus = () => {
            if (gsapReverting()) return;
            context.ignore(paintFocus);
          };
          const paintFocus = () => {
            gsap.set(progressBar, { scaleY: driver.value });
            if (!isDesktop) {
              // Mobile : une page photographique par chapitre, balayée par un
              // clip-path. 40 % de lecture, 20 % de balayage, 40 % de lecture.
              const frame = driver.value * last;
              const nextActive = Math.min(last, Math.max(0, Math.round(frame)));
              gsap.set(trackEl, { x: 0, y: 0 });
              const outgoing = Math.floor(frame);
              const incoming = Math.min(last, outgoing + 1);
              const wipe = Math.max(0, Math.min(1, (frame - outgoing - 0.4) / 0.2));
              entries.forEach((entry, index) => {
                const isOutgoing = index === outgoing;
                const isIncoming = incoming !== outgoing && index === incoming;
                gsap.set(entry, {
                  x: 0,
                  yPercent: 0,
                  scale: 1,
                  autoAlpha: isOutgoing || isIncoming ? 1 : 0,
                  clipPath: isIncoming
                    ? `inset(0 ${((1 - wipe) * 100).toFixed(2)}% 0 0)`
                    : isOutgoing ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
                  pointerEvents: index === nextActive ? 'auto' : 'none',
                  zIndex: isIncoming ? 2 : isOutgoing ? 1 : 0,
                });
                // Les lettres se dissolvent avant le balayage : jamais deux mots
                // à moitié lisibles l'un sur l'autre.
                const inkAlpha = isOutgoing
                  ? Math.max(0, 1 - wipe / 0.2)
                  : isIncoming ? Math.max(0, (wipe - 0.8) / 0.2) : 0;
                gsap.set(entry.querySelectorAll<HTMLElement>('[data-journey-ink]'), { autoAlpha: inkAlpha });
                const mediaEl = media[index];
                if (mediaEl) gsap.set(mediaEl, { scale: 1, y: 0 });
              });
              setActive(nextActive);
              return;
            }

            if (offsets.length === 0) measure();
            const position = railStart + driver.value * railTravel;
            let nextActive = 0;
            let nearest = Infinity;
            offsets.forEach((offset, index) => {
              const distance = Math.abs(offset - position);
              if (distance < nearest) { nearest = distance; nextActive = index; }
            });
            gsap.set(trackEl, { x: trackX - position, y: 0 });

            entries.forEach((entry, index) => {
              const offset = offsets[index]!;
              const spacing = Math.max(1, offsets[index + 1] !== undefined
                ? offsets[index + 1]! - offset
                : offset - offsets[index - 1]!);
              const delta = (offset - position) / spacing;
              const focus = Math.max(0, 1 - Math.abs(delta));
              gsap.set(entry, {
                scale: 0.94 + focus * 0.06,
                autoAlpha: 0.8 + focus * 0.2,
                y: (1 - focus) * 12,
              });
              const mediaEl = media[index];
              if (mediaEl) gsap.set(mediaEl, { scale: 0.94 + focus * 0.06, y: (1 - focus) * 16 });
              // Parallaxe interne : la photo glisse dans son cadre.
              const shift = shifts[index];
              if (shift) gsap.set(shift, { xPercent: Math.max(-1, Math.min(1, delta)) * -5 });
            });
            setActive(nextActive);
          };

          gsap.set(progressBar, { scaleY: 0, transformOrigin: 'center top' });
          gsap.set(handoff, { autoAlpha: 1, clipPath: 'inset(0 100% 0 0)' });
          gsap.set(trackEl, { x: 0, y: 0 });
          measure();
          updateFocus();

          const tl = gsap.timeline({
            defaults: { ease: EASE.scrub },
            scrollTrigger: {
              trigger: rootEl,
              start: 'top top',
              end: () => scrollLength(SCROLL.journey, !isDesktop),
              pin: stageEl,
              scrub: SCRUB.rail,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              onRefresh: () => {
                measure();
                updateFocus();
              },
              onToggle: ({ isActive }) => {
                trackEl.style.willChange = isActive ? 'transform' : '';
              },
            },
          });

          tl
            .to(driver, { value: 1, duration: RAIL, onUpdate: updateFocus }, 0)
            .to(handoff, { clipPath: 'inset(0 0% 0 0)', duration: 1 - RAIL }, RAIL);

          // ── Navigation réelle : index, clavier, glisser ───────────────────
          const st = tl.scrollTrigger;
          const cleanups: Array<() => void> = [];
          if (isDesktop && st) {
            const chapterScroll = (index: number) =>
              st.start + (index / last) * RAIL * (st.end - st.start);
            const proxy = { y: 0 };
            let glide: gsap.core.Tween | null = null;
            const stopGlide = () => { glide?.kill(); glide = null; };
            const glideTo = (y: number, duration: number) => {
              stopGlide();
              proxy.y = window.scrollY;
              glide = gsap.to(proxy, {
                y,
                duration,
                ease: 'power3.inOut',
                overwrite: true,
                onUpdate: () => window.scrollTo(0, proxy.y),
              });
            };
            const goTo = (index: number) => {
              const target = chapterScroll(Math.max(0, Math.min(last, index)));
              const distance = Math.abs(target - window.scrollY) / window.innerHeight;
              glideTo(target, Math.min(1.6, 0.55 + distance * 0.35));
            };

            // Une saisie de l'utilisateur coupe toujours la glissade en cours.
            const interrupt = () => stopGlide();
            window.addEventListener('wheel', interrupt, { passive: true });
            window.addEventListener('touchstart', interrupt, { passive: true });
            cleanups.push(() => {
              window.removeEventListener('wheel', interrupt);
              window.removeEventListener('touchstart', interrupt);
              stopGlide();
            });

            chapters.forEach((chapter, index) => {
              const onClick = () => goTo(index);
              const onKey = (event: KeyboardEvent) => {
                let next = -1;
                if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = Math.min(last, index + 1);
                else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = Math.max(0, index - 1);
                else if (event.key === 'Home') next = 0;
                else if (event.key === 'End') next = last;
                if (next < 0) return;
                event.preventDefault();
                chapters[next]?.focus({ preventScroll: true });
                goTo(next);
              };
              chapter.addEventListener('click', onClick);
              chapter.addEventListener('keydown', onKey);
              cleanups.push(() => {
                chapter.removeEventListener('click', onClick);
                chapter.removeEventListener('keydown', onKey);
              });
            });

            // Glisser : la souris tire le rail, le scroll reste l'unique source.
            if (window.matchMedia('(pointer: fine)').matches) {
              const frames = Array.from(stageEl.querySelectorAll<HTMLElement>('[data-journey-media] [data-cursor]'));
              frames.forEach((frame) => frame.setAttribute('data-cursor', 'drag'));
              stageEl.setAttribute('data-cursor', 'drag');
              cleanups.push(() => {
                frames.forEach((frame) => frame.setAttribute('data-cursor', 'view'));
                stageEl.removeAttribute('data-cursor');
              });

              const THRESHOLD = 6;
              let pointerId = -1;
              let startX = 0;
              let startScroll = 0;
              let dragging = false;
              let moved = false;
              let lastX = 0;
              let lastT = 0;
              let velocity = 0; // px écran / ms
              const perPx = () => (RAIL * (st.end - st.start)) / railTravel;
              const lo = () => st.start;
              const hi = () => st.start + RAIL * (st.end - st.start);

              const onDown = (event: PointerEvent) => {
                if (event.pointerType === 'touch' || event.button !== 0) return;
                if ((event.target as Element).closest('[data-journey-guide]')) return;
                if (!st.isActive) return;
                stopGlide();
                pointerId = event.pointerId;
                startX = lastX = event.clientX;
                startScroll = window.scrollY;
                lastT = event.timeStamp;
                velocity = 0;
                dragging = false;
                moved = false;
              };
              const onMove = (event: PointerEvent) => {
                if (event.pointerId !== pointerId) return;
                const dx = event.clientX - startX;
                if (!dragging) {
                  if (Math.abs(dx) < THRESHOLD) return;
                  dragging = true;
                  moved = true;
                  stageEl.setPointerCapture(pointerId);
                  stageEl.dataset.journeyDragging = 'true';
                  window.getSelection()?.removeAllRanges();
                }
                const dt = Math.max(1, event.timeStamp - lastT);
                velocity = velocity * 0.6 + ((event.clientX - lastX) / dt) * 0.4;
                lastX = event.clientX;
                lastT = event.timeStamp;
                window.scrollTo(0, Math.max(lo(), Math.min(hi(), startScroll - dx * perPx())));
              };
              const onUp = (event: PointerEvent) => {
                if (event.pointerId !== pointerId) return;
                pointerId = -1;
                if (!dragging) return;
                dragging = false;
                delete stageEl.dataset.journeyDragging;
                if (stageEl.hasPointerCapture(event.pointerId)) stageEl.releasePointerCapture(event.pointerId);
                // Lancer puis aimanter sur le chapitre le plus proche.
                const thrown = window.scrollY - velocity * 220 * perPx();
                const ratio = Math.max(0, Math.min(1, (thrown - lo()) / (hi() - lo())));
                goTo(Math.round(ratio * last));
              };
              // Un glissé n'est jamais un clic (liens, images, boutons).
              const onClickCapture = (event: MouseEvent) => {
                if (!moved) return;
                moved = false;
                event.preventDefault();
                event.stopPropagation();
              };
              const onDragStart = (event: Event) => event.preventDefault();

              stageEl.addEventListener('pointerdown', onDown);
              stageEl.addEventListener('pointermove', onMove);
              stageEl.addEventListener('pointerup', onUp);
              stageEl.addEventListener('pointercancel', onUp);
              stageEl.addEventListener('click', onClickCapture, true);
              stageEl.addEventListener('dragstart', onDragStart);
              cleanups.push(() => {
                stageEl.removeEventListener('pointerdown', onDown);
                stageEl.removeEventListener('pointermove', onMove);
                stageEl.removeEventListener('pointerup', onUp);
                stageEl.removeEventListener('pointercancel', onUp);
                stageEl.removeEventListener('click', onClickCapture, true);
                stageEl.removeEventListener('dragstart', onDragStart);
                delete stageEl.dataset.journeyDragging;
              });
            }
          }

          return () => {
            cleanups.forEach((fn) => fn());
            trackEl.style.willChange = '';
            gsap.killTweensOf(counter);
            gsap.set(counter, { clearProps: 'transform' });
            // updateFocus écrit pendant le scrub, hors du contexte enregistré :
            // sans ce nettoyage, les volets du mobile (clip-path refermé, cartes
            // masquées) survivent au retour sur desktop et les cartes restent noires.
            gsap.set(entries, { clearProps: 'transform,opacity,visibility,clipPath,zIndex,pointerEvents' });
            gsap.set(q('[data-journey-ink]'), { clearProps: 'opacity,visibility' });
            gsap.set([...media, ...shifts, trackEl, progressBar], { clearProps: 'transform' });
            entries.forEach((entry, index) => {
              if (index === 0) entry.dataset.active = 'true';
              else delete entry.dataset.active;
            });
            chapters.forEach((chapter, index) => {
              chapter.tabIndex = index === 0 ? 0 : -1;
              if (index === 0) {
                chapter.dataset.active = 'true';
                chapter.setAttribute('aria-current', 'step');
              } else {
                delete chapter.dataset.active;
                chapter.removeAttribute('aria-current');
              }
            });
            mobileNow.forEach((node) => node.removeAttribute('data-active'));
          };
        },
      );
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className={`act surface-ink ${styles.act}`} aria-labelledby="journey-title">
      <div ref={stage} className={styles.stage}>
        <JourneyOpeningFrame content={content} locale={locale} trackRef={track} />
        <div className={[styles.handoff, 'surface-paper'].join(' ')} data-journey-handoff aria-hidden="true">
          {/* Same DOM and styling as the first image of Expertise.
              The next chapter is physically revealed, not presented on a separate card. */}
          <div className={expertiseStyles.sheet}>
            <ExpertiseOpeningFrame content={content} decorative />
          </div>
        </div>
      </div>
    </section>
  );
}
