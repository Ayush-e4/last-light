'use client';

import { useEffect, useRef, useState } from 'react';
import { apiBase } from '@/cams/live';
import type { AudienceMessage } from './protocol';
import { AudienceSocket, audienceUrl } from './socket';

/**
 * How many people are watching, in all and per cam, live. Tells the room which cam this page
 * is on ([cam], or null). Disconnects while the page is hidden; null until the first count.
 */
export function useAudience(cam: string | null): AudienceMessage | null {
  const [counts, setCounts] = useState<AudienceMessage | null>(null);
  const socket = useRef<AudienceSocket | null>(null);
  const watching = useRef(cam);

  useEffect(() => {
    const base = apiBase(process.env.NEXT_PUBLIC_API_URL, window.location.hostname);
    if (!base || typeof WebSocket === 'undefined') return;
    const room = new AudienceSocket(audienceUrl(base), setCounts);
    room.watch(watching.current);
    socket.current = room;
    const sync = () => {
      if (document.visibilityState === 'visible') room.start();
      else room.stop();
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      room.stop();
      socket.current = null;
    };
  }, []);

  useEffect(() => {
    watching.current = cam;
    socket.current?.watch(cam);
  }, [cam]);

  return counts;
}
