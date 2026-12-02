/**
 * Two YouTube players taking turns, so changing cams is a crossfade rather than a cut: the next
 * stream loads, muted and hidden, in the idle slot, and only once it's actually playing does it
 * fade in over the old one, which then stops. A stream that errors, ends, or won't start in
 * time is reported dead so another cam can be chosen.
 */
import { PlayerState, type PlayerEvents, type YouTubePlayer } from './youtube';

/** How long a stream gets to start playing before it's given up on. */
export const START_TIMEOUT = 20_000;
/** How long the fade takes; the old stream stops once it's done. */
export const FADE_TIME = 1200;

export type CreatePlayer = (
  slot: number,
  video: string,
  events: Required<Pick<PlayerEvents, 'onStateChange' | 'onError'>>,
) => YouTubePlayer;

export interface Timers {
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

const browserTimers: Timers = {
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

export interface CrossfadeHooks {
  /** Slot [slot] should now be the visible one. */
  show(slot: number): void;
  /** [video] won't play; pick something else. */
  dead(video: string): void;
}

interface Slot {
  player: YouTubePlayer | null;
  video: string | null;
}

export class Crossfade {
  private readonly slots: [Slot, Slot] = [
    { player: null, video: null },
    { player: null, video: null },
  ];
  /** The slot on screen, or -1 before anything has played. */
  private active = -1;
  private startTimer = 0;
  private stopTimer = 0;
  private muted = true;

  constructor(
    private readonly create: CreatePlayer,
    private readonly hooks: CrossfadeHooks,
    private readonly timers: Timers = browserTimers,
  ) {}

  /** The video showing (or fading in), if any. */
  get playing(): string | null {
    return this.active >= 0 ? (this.slots[this.active]?.video ?? null) : null;
  }

  /** Starts [video] in the idle slot; it fades in once it's playing. */
  play(video: string): void {
    if (this.playing === video || this.pendingSlot()?.video === video) return;
    const index = this.active === 0 ? 1 : 0;
    const slot = this.slots[index];
    if (!slot) return;
    slot.video = video;
    // This may be the slot that's fading out; it's wanted again, so don't stop it.
    this.timers.clearTimeout(this.stopTimer);
    if (slot.player) slot.player.loadVideoById(video);
    else slot.player = this.create(index, video, this.eventsFor(index));
    this.timers.clearTimeout(this.startTimer);
    this.startTimer = this.timers.setTimeout(() => this.fail(index), START_TIMEOUT);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    for (const { player } of this.slots) {
      if (!player) continue;
      if (muted) player.mute();
      else player.unMute();
    }
  }

  destroy(): void {
    this.timers.clearTimeout(this.startTimer);
    this.timers.clearTimeout(this.stopTimer);
    for (const slot of this.slots) {
      slot.player?.destroy();
      slot.player = null;
      slot.video = null;
    }
  }

  private pendingSlot(): Slot | null {
    const index = this.active === 0 ? 1 : 0;
    const slot = this.slots[index];
    return slot?.video ? slot : null;
  }

  private eventsFor(index: number) {
    return {
      onStateChange: ({ data }: { data: number }) => {
        if (data === PlayerState.Playing) this.started(index);
        else if (data === PlayerState.Ended) this.fail(index);
      },
      onError: () => this.fail(index),
    };
  }

  private started(index: number): void {
    const slot = this.slots[index];
    if (!slot?.player || index === this.active) return;
    this.timers.clearTimeout(this.startTimer);
    if (this.muted) slot.player.mute();
    else slot.player.unMute();
    const previous = this.slots[this.active];
    this.active = index;
    this.hooks.show(index);
    this.timers.clearTimeout(this.stopTimer);
    if (previous?.player) {
      // It's on its way out: free the slot now, stop the stream once it has faded.
      const { player } = previous;
      previous.video = null;
      this.stopTimer = this.timers.setTimeout(() => player.stopVideo(), FADE_TIME);
    }
  }

  private fail(index: number): void {
    const slot = this.slots[index];
    const video = slot?.video;
    if (!slot || !video) return;
    if (index !== this.active) {
      this.timers.clearTimeout(this.startTimer);
      slot.player?.stopVideo();
      slot.video = null;
    }
    this.hooks.dead(video);
  }
}
