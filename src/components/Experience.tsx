'use client';

import { useCallback, useMemo, useState } from 'react';
import { useAudience } from '@/audience/useAudience';
import { CAMS } from '@/cams/catalog';
import { useFollow } from '@/cams/useFollow';
import { useLiveCams } from '@/cams/useLiveCams';
import { CamCaption } from './CamCaption';
import styles from './Experience.module.css';
import { Globe } from './Globe';
import { Player } from './Player';
import { YourSunset } from './YourSunset';

const NONE: ReadonlySet<string> = new Set();

/**
 * The globe and the sunset playing on it. By default it follows the sunset: the best cam in
 * golden hour now, then the next one west. Tapping a dot picks that cam instead; closing it, or
 * tapping empty globe, goes back to following. Streams that won't play are skipped.
 */
export function Experience() {
  const cams = useLiveCams();
  // By video id, so a cam the backend moves to a new stream gets another chance.
  const [deadVideos, setDeadVideos] = useState(NONE);
  const skip = useMemo(
    () => new Set(cams.flatMap((cam, index) => (deadVideos.has(cam.video) ? [index] : []))),
    [cams, deadVideos],
  );
  const following = useFollow(cams, skip);
  const [chosen, setChosen] = useState(-1);
  const onDead = useCallback(
    (video: string) => setDeadVideos((known) => new Set(known).add(video)),
    [],
  );

  const selected = chosen >= 0 ? chosen : following;
  // Live state is merged in catalogue order, so the globe's indexes (into CAMS, which never
  // changes and so never remounts it) point at the same cams.
  const cam = cams[selected];
  const playable = cam && !deadVideos.has(cam.video) ? cam.video : null;
  const audience = useAudience(playable && cam ? cam.id : null);

  return (
    <>
      <Globe places={CAMS} selected={selected} focus={following} onSelect={setChosen} />
      <YourSunset />
      {audience && audience.total > 0 && (
        <p className={styles.total} aria-live="polite">
          {audience.total.toLocaleString('en')} watching sunsets now
        </p>
      )}
      {cam && (
        <div className={styles.dock}>
          <Player video={playable} onDead={onDead} />
          <CamCaption
            key={cam.id}
            cam={cam}
            following={chosen < 0}
            unplayable={playable === null}
            watching={audience ? (audience.cams[cam.id] ?? 0) : null}
            onClose={() => setChosen(-1)}
          />
        </div>
      )}
    </>
  );
}
