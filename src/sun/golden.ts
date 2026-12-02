/**
 * Golden hour: the sun low enough to turn the light warm, from 6° above the horizon to 4°
 * below it (the photographers' definition, which includes the first glow after sunset).
 */
import { crossingOnSameDay, nextCrossing, type Direction } from './events';

export const GOLDEN_HIGH = 6;
export const GOLDEN_LOW = -4;

/** A span of time in ms since the Unix epoch. */
export interface Window {
  start: number;
  end: number;
}

/** Whether a sun at [elevation] degrees gives golden light. */
export function inGoldenHour(elevation: number): boolean {
  return elevation <= GOLDEN_HIGH && elevation >= GOLDEN_LOW;
}

/** How far through golden hour a sun at [elevation] is: 0 at +6°, 1 at -4°, clamped. */
export function goldenProgress(elevation: number): number {
  const progress = (GOLDEN_HIGH - elevation) / (GOLDEN_HIGH - GOLDEN_LOW);
  return Math.min(1, Math.max(0, progress));
}

/**
 * The next golden hour at [lat], [lon] that hasn't ended by [after]: the one in progress, or
 * the next to start. Evening by default; pass 'rising' for the morning one. Null where the sun
 * doesn't cross both edges that day (polar day or night, high-latitude summer when it never
 * sinks to -4°, or high-latitude winter when it never climbs to +6°).
 */
export function nextGoldenHour(
  after: number,
  lat: number,
  lon: number,
  direction: Direction = 'setting',
): Window | null {
  const [first, second] =
    direction === 'setting' ? [GOLDEN_HIGH, GOLDEN_LOW] : [GOLDEN_LOW, GOLDEN_HIGH];
  const end = nextCrossing(after, lat, lon, second, direction);
  if (end === null) return null;
  const start = crossingOnSameDay(end, lat, lon, first, direction);
  if (start === null || start >= end) return null;
  return { start, end };
}
