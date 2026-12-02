/**
 * How much of a day the catalogue keeps a sunset playing: the share of moments when at least
 * one cam's sun is setting through golden hour, and the longest stretch with none.
 */
import type { LiveCam } from './live';
import { rankCams } from './pick';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export interface Coverage {
  /** 0 to 1: the share of the day with a sunset on. */
  playing: number;
  /** The longest stretch with no sunset on, in ms. */
  longestWait: number;
}

/** Coverage over the day from [start], sampled every [step] ms. */
export function sunsetCoverage(
  cams: readonly LiveCam[],
  start: number,
  step = 5 * MINUTE,
): Coverage {
  let on = 0;
  let samples = 0;
  let wait = 0;
  let longestWait = 0;
  for (let time = start; time < start + DAY; time += step) {
    samples++;
    if (rankCams(cams, time).some((candidate) => candidate.kind === 'now')) {
      on++;
      wait = 0;
    } else {
      wait += step;
      longestWait = Math.max(longestWait, wait);
    }
  }
  return { playing: on / samples, longestWait };
}
