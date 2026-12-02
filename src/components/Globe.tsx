'use client';

import { useEffect, useRef, useState } from 'react';
import { mountGlobe, type GlobeState } from '@/globe/mount';
import styles from './Globe.module.css';

const NOTES: Partial<Record<GlobeState, string>> = {
  imageless: "Couldn't load the Earth's imagery, so the globe is plain for now.",
  unsupported: "This browser can't draw the globe (it needs WebGL2).",
};

/** The full-screen globe. Everything heavy happens in [mountGlobe], outside React. */
export function Globe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<GlobeState>('loading');

  useEffect(() => {
    if (!canvas.current) return;
    return mountGlobe(canvas.current, setState);
  }, []);

  const note = NOTES[state];
  return (
    <>
      <canvas
        ref={canvas}
        className={styles.canvas}
        data-state={state}
        tabIndex={0}
        role="img"
        aria-label="The Earth, with the band where the sun is setting right now. Drag or use the arrow keys to turn it."
      />
      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}
    </>
  );
}
