'use client';

import { useEffect, useState } from 'react';
import type { LiveCam } from '@/cams/live';
import { describeSky, describeStatus, describeStream, localTime, sunStatus } from '@/cams/status';
import styles from './CamCaption.module.css';

const REFRESH = 30_000;

/**
 * A small card for the picked cam: where it is, what the sun is doing there, whether the stream
 * is up and how the sky looks. Keyed by cam, so picking another one starts it fresh.
 */
export function CamCaption({ cam, onClose }: { cam: LiveCam; onClose(): void }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), REFRESH);
    return () => window.clearInterval(timer);
  }, []);

  const status = describeStatus(sunStatus(now, cam.lat, cam.lon), now);
  const details = [
    describeStream(cam.status),
    localTime(now, cam.timezone),
    describeSky(cam.sky, now),
  ].filter(Boolean);
  return (
    <aside className={styles.caption} aria-live="polite" data-cam={cam.id} data-stream={cam.status}>
      <div className={styles.text}>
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
      <button className={styles.close} type="button" onClick={onClose} aria-label="Close">
        ×
      </button>
    </aside>
  );
}
