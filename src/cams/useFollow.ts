'use client';

import { useEffect, useState } from 'react';
import type { LiveCam } from './live';
import { chooseCam } from './pick';

/** How often to reconsider; golden hour moves about a degree of longitude in this time. */
const RECONSIDER = 30_000;

/**
 * The cam to follow the sunset with: the best one now, kept until its sunset ends or a clearly
 * better one starts, then the next one west. Re-chosen as the live state changes and every
 * [RECONSIDER] ms. [skip] lists cams whose streams wouldn't play.
 */
export function useFollow(cams: readonly LiveCam[], skip: ReadonlySet<number>): number {
  // Nothing until the page is in a browser: the server renders ahead of time, so any choice
  // it made would be for the wrong moment (and wouldn't match what the browser then picks).
  const [index, setIndex] = useState(-1);

  useEffect(() => {
    const reconsider = () => setIndex((current) => chooseCam(cams, Date.now(), current, skip));
    // Off the effect's own turn, so new live state or a skipped cam re-chooses straight away.
    const soon = window.setTimeout(reconsider, 0);
    const timer = window.setInterval(reconsider, RECONSIDER);
    return () => {
      window.clearTimeout(soon);
      window.clearInterval(timer);
    };
  }, [cams, skip]);

  return index;
}
