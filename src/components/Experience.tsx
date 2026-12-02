'use client';

import { useCallback, useState } from 'react';
import { CAMS } from '@/cams/catalog';
import { CamCaption } from './CamCaption';
import { Globe } from './Globe';

/** The globe and whatever cam is picked on it. */
export function Experience() {
  const [selected, setSelected] = useState(-1);
  const onSelect = useCallback((index: number) => setSelected(index), []);
  const cam = CAMS[selected];

  return (
    <>
      <Globe places={CAMS} selected={selected} onSelect={onSelect} />
      {cam && <CamCaption key={cam.id} cam={cam} onClose={() => setSelected(-1)} />}
    </>
  );
}
