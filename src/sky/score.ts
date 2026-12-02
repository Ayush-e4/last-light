/**
 * How good a sunset the sky is likely to give, from the cloud forecast at sunset. A rule of
 * thumb, not a model: high and mid clouds in moderate amounts catch the colour; thick low cloud
 * and rain hide the sun; a clear sky is pleasant but plain.
 */

export interface Sky {
  /** Cloud cover by layer, in percent. */
  low: number;
  mid: number;
  high: number;
  /** Precipitation in the hour, in millimetres. */
  rain: number;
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
  const clear = 0.45;
  const high = sky.high > TRACE ? 0.35 * bell(sky.high, 50, 30) : 0;
  const mid = sky.mid > TRACE ? 0.25 * bell(sky.mid, 40, 25) : 0;
  const blocked = 0.9 * (sky.low / 100) ** 1.5 + (sky.rain > 0.2 ? 0.3 : 0);
  return Math.min(1, Math.max(0, clear + high + mid - blocked));
}

export function skyLabel(score: number): SkyLabel {
  if (score >= 0.7) return 'vivid';
  if (score >= 0.5) return 'good';
  if (score >= 0.3) return 'fair';
  return 'grey';
}
