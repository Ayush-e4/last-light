'use client';

import { useEffect, useState } from 'react';
import { describeWatching } from '@/audience/protocol';
import type { LiveCam } from '@/cams/live';
import { describeSky, describeStatus, describeStream, localTime, sunStatus } from '@/cams/status';
import styles from './CamCaption.module.css';

const REFRESH = 30_000;

/**
 * A small card for the picked cam: where it is, what the sun is doing there, whether the stream
 * is up and how the sky looks. Keyed by cam, so picking another one starts it fresh.
 */
interface Props {
  cam: LiveCam;
  /** Whether this is the sunset being followed (rather than one picked by hand). */
  following: boolean;
  /** Its stream wouldn't play just now. */
  unplayable: boolean;
  /** People watching this cam now, including you; null until known. */
  watching: number | null;
  /** Lets go of a hand-picked cam and goes back to following the sunset. */
  onClose(): void;
}

export function CamCaption({ cam, following, unplayable, watching, onClose }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), REFRESH);
    return () => window.clearInterval(timer);
  }, []);

  const status = describeStatus(sunStatus(now, cam.lat, cam.lon), now);
  const details = [
    unplayable ? 'This stream won’t play right now' : describeStream(cam.status),
    localTime(now, cam.timezone),
    describeSky(cam.sky, now),
    watching !== null && !unplayable ? describeWatching(watching) : null,
  ].filter(Boolean);
  return (
    <aside className={styles.caption} aria-live="polite" data-cam={cam.id} data-stream={cam.status}>
      <div className={styles.text}>
        {following && <p className={styles.badge}>Following the sunset</p>}
        <h2 className={styles.name}>{cam.name}</h2>
        <p className={styles.place}>{cam.place}</p>
        <p className={styles.status}>{status}</p>
        {details.length > 0 && <p className={styles.details}>{details.join(' · ')}</p>}
      </div>
      <a
        className={styles.watch}
        href={`https://www.youtube.com/watch?v=${cam.video}`}
        target="_blank"
        rel="noreferrer"
      >
        Watch live
      </a>
      {!following && (
        <button
          className={styles.close}
          type="button"
          onClick={onClose}
          aria-label="Back to following the sunset"
        >
          ×
        </button>
      )}
    </aside>
  );
}
