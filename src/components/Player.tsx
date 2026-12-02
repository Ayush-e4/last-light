'use client';

import { useEffect, useRef, useState } from 'react';
import { Crossfade, type CreatePlayer } from '@/player/crossfade';
import { loadYouTube, PLAYER_HOST } from '@/player/youtube';
import styles from './Player.module.css';

interface Props {
  /** The stream to play, or null for none. */
  video: string | null;
  /** [video] won't play: it errored, ended, or never started. */
  onDead(video: string): void;
}

type Status = 'idle' | 'loading' | 'playing' | 'failed';

/**
 * The live sunset itself: two YouTube players crossfading between cams. The player API loads
 * only once there's something to play, after the page is up. Streams start muted, as browsers
 * require for autoplay; one tap turns the sound on for every cam after.
 */
export function Player({ video, onDead }: Props) {
  const slots = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([null, null]);
  const crossfade = useRef<Crossfade | null>(null);
  const dead = useRef(onDead);
  const [shown, setShown] = useState(-1);
  const [status, setStatus] = useState<Status>('idle');
  const [muted, setMuted] = useState(true);
  const wanted = video !== null;

  useEffect(() => {
    dead.current = onDead;
  }, [onDead]);

  // Load the API and build the players the first time something is wanted.
  useEffect(() => {
    if (!wanted || crossfade.current) return;
    let cancelled = false;
    loadYouTube().then(
      (api) => {
        if (cancelled) return;
        const create: CreatePlayer = (slot, id, events) => {
          // The API replaces the element it's given; give it one React doesn't own.
          const host = slots.current[slot];
          const target = document.createElement('div');
          host?.replaceChildren(target);
          return new api.Player(target, {
            host: PLAYER_HOST,
            videoId: id,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: 1,
              mute: 1,
              controls: 0,
              disablekb: 1,
              playsinline: 1,
              rel: 0,
              iv_load_policy: 3,
            },
            events,
          });
        };
        crossfade.current = new Crossfade(create, {
          show: (slot) => {
            setShown(slot);
            setStatus('playing');
          },
          dead: (id) => dead.current(id),
        });
        setStatus('loading');
      },
      () => {
        if (!cancelled) setStatus('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [wanted]);

  useEffect(() => {
    if (video && status !== 'idle' && status !== 'failed') crossfade.current?.play(video);
  }, [video, status]);

  useEffect(() => () => crossfade.current?.destroy(), []);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    crossfade.current?.setMuted(next);
  };

  if (!wanted && status === 'idle') return null;
  return (
    <section className={styles.player} aria-label="Live sunset video" data-status={status}>
      {[0, 1].map((slot) => (
        <div
          key={slot}
          ref={(element) => {
            slots.current[slot] = element;
          }}
          className={styles.slot}
          data-shown={shown === slot}
        />
      ))}
      {status === 'loading' && <p className={styles.note}>Finding the sunset…</p>}
      {status === 'failed' && (
        <p className={styles.note}>Couldn’t load the YouTube player. Check your connection.</p>
      )}
      {status === 'playing' && (
        <button className={styles.sound} type="button" onClick={toggleSound}>
          {muted ? 'Sound on' : 'Sound off'}
        </button>
      )}
    </section>
  );
}
