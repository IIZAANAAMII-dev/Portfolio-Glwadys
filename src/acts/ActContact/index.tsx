'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';

import type { Content } from '@/content';
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap';
import { DUR, EASE, MQ, SCRUB, STAGGER } from '@/lib/motion';
import { emitContact } from '@/lib/scrollControl';
import { registerVisualFilm } from '@/lib/visualQa';

import styles from './ActContact.module.css';

interface Props {
  content: Content;
}

type Tone = 'ink' | 'wine';

interface Beat {
  name: string;
  el: HTMLElement;
  tl: gsap.core.Timeline;
  showAt: number;
  hideAt: number;
  shown: boolean;
}

/* Métriques de « DALLEAU » dans la fonte livrée, en em : largeur d'encre et
   approche gauche. Le CSS porte les mêmes valeurs ; elles ne sont réécrites
   que si la fonte réellement chargée s'en écarte (fonte de repli). */
const DALLEAU_INK = 4.5411;
const DALLEAU_LSB = 0.0189;
const PROBE_SIZE = 200;
const TILT_MAX = 5;
const COPIED_MS = 2200;

/** Chaque mot devient une cible d'opacité, sans toucher à la composition. */
function quietWords(text: string, tone: Tone, prefix: string) {
  return text
    .split(' ')
    .filter(Boolean)
    .map((word, index) => (
      <Fragment key={`${prefix}${index}`}>
        {index > 0 ? ' ' : null}
        <span data-manifesto-word={tone}>{word}</span>
      </Fragment>
    ));
}

/** Copie sans l'API Clipboard (contexte non sécurisé, navigateur ancien). */
function legacyCopy(text: string) {
  const active = document.activeElement as HTMLElement | null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.appendChild(field);
  field.select();
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    done = false;
  }
  field.remove();
  active?.focus();
  return done;
}

