import type { CSSProperties, RefObject } from 'react';

import type { Content } from '@/content';
import type { Locale } from '@/content/locales';
import { journeyMedia, ratioValue } from '@/content/media';
import { Media } from '@/ui/Media';

import styles from './ActJourney.module.css';

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * The actual Journey opening and its last Work-bridge frame use identical DOM
 * and CSS. This is a physical handoff across the pinned scroll boundary.
 *
 * Règle de ce fichier : l'état par défaut (JSX + CSS, sans JS) EST la première
 * image du film. Le pont de l'acte Work clone ce composant sans directeur :
 * tout ce qui dépendrait d'un script pour être juste sauterait au raccord.
 */
export function JourneyOpeningFrame({
  content, locale, trackRef, preview = false,
}: {
  content: Content;
  locale: Locale;
  trackRef?: RefObject<HTMLDivElement | null>;
  preview?: boolean;
}) {
  const all = content.journey.entries;
  const entries = preview ? all.slice(0, 2) : all;
  const total = pad(all.length);
  return (
    <>
      <span className={[styles.chapter, 'micro'].join(' ')}>
        07 / Timeline
      </span>
      <h2 id={preview ? undefined : 'journey-title'} className={[styles.heading, 'title'].join(' ')}>
        {content.journey.heading}
      </h2>
      <span className={[styles.range, 'micro'].join(' ')}>2021 — 2026</span>
      <span className={styles.playhead} aria-hidden="true">
        <span className={styles.progress} data-journey-progress />
      </span>
      {/* Compteur à rouleau : aucun texte n'est réécrit pendant le scroll. */}
      <span className={[styles.counter, 'micro'].join(' ')} aria-hidden="true">
        <span className={styles.counterWindow}>
          <span className={styles.counterStrip} data-journey-counter>
            {all.map((entry, index) => (
              <span key={entry.year}>{pad(index + 1)}</span>
            ))}
          </span>
        </span>
        <span>/ {total}</span>
      </span>
      <div className={styles.storyGuide} data-journey-guide data-cursor="default">
        <p className={styles.storyStatement}>{content.journey.statement}</p>
        <ol className={styles.chapterList} aria-label={content.journey.heading} aria-hidden={preview || undefined} data-journey-index>
          {all.map((entry, index) => (
            <li className={styles.chapterItem} key={entry.year}>
              <button
                type="button"
                className={styles.chapterButton}
                data-journey-chapter
                data-active={index === 0 ? 'true' : undefined}
                aria-current={index === 0 ? 'step' : undefined}
                tabIndex={!preview && index === 0 ? 0 : -1}
                data-cursor="link"
              >
                <span className={styles.chapterYear}>{entry.year}</span>
                <span className={styles.chapterName}>{entry.chapter}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className={styles.mobileCurrent} aria-hidden="true">
          {all.map((entry, index) => (
            <span
              data-journey-now
              data-active={index === 0 ? 'true' : undefined}
              key={entry.year}
            >
              {pad(index + 1)} / {total} — {entry.year} · {entry.chapter}
            </span>
          ))}
        </div>
        <span className={styles.storyHint}>{content.journey.scrollHint}</span>
      </div>
      <div ref={trackRef} className={styles.track}>
        {/* Règle de la table de montage : une année par image, douze mois entre deux. */}
        <div className={styles.ruler} aria-hidden="true">
          {all.map((entry) => (
            <span className={styles.rulerYear} key={entry.year}>
              <span className={styles.rulerLabel}>{entry.year}</span>
            </span>
          ))}
        </div>
        {entries.map((entry, index) => {
          const item = journeyMedia[index]!;
          return (
            <article
              className={styles.entry}
              data-journey-entry
              aria-hidden={preview || undefined}
              data-active={index === 0 ? 'true' : undefined}
              key={entry.year}
            >
              <span className={styles.entryChapter} data-journey-ink>
                <span>{pad(index + 1)} / {total}</span>
                <span>{entry.chapter}</span>
              </span>
              <span className={styles.year} data-journey-ink>{entry.year}</span>
              <div className={styles.entryCopy} data-journey-ink>
                <h3 className={[styles.entryLabel, 'title'].join(' ')} data-journey-title>{entry.label}</h3>
                <span className={[styles.place, 'micro'].join(' ')}><span>{entry.place}</span></span>
              </div>
              <div className={styles.media} data-journey-media>
                <div className={styles.mediaClip} style={{ aspectRatio: ratioValue[item.ratio] } as CSSProperties}>
                  <div className={styles.mediaShift} data-journey-shift>
                    <Media
                      item={item}
                      locale={locale}
                      compact
                      className={`fill-frame ${styles.print}`}
                      sizes="(max-width: 1023px) 65vw, 40vw"
                    />
                  </div>
                </div>
                <span className={styles.crop} aria-hidden="true" />
              </div>
            </article>
          );
        })}
      </div>
      <span className={[styles.caption, 'editorial-stamp'].join(' ')}>
        {content.contact.axis}
      </span>
    </>
  );
}
