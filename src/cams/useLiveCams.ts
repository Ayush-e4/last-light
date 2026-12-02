'use client';

import { useEffect, useState } from 'react';
import { CAMS } from './catalog';
import { apiBase, fetchCamStates, mergeLive, type LiveCam } from './live';

/** The API caches the list for a minute; asking more often gets the same answer. */
const REFRESH = 60_000;

const FROM_CATALOGUE = mergeLive(CAMS, []);

/**
 * Every cam with its live state, in catalogue order. Starts from the catalogue so the first
 * paint never waits on the network, then fills in from the API and refreshes while the page is
 * visible. A failed fetch keeps whatever was known before.
 */
export function useLiveCams(): readonly LiveCam[] {
  const [cams, setCams] = useState<readonly LiveCam[]>(FROM_CATALOGUE);

  useEffect(() => {
    const base = apiBase(process.env.NEXT_PUBLIC_API_URL, window.location.hostname);
    if (!base) return;
    const controller = new AbortController();
    let timer = 0;

    const load = async () => {
      try {
        const states = await fetchCamStates(base, controller.signal);
        setCams(mergeLive(CAMS, states));
      } catch (error) {
        if (!controller.signal.aborted)
          console.warn('Last Light: live cam state unavailable.', error);
      }
    };
    const schedule = () => {
      window.clearInterval(timer);
      if (document.visibilityState === 'visible') timer = window.setInterval(load, REFRESH);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
      schedule();
    };

    void load();
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return cams;
}
