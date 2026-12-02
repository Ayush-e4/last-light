/**
 * Which sunset to play. Among the cams whose sun is setting through golden hour right now, the
 * best is the one with the most promising sky and the sun nearest the horizon; when none is,
 * it's the next one to start. The current cam is kept unless it's finished or clearly beaten,
 * so playback doesn't hop between two similar sunsets.
 */
import { GOLDEN_HIGH, GOLDEN_LOW, nextGoldenHour, solarElevation } from '@/sun';
import type { LiveCam } from './live';

const MINUTE = 60_000;
/** A forecast for a sunset further away than this says nothing about the one playing now. */
const SKY_RELEVANT = 3 * 60 * MINUTE;
/** What an unknown sky is worth: a clear sky's score. */
const NEUTRAL_SKY = 0.45;
/** How much better another sunset must rank before we leave the current one for it. */
export const SWITCH_MARGIN = 0.2;
/** Golden hours further off than this aren't worth queueing. */
const LOOKAHEAD = 24 * 60 * MINUTE;

export interface Candidate {
  index: number;
  /** In golden hour now, or the next to start (with its start time). */
  kind: 'now' | 'next';
  /** Higher is better among 'now'; for 'next', the earlier start comes first. */
  rank: number;
  starts: number;
}

/** Whether the stream is worth trying: live, or not yet checked. */
function playable(cam: LiveCam): boolean {
  return cam.status === 'live' || cam.status === 'unknown';
}

/** The same curve the globe's golden band is drawn with: 1 just as the sun touches the horizon. */
function nearHorizon(elevation: number): number {
  const x = (elevation - 0.5) / 5.5;
  return Math.exp(-x * x);
}

function skyFor(cam: LiveCam, now: number): number {
  const sky = cam.sky;
  return sky && Math.abs(sky.at - now) < SKY_RELEVANT ? sky.score : NEUTRAL_SKY;
}

/** How good [cam]'s sunset is at [now], or null if its sun isn't setting through golden hour. */
export function sunsetRank(cam: LiveCam, now: number): number | null {
  const elevation = solarElevation(now, cam.lat, cam.lon);
  if (elevation > GOLDEN_HIGH || elevation < GOLDEN_LOW) return null;
  // Sunrise passes through the same band; only an evening counts.
  if (solarElevation(now + MINUTE, cam.lat, cam.lon) >= elevation) return null;
  const verified = cam.status === 'live' ? 0.05 : 0;
  return 0.6 * skyFor(cam, now) + 0.4 * nearHorizon(elevation) + verified;
}

/**
 * Every playable cam not in [skip], best first: those in golden hour by rank, then those whose
 * golden hour comes soonest.
 */
export function rankCams(
  cams: readonly LiveCam[],
  now: number,
  skip: ReadonlySet<number> = new Set(),
): Candidate[] {
  const current: Candidate[] = [];
  const upcoming: Candidate[] = [];
  cams.forEach((cam, index) => {
    if (skip.has(index) || !playable(cam)) return;
    const rank = sunsetRank(cam, now);
    if (rank !== null) {
      current.push({ index, kind: 'now', rank, starts: now });
      return;
    }
    const window = nextGoldenHour(now, cam.lat, cam.lon);
    if (window && window.start > now && window.start - now < LOOKAHEAD) {
      upcoming.push({ index, kind: 'next', rank: 0, starts: window.start });
    }
  });
  current.sort((a, b) => b.rank - a.rank);
  upcoming.sort((a, b) => a.starts - b.starts);
  return [...current, ...upcoming];
}

/**
 * The cam to play at [now], given the one playing ([current], or -1). Stays put while the
 * current sunset is still going and nothing beats it by [SWITCH_MARGIN]. -1 if nothing is
 * playable at all.
 */
export function chooseCam(
  cams: readonly LiveCam[],
  now: number,
  current: number,
  skip: ReadonlySet<number> = new Set(),
): number {
  const ranked = rankCams(cams, now, skip);
  const best = ranked[0];
  if (!best) return -1;
  const playing = ranked.find((candidate) => candidate.index === current);
  if (!playing) return best.index;
  if (playing.kind === 'now') {
    return best.rank - playing.rank > SWITCH_MARGIN ? best.index : current;
  }
  // Waiting for the next sunset: switch the moment any golden hour begins, or if another
  // comes sooner than the one we're waiting for.
  return best.kind === 'now' || best.starts < playing.starts ? best.index : current;
}
