'use client';

import { useState } from 'react';
import { CAMS } from '@/cams/catalog';
import { useFollow } from '@/cams/useFollow';
import { useLiveCams } from '@/cams/useLiveCams';
import { CamCaption } from './CamCaption';
import { Globe } from './Globe';

const NONE: ReadonlySet<number> = new Set();

/**
 * The globe and the sunset on it. By default it follows the sunset: the best cam in golden hour
 * now, then the next one west. Tapping a dot picks that cam instead; closing it, or tapping
 * empty globe, goes back to following.
 */
export function Experience() {
  const cams = useLiveCams();
  const following = useFollow(cams, NONE);
  const [chosen, setChosen] = useState(-1);

  const selected = chosen >= 0 ? chosen : following;
  // Live state is merged in catalogue order, so the globe's indexes (into CAMS, which never
  // changes and so never remounts it) point at the same cams.
  const cam = cams[selected];

  return (
    <>
      <Globe places={CAMS} selected={selected} focus={following} onSelect={setChosen} />
      {cam && (
        <CamCaption key={cam.id} cam={cam} following={chosen < 0} onClose={() => setChosen(-1)} />
      )}
    </>
  );
}