/** Heure de Paris et de Séoul, à la minute. Rien n'est rendu avant le montage. */
function useAxisClock() {
  const [clock, setClock] = useState<{ paris: string; seoul: string; reads: number } | null>(null);

  useEffect(() => {
    let timer = 0;
    let read: (() => { paris: string; seoul: string }) | null = null;
    let reads = 0;
    try {
      const make = (timeZone: string) =>
        new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
      const paris = make('Europe/Paris');
      const seoul = make('Asia/Seoul');
      read = () => {
        const now = new Date();
        return { paris: paris.format(now), seoul: seoul.format(now) };
      };
    } catch {
      // Fuseau inconnu du moteur : la ligne reste « Paris ↔ Seoul ».
      return undefined;
    }

    const tick = () => {
      if (!read) return;
      reads += 1;
      setClock({ ...read(), reads });
      // Recalé sur la minute pile : aucun travail entre deux changements.
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 40);
    };
    const onVisible = () => {
      if (document.hidden) return;
      window.clearTimeout(timer);
      tick();
    };

    timer = window.setTimeout(tick, 0);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return clock;
}

/** Le drapeau est lu au montage : un chiffre déjà posé ne rejoue jamais. */
function TickChar({ char, settled }: { char: string; settled: boolean }) {
  const [rise] = useState(settled);
  return (
    <span className={styles.tickChar} data-rise={rise ? 'true' : undefined}>
      {char}
    </span>
  );
}

/** Heure à la minute : seul le chiffre qui change monte dans son masque. */
function ClockTime({ value, settled }: { value: string; settled: boolean }) {
  return (
    <time dateTime={value}>
      <span className="visually-hidden">{value}</span>
      <span aria-hidden="true">
        {value.split('').map((char, index) => (
          <span key={`${index}`} className={styles.tick}>
            <TickChar key={char} char={char} settled={settled} />
          </span>
        ))}
      </span>
    </time>
  );
}

/**
 * ACTE 09 — Quatrième de couverture.
 *
 * La feuille du manifeste est celle qu'Expertise remet physiquement : au
 * raccord elle est déjà entière, puis le reste de la phrase s'efface pour ne
 * garder que ce que l'on retiendra. La couverture monte ensuite par-dessus.
 * La géométrie suit le scroll ; le texte, lui, se révèle une fois et se pose
 * (titre, filets, phrase, étiquette, colophon), dans l'ordre de lecture.
 */
export function ActContact({ content }: Props) {
  const root = useRef<HTMLElement>(null);
  const manifestoSection = useRef<HTMLElement>(null);
  const contactSection = useRef<HTMLElement>(null);
  const masthead = useRef<HTMLParagraphElement>(null);
  const copyTimer = useRef(0);
  const [copied, setCopied] = useState(false);
  const clock = useAxisClock();
  // La première lecture s'affiche posée ; seules les suivantes se jouent.
  const clockSettled = (clock?.reads ?? 0) > 1;
  const { contact, manifesto } = content;

  const keepAt = manifesto.keep ? manifesto.lineTwo.indexOf(manifesto.keep) : -1;
  const beforeKeep = keepAt >= 0 ? manifesto.lineTwo.slice(0, keepAt).trim() : manifesto.lineTwo;
  const afterKeep = keepAt >= 0 ? manifesto.lineTwo.slice(keepAt + manifesto.keep.length).trim() : '';
  const statementLines = contact.statement.split('\n');

  const copyEmail = useCallback(async () => {
    let done = false;
    try {
      await navigator.clipboard.writeText(contact.email);
      done = true;
    } catch {
      done = legacyCopy(contact.email);
    }
    if (!done) {
      // Presse-papiers refusé : l'adresse part tout de même vers la messagerie.
      window.location.href = `mailto:${contact.email}`;
      return;
    }
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }, [contact.email]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  /* Le corps de « DALLEAU » est résolu en CSS pur à partir des métriques de
     la fonte : aucune mesure de mise en page, aucun observateur. Ici, une
     seule lecture sur canvas une fois la fonte chargée, pour le cas où une
     fonte de repli aurait d'autres chasses. */
  useEffect(() => {
    const head = masthead.current;
    if (!head || !document.fonts) return undefined;
    let cancelled = false;
    const font = `400 ${PROBE_SIZE}px ${getComputedStyle(head).fontFamily}`;

    document.fonts
      .load(font, 'DALLEAU')
      .then(() => {
        if (cancelled) return;
        const pen = document.createElement('canvas').getContext('2d');
        if (!pen) return;
        pen.font = font;
        const box = pen.measureText('DALLEAU');
        const ink = (box.actualBoundingBoxRight + box.actualBoundingBoxLeft) / PROBE_SIZE;
        const lsb = -box.actualBoundingBoxLeft / PROBE_SIZE;
        if (!Number.isFinite(ink) || ink <= 0) return;
        if (Math.abs(ink - DALLEAU_INK) > 0.004) head.style.setProperty('--dalleau-ink', ink.toFixed(4));
        if (Math.abs(lsb - DALLEAU_LSB) > 0.004) head.style.setProperty('--dalleau-lsb', lsb.toFixed(4));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  useGSAP(
    (_context, contextSafe) => {
      const rootEl = root.current;
      const manifestoEl = manifestoSection.current;
      const contactEl = contactSection.current;
      if (!rootEl || !manifestoEl || !contactEl || !contextSafe) return;
      const q = gsap.utils.selector(rootEl);
      const one = (selector: string) => q<HTMLElement>(selector)[0];
      const manifestoPage = one('[data-manifesto-page]');
      const stageEl = one('[data-contact-stage]');
      const lastPage = one('[data-contact-page]');
      if (!manifestoPage || !stageEl || !lastPage) return;
      const mm = gsap.matchMedia();

      mm.add(
        { isDesktop: MQ.desktop, isMobile: MQ.mobile, isReduced: MQ.reduced, isFine: MQ.finePointer },
        (context) => {
          const { isReduced, isMobile, isFine } = context.conditions as {
            isReduced: boolean;
            isMobile: boolean;
            isFine: boolean;
          };
          const undo: Array<() => void> = [];

          ScrollTrigger.create({
            trigger: contactEl,
            start: 'top 52%',
            end: 'bottom 48%',
            onToggle: (self) => emitContact(self.isActive),
          });

          if (isReduced) return undefined;

          /* ---------- Raccord avec Expertise ----------
             Tant que son film tourne, Expertise reste devant : c'est sa copie
             de la feuille qui monte. Au pixel où son pin se termine, la vraie
             feuille passe devant, identique ; sa copie s'en va dessous. */
          const seat = (self: ScrollTrigger) => {
            rootEl.dataset.seated = String(self.scroll() > self.start);
          };
          ScrollTrigger.create({
            trigger: rootEl,
            start: 'top top',
            end: 'bottom top',
            onToggle: seat,
            onRefresh: seat,
          });
          undo.push(() => {
            delete rootEl.dataset.seated;
            delete rootEl.dataset.live;
          });

          /* ---------- Manifeste : le reste est du bruit ----------
             Opacité seule, liée au scroll : les mots se taisent dans l'ordre
             de lecture, la fin de la phrase garde toute son encre. */
          const quietTl = gsap.timeline({
            defaults: { ease: EASE.scrub },
            scrollTrigger: {
              trigger: manifestoEl,
              start: 'top -6%',
              end: 'top -48%',
              scrub: SCRUB.narrative,
            },
          });
          quietTl.to(q<HTMLElement>('[data-manifesto-word]'), {
            // Jamais sous 3:1 sur l'ivoire : le texte reste lisible, en retrait.
            opacity: (_index: number, word: HTMLElement) => (word.dataset.manifestoWord === 'wine' ? 0.7 : 0.5),
            duration: 0.4,
            stagger: 0.12,
          });

          /* ---------- La couverture monte, le manifeste s'enfonce ----------
             Géométrie liée au scroll. La feuille du dessous recule, s'assombrit
             puis disparaît avant que la couverture soit posée. */
          const coverTl = gsap.timeline({
            defaults: { ease: EASE.scrub },
            scrollTrigger: {
              trigger: contactEl,
              start: 'top bottom',
              end: 'top top',
              scrub: SCRUB.narrative,
            },
          });
          coverTl
            .to(manifestoPage, { scale: 0.94, rotation: -0.4, duration: 1 }, 0)
            .to(manifestoPage, { opacity: 0.5, duration: 0.75 }, 0)
            .to(manifestoPage, { autoAlpha: 0, duration: 0.2 }, 0.8)
            .fromTo(
              lastPage,
              { rotation: isMobile ? 0.6 : 0.9, transformOrigin: '0% 100%' },
              { rotation: 0, duration: 0.85 },
              0.15,
            );

          undo.push(
            registerVisualFilm('manifesto', quietTl, { seated: 0, quiet: quietTl.duration() }),
            registerVisualFilm('cover', coverTl, { rising: 0.5, seated: 1 }),
          );

          /* ---------- Révélations verrouillées ----------
             Chaque bloc joue une fois, à durée fixe, dès qu'il est assez monté
             dans l'écran ; il se réarme seulement une fois ressorti par le bas.
             Un saut direct à la fin déclenche tout, dans l'ordre de lecture. */
          const beat = (name: string, build: (tl: gsap.core.Timeline) => void): Beat | null => {
            const el = one(`[data-contact-beat="${name}"]`);
            if (!el) return null;
            const tl = gsap.timeline({ paused: true, defaults: { ease: EASE.reveal, duration: DUR.editorial } });
            build(tl);
            return { name, el, tl, showAt: 0, hideAt: 0, shown: false };
          };

          const beats = [
            beat('masthead', (tl) =>
              tl
                .fromTo(q('[data-contact-family]'), { yPercent: 104 }, { yPercent: 0, duration: DUR.cinematic }, 0)
                // Le prénom s'écrit de gauche à droite, comme une signature.
                .fromTo(
                  q('[data-contact-given]'),
                  { clipPath: 'inset(-25% 104% -45% -12%)' },
                  { clipPath: 'inset(-25% -14% -45% -12%)', duration: DUR.cinematic, ease: EASE.handoff },
                  0.2,
                ),
            ),
            beat('rules', (tl) =>
              tl.fromTo(q('[data-contact-rule]'), { scaleX: 0 }, { scaleX: 1, stagger: STAGGER.base }, 0),
            ),
            beat('statement', (tl) =>
              tl
                .fromTo(q('[data-contact-bar]'), { scaleX: 0 }, { scaleX: 1, duration: DUR.base }, 0)
                .fromTo(q('[data-contact-line]'), { yPercent: 112 }, { yPercent: 0, stagger: STAGGER.base }, 0.06),
            ),
            // L'étiquette est tenue au-dessus de la page, puis posée à plat.
            // Opacité seule (jamais visibility) : le lien reste atteignable au clavier.
            beat('label', (tl) =>
              tl
                .fromTo(
                  q('[data-contact-label]'),
                  { opacity: 0, scale: 1.07, rotation: -4.5, yPercent: -12 },
                  { opacity: 1, scale: 1, rotation: 0, yPercent: 0 },
                  0,
                )
                .fromTo(
                  q('[data-contact-label-shadow]'),
                  { opacity: 0, scale: 1.14, yPercent: 12 },
                  { opacity: 1, scale: 1, yPercent: 0 },
                  0,
                ),
            ),
            beat('colophon', (tl) =>
              tl
                .fromTo(q('[data-contact-colophon]'), { opacity: 0, y: 16 }, { opacity: 1, y: 0 }, 0)
                .call(() => {
                  rootEl.dataset.live = 'true';
                }, undefined, 0.3),
            ),
            beat('foot', (tl) =>
              tl
                .fromTo(q('[data-contact-foot]'), { opacity: 0 }, { opacity: 1, duration: DUR.base, ease: EASE.move }, 0)
                .fromTo(
                  q('[data-contact-mark]'),
                  { opacity: 0 },
                  { opacity: 1, duration: DUR.base, ease: EASE.move, stagger: STAGGER.tight },
                  0.15,
                ),
            ),
          ].filter((entry): entry is Beat => entry !== null);

          // Lu au refresh seulement : position de chaque bloc dans la page.
          const measure = () => {
            const viewport = window.innerHeight;
            const origin = stageEl.getBoundingClientRect().top;
            beats.forEach((entry) => {
              const lift = entry.el.getBoundingClientRect().top - origin + viewport * 0.14;
              // Bureau : la page est fixe une fois posée, tout doit être parti avant.
              entry.showAt = isMobile ? lift : Math.min(lift, viewport * 0.985);
              entry.hideAt = entry.showAt - viewport * 0.16;
            });
          };
          const sync = (self: ScrollTrigger) => {
            const travelled = self.scroll() - self.start;
            let wave = 0;
            beats.forEach((entry) => {
              if (!entry.shown && travelled >= entry.showAt) {
                entry.shown = true;
                entry.tl.delay(wave * STAGGER.base * 1.6).restart(true);
                wave += 1;
              } else if (entry.shown && travelled < entry.hideAt) {
                entry.shown = false;
                entry.tl.pause(0);
                if (entry.name === 'colophon') delete rootEl.dataset.live;
              }
            });
          };
          ScrollTrigger.create({
            trigger: contactEl,
            start: 'top bottom',
            end: 'bottom bottom',
            onUpdate: sync,
            onRefresh: (self) => {
              measure();
              sync(self);
            },
          });

          /* ---------- L'étiquette comme objet ----------
             Inclinaison et reflet suivent le pointeur par quickTo : une seule
             lecture de rectangle par quart de seconde, jamais par image. */
          const magnet = one('[data-contact-magnet]');
          const tilt = one('[data-contact-tilt]');
          const sheen = one('[data-contact-sheen]');
          if (isFine && magnet && tilt && sheen) {
            gsap.set(tilt, { transformPerspective: 900 });
            const turnX = gsap.quickTo(tilt, 'rotationX', { duration: DUR.base, ease: EASE.move });
            const turnY = gsap.quickTo(tilt, 'rotationY', { duration: DUR.base, ease: EASE.move });
            const sheenX = gsap.quickTo(sheen, 'x', { duration: DUR.base, ease: EASE.move });
            const sheenY = gsap.quickTo(sheen, 'y', { duration: DUR.base, ease: EASE.move });
            let rect: DOMRect | null = null;
            let stamp = 0;

            const onMove = contextSafe((event: PointerEvent) => {
              if (event.pointerType === 'touch') return;
              if (!rect || event.timeStamp - stamp > 250) {
                rect = magnet.getBoundingClientRect();
                stamp = event.timeStamp;
              }
              const px = gsap.utils.clamp(-0.5, 0.5, (event.clientX - rect.left) / rect.width - 0.5);
              const py = gsap.utils.clamp(-0.5, 0.5, (event.clientY - rect.top) / rect.height - 0.5);
              turnY(px * 2 * TILT_MAX);
              turnX(-py * 2 * TILT_MAX);
              sheenX(px * rect.width);
              sheenY(py * rect.height);
            });
            const onLeave = contextSafe(() => {
              rect = null;
              turnX(0);
              turnY(0);
            });

            magnet.addEventListener('pointermove', onMove);
            magnet.addEventListener('pointerleave', onLeave);
            undo.push(() => {
              magnet.removeEventListener('pointermove', onMove);
              magnet.removeEventListener('pointerleave', onLeave);
            });
          }

          return () => undo.forEach((revert) => revert());
        },
      );

      return () => {
        mm.revert();
        emitContact(false);
      };
    },
    { scope: root },
  );

  return (
    <footer ref={root} className={`act surface-wood ${styles.act}`}>
      <section ref={manifestoSection} className={styles.manifestoSection} aria-labelledby="manifesto-title">
        <div className={styles.manifestoStage}>
          <div className={`${styles.manifestoPage} paper-card`} data-manifesto-page>
            <span className={styles.manifestoFold} aria-hidden="true" />
            <div className={styles.manifestoMeta}>
              <span className="micro">{manifesto.eyebrow}</span>
              <span className="micro">Glwadys Dalleau / 2026</span>
            </div>

            <h2 id="manifesto-title" className={styles.manifestoTitle}>
              <span className={styles.manifestoLine}>{quietWords(manifesto.lineOne, 'ink', 'a')}</span>{' '}
              <span className={styles.manifestoLine}>
                {quietWords(beforeKeep, 'wine', 'b')}
                {keepAt >= 0 ? (
                  <>
                    {beforeKeep ? ' ' : null}
                    <span>{manifesto.keep}</span>
                    {afterKeep ? ' ' : null}
                    {quietWords(afterKeep, 'wine', 'c')}
                  </>
                ) : null}
              </span>
            </h2>

            <span className={styles.manifestoRule} aria-hidden="true" />
            <p className={`${styles.manifestoNote} hand-note`}>{manifesto.note}</p>
            <span className={`${styles.manifestoAxis} micro`}>{contact.axis}</span>
          </div>
        </div>
      </section>

      <section id="act-contact" ref={contactSection} className={styles.contactSection} aria-labelledby="contact-title">
        <div className={styles.stage} data-contact-stage>
          <div className={`${styles.lastPage} paper-card`} data-contact-page>
            {/* Traits de coupe d'imprimeur : la page est un objet. Le
                quatrième angle est le coin replié. */}
            <span className={`${styles.mark} ${styles.markTl}`} data-contact-mark aria-hidden="true" />
            <span className={`${styles.mark} ${styles.markBl}`} data-contact-mark aria-hidden="true" />
            <span className={`${styles.mark} ${styles.markBr}`} data-contact-mark aria-hidden="true" />

            <header className={`${styles.runningHead} micro`}>
              <h2 id="contact-title" className={styles.runningTitle}>
                <span aria-hidden="true">09 / </span>
                {contact.heading}
              </h2>
              <span className={styles.runningEdition}>Portfolio 2026</span>
            </header>

            <div className={styles.mastheadSlot}>
              <p ref={masthead} className={styles.masthead} data-contact-beat="masthead">
                <span className={styles.given}>
                  <span data-contact-given>Glwadys</span>
                </span>{' '}
                <span className={styles.family}>
                  <span data-contact-family>Dalleau</span>
                </span>
              </p>
            </div>

            <div className={styles.rules} data-contact-beat="rules" aria-hidden="true">
              <span className={styles.ruleThick} data-contact-rule />
              <span className={styles.ruleThin} data-contact-rule />
            </div>

            <div className={styles.body}>
              <div className={styles.statementCell} data-contact-beat="statement">
                <span className={styles.statementBar} data-contact-bar aria-hidden="true" />
                <p className={styles.statement}>
                  {statementLines.map((line, index) => (
                    <Fragment key={line}>
                      {index > 0 ? ' ' : null}
                      <span className={styles.statementLine}>
                        <span data-contact-line>{line}</span>
                      </span>
                    </Fragment>
                  ))}
                </p>
              </div>

              <div className={styles.labelSlot} data-contact-beat="label">
                <span className={styles.labelShadow} data-contact-label-shadow aria-hidden="true" />
                <div className={styles.labelLay} data-contact-label>
                  <div
                    className={styles.labelMagnet}
                    data-contact-magnet
                    data-magnetic
                    data-magnetic-strength="0.14"
                  >
                    <div className={styles.labelTilt} data-contact-tilt>
                      <div className={styles.label} data-copied={copied ? 'true' : undefined}>
                        <span className={styles.labelGloss} aria-hidden="true">
                          <span className={styles.labelSheen} data-contact-sheen />
                        </span>
                        <a
                          className={styles.labelLink}
                          href={`mailto:${contact.email}`}
                          aria-label={`${contact.cta}, ${contact.email}`}
                          data-cursor="open"
                        >
                          <span className={`${styles.labelTop} micro`} aria-hidden="true">
                            <span className={styles.labelNumber}>N° 09</span>
                            <span className={styles.labelCta}>
                              <span className={styles.roll} data-text={contact.cta}>
                                {contact.cta}
                              </span>
                            </span>
                            <span className={styles.labelArrow}>
                              <span data-text="↗">↗</span>
                            </span>
                          </span>
                          <span className={styles.labelEmail}>{contact.email}</span>
                        </a>
                        <span className={`${styles.labelFoot} micro`}>
                          <span aria-hidden="true">Glwadys Dalleau</span>
                          <button
                            type="button"
                            className={styles.copy}
                            onClick={copyEmail}
                            aria-label={contact.copyLabel}
                            data-state={copied ? 'done' : 'idle'}
                          >
                            <span className={styles.copyRoll} aria-hidden="true">
                              <span>{contact.copy}</span>
                              <span>{contact.copied}</span>
                            </span>
                          </button>
                        </span>
                        <span className="visually-hidden" role="status" aria-live="polite">
                          {copied ? contact.copyStatus : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.colophon} data-contact-beat="colophon" data-contact-colophon>
                <p className={styles.availability}>
                  <span className={styles.dot} aria-hidden="true" />
                  {contact.availability}
                </p>
                <p className={styles.services}>{contact.services}</p>
                <p className={`${styles.clock} micro`}>
                  {clock ? <span className="visually-hidden">{contact.timeLabel}. </span> : null}
                  <span className={styles.clockCity}>
                    {contact.cities.paris}
                    {clock ? <ClockTime value={clock.paris} settled={clockSettled} /> : null}
                  </span>
                  <span className={styles.arrow} aria-hidden="true">
                    ↔
                  </span>
                  <span className={styles.clockCity}>
                    {contact.cities.seoul}
                    {clock ? <ClockTime value={clock.seoul} settled={clockSettled} /> : null}
                  </span>
                </p>
                <div className={styles.colophonLinks}>
                  <span className={`${styles.languages} micro`}>{contact.languages}</span>
                  <a
                    className={`${styles.link} micro`}
                    href={contact.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    data-cursor="link"
                  >
                    <span className={styles.linkText}>{contact.linkedinLabel}</span>
                    <span className={styles.linkArrow} aria-hidden="true">
                      <span>↗</span>
                    </span>
                  </a>
                </div>
              </div>
            </div>

            <div className={`${styles.foot} micro`} data-contact-beat="foot" data-contact-foot>
              <span className={styles.copyright}>{contact.copyright}</span>
              <a className={`${styles.link} ${styles.backTop}`} href="#act-opening" data-cursor="link">
                <span className={styles.linkText}>{contact.backToTop}</span>
                <span className={`${styles.linkArrow} ${styles.linkArrowUp}`} aria-hidden="true">
                  <span>↑</span>
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </footer>
  );
}
