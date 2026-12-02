/**
 * How good a sunset the sky is likely to give, from the cloud forecast at sunset. A rule of
 * thumb grounded in how sunset colour works, not a radiative model:
 *
 * - Colour comes from mid and high cloud lit from below by the low sun; moderate amounts are
 *   best, a solid sheet less so.
 * - That light travels in from the sunward horizon. Low cloud there ([Sky.horizon], sampled
 *   along the light path, see ./light) cuts it off and leaves the clouds above grey.
 * - Thick low cloud or rain overhead hides everything.
 * - A clear sky is pleasant but plain.
 */

/** Cloud cover by layer (percent) and precipitation (mm in the hour) at one place. */
export interface Layers {
  low: number;
  mid: number;
  high: number;
  rain: number;
}

export interface Sky extends Layers {
  /** Low cloud cover (percent) on the sunward light path, where it would block the light. */
  horizon: number;
}

export type SkyLabel = 'vivid' | 'good' | 'fair' | 'grey';

/** A bell around [centre]: 1 there, falling to about 0.6 at ±[width]. */
function bell(value: number, centre: number, width: number): number {
  const x = (value - centre) / width;
  return Math.exp((-x * x) / 2);
}

/** Cloud layers thinner than this (percent) catch no colour. */
const TRACE = 5;

/** A score from 0 (grey) to 1 (vivid). */
export function skyScore(sky: Sky): number {
  const blockedPath = sky.horizon / 100;
  // A low bank on the horizon also takes the sun itself away early.
  const clear = 0.45 - 0.15 * blockedPath;
  const high = sky.high > TRACE ? 0.35 * bell(sky.high, 50, 30) : 0;
  const mid = sky.mid > TRACE ? 0.25 * bell(sky.mid, 40, 25) : 0;
  const colour = (high + mid) * (1 - 0.8 * blockedPath);
  const hidden = 0.9 * (sky.low / 100) ** 1.5 + (sky.rain > 0.2 ? 0.3 : 0);
  return Math.min(1, Math.max(0, clear + colour - hidden));
}

export function skyLabel(score: number): SkyLabel {
  if (score >= 0.7) return 'vivid';
  if (score >= 0.5) return 'good';
  if (score >= 0.3) return 'fair';
  return 'grey';
}
