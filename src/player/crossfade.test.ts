import { describe, expect, it } from 'vitest';
import { Crossfade, FADE_TIME, START_TIMEOUT, type CreatePlayer, type Timers } from './crossfade';
import { PlayerState, type PlayerEvents } from './youtube';

/** Timers that only move when told to. */
function manualTimers() {
  let now = 0;
  let next = 1;
  const pending = new Map<number, { at: number; callback: () => void }>();
  const timers: Timers = {
    setTimeout(callback, ms) {
      pending.set(next, { at: now + ms, callback });
      return next++;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, timer] of [...pending].sort((a, b) => a[1].at - b[1].at)) {
      if (timer.at > now) continue;
      pending.delete(id);
      timer.callback();
    }
  };
  return { timers, advance };
}

interface FakePlayer {
  slot: number;
  video: string;
  log: string[];
  events: Required<Pick<PlayerEvents, 'onStateChange' | 'onError'>>;
}

function setup() {
  const players: FakePlayer[] = [];
  const shown: number[] = [];
  const dead: string[] = [];
  const create: CreatePlayer = (slot, video, events) => {
    const fake: FakePlayer = { slot, video, log: [], events };
    players.push(fake);
    return {
      loadVideoById: (id) => {
        fake.video = id;
        fake.log.push(`load ${id}`);
      },
      stopVideo: () => fake.log.push('stop'),
      mute: () => fake.log.push('mute'),
      unMute: () => fake.log.push('unmute'),
      isMuted: () => true,
      destroy: () => fake.log.push('destroy'),
    };
  };
  const { timers, advance } = manualTimers();
  const crossfade = new Crossfade(
    create,
    { show: (slot) => shown.push(slot), dead: (video) => dead.push(video) },
    timers,
  );
  const playing = (player: FakePlayer | undefined) =>
    player?.events.onStateChange({ target: {} as never, data: PlayerState.Playing });
  return { crossfade, players, shown, dead, advance, playing };
}

describe('Crossfade', () => {
  it('shows a stream only once it is playing', () => {
    const { crossfade, players, shown, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    expect(shown).toEqual([]);
    expect(crossfade.playing).toBeNull();
    playing(players[0]);
    expect(shown).toEqual([0]);
    expect(crossfade.playing).toBe('aaaaaaaaaaa');
    expect(players[0]?.log).toContain('mute');
  });

  it('fades to the next stream in the other slot, then stops the old one', () => {
    const { crossfade, players, shown, advance, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    crossfade.play('bbbbbbbbbbb');
    expect(players[1]?.slot).toBe(1);
    expect(crossfade.playing).toBe('aaaaaaaaaaa');
    playing(players[1]);
    expect(shown).toEqual([0, 1]);
    expect(players[0]?.log).not.toContain('stop');
    advance(FADE_TIME);
    expect(players[0]?.log).toContain('stop');

    // The third reuses the first slot's player.
    crossfade.play('ccccccccccc');
    expect(players).toHaveLength(2);
    expect(players[0]?.log).toContain('load ccccccccccc');
  });

  it('ignores asking again for what is already playing or loading', () => {
    const { crossfade, players, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    crossfade.play('aaaaaaaaaaa');
    expect(players).toHaveLength(1);
    expect(players[0]?.log.filter((line) => line.startsWith('load'))).toEqual([]);
  });

  it('reports a stream that errors, and keeps showing the old one', () => {
    const { crossfade, players, dead, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    crossfade.play('bbbbbbbbbbb');
    players[1]?.events.onError({ target: {} as never, data: 150 });
    expect(dead).toEqual(['bbbbbbbbbbb']);
    expect(crossfade.playing).toBe('aaaaaaaaaaa');
  });

  it('gives up on a stream that never starts', () => {
    const { crossfade, dead, advance } = setup();
    crossfade.play('aaaaaaaaaaa');
    advance(START_TIMEOUT - 1);
    expect(dead).toEqual([]);
    advance(1);
    expect(dead).toEqual(['aaaaaaaaaaa']);
  });

  it('reports a live stream that ends', () => {
    const { crossfade, players, dead, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    players[0]?.events.onStateChange({ target: {} as never, data: PlayerState.Ended });
    expect(dead).toEqual(['aaaaaaaaaaa']);
  });

  it('applies sound on and off to every player, including the next one', () => {
    const { crossfade, players, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    crossfade.setMuted(false);
    expect(players[0]?.log.at(-1)).toBe('unmute');
    crossfade.play('bbbbbbbbbbb');
    playing(players[1]);
    expect(players[1]?.log.at(-1)).toBe('unmute');
  });

  it('does not stop a fading-out slot that is wanted again', () => {
    const { crossfade, players, advance, playing } = setup();
    crossfade.play('aaaaaaaaaaa');
    playing(players[0]);
    crossfade.play('bbbbbbbbbbb');
    playing(players[1]);
    crossfade.play('aaaaaaaaaaa');
    advance(FADE_TIME);
    expect(players[0]?.log).not.toContain('stop');
  });
});
