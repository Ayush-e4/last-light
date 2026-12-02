'use client';

import { useEffect, useRef, useState } from 'react';
import { mountGlobe, type GlobeHandle, type GlobeState } from '@/globe/mount';
import styles from './Globe.module.css';

const NOTES: Partial<Record<GlobeState, string>> = {
  imageless: "Couldn't load the Earth's imagery, so the globe is plain for now.",
  unsupported: "This browser can't draw the globe (it needs WebGL2).",
};

interface Props {
  places: readonly { lat: number; lon: number }[];
  /** Index into [places] of the highlighted one, or -1. */
  selected: number;
  /** Index of a place to turn the globe to; the globe glides whenever it changes. */
  focus: number;
  onSelect(index: number): void;
}

/** The full-screen globe. Everything heavy happens in [mountGlobe], outside React. */
export function Globe({ places, selected, focus, onSelect }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const globe = useRef<GlobeHandle>(null);
  const select = useRef(onSelect);
  const [state, setState] = useState<GlobeState>('loading');

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!canvas.current) return;
    const handle = mountGlobe(canvas.current, {
      places,
      onState: setState,
      onSelect: (index) => select.current(index),
    });
    globe.current = handle;
    return () => {
      handle.destroy();
      globe.current = null;
    };
  }, [places]);

  useEffect(() => {
    globe.current?.select(selected);
  }, [selected]);

  useEffect(() => {
    if (focus >= 0) globe.current?.focus(focus);
  }, [focus]);

  const note = NOTES[state];
  return (
    <>
      <canvas
        ref={canvas}
        className={styles.canvas}
        data-state={state}
        tabIndex={0}
        role="img"
        aria-label="The Earth, with the band where the sun is setting right now and a dot for each live sunset cam. Drag or use the arrow keys to turn it; tap a dot to pick a cam."
      />
      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}
    </>
  );
}
