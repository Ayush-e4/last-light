'use client';

import { useCallback, useState } from 'react';
import { CAMS } from '@/cams/catalog';
import { useLiveCams } from '@/cams/useLiveCams';
import { CamCaption } from './CamCaption';
import { Globe } from './Globe';

/** The globe and whatever cam is picked on it. */
export function Experience() {
  const cams = useLiveCams();
  const [selected, setSelected] = useState(-1);
  const onSelect = useCallback((index: number) => setSelected(index), []);
  // Live state is merged in catalogue order, so the globe's indexes (into CAMS, which never
  // changes and so never remounts it) point at the same cams.
  const cam = cams[selected];

  return (
    <>
      <Globe places={CAMS} selected={selected} onSelect={onSelect} />
      {cam && <CamCaption key={cam.id} cam={cam} onClose={() => setSelected(-1)} />}
    </>
  );
}
