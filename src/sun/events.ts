/**
 * When the sun crosses a given elevation: sunset, the start and end of golden hour, and so on.
 * Solves the hour angle directly (NOAA's method), refining it at the event's own time, so
 * results agree with full ephemerides to well under a minute.
 */
import { solarCoordinates } from './position';

const DEG = Math.PI / 180;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const REFINEMENTS = 3;

/** The elevation of the sun's centre at the moment of sunset: refraction plus its radius. */
export const SUNSET_ELEVATION = -0.833;

export type Direction = 'rising' | 'setting';

/**
 * Mean solar noon at [lon] for the solar day nearest [time]: when the sun would cross the
 * meridian if the equation of time were zero.
 */
function meanNoonNear(time: number, lon: number): number {
  const utcMidnight = Math.floor(time / MS_PER_DAY) * MS_PER_DAY;
  const noon = utcMidnight + (720 - 4 * lon) * MS_PER_MINUTE;
  return noon + Math.round((time - noon) / MS_PER_DAY) * MS_PER_DAY;
}

/**
 * When the sun crosses [elevation] going in [direction] on the solar day whose mean noon is
 * [meanNoon], or null if it doesn't that day (polar day or night for this elevation).
 */
function crossingOnDay(
  meanNoon: number,
  lat: number,
  lon: number,
  elevation: number,
  direction: Direction,
): number | null {
  const sign = direction === 'setting' ? 1 : -1;
  const phi = lat * DEG;
  const target = Math.sin(elevation * DEG);
  let time = meanNoon;
  for (let i = 0; i < REFINEMENTS; i++) {
    const { declination, equationOfTime } = solarCoordinates(time);
    const delta = declination * DEG;
    const cosHourAngle =
      (target - Math.sin(phi) * Math.sin(delta)) / (Math.cos(phi) * Math.cos(delta));
    if (cosHourAngle < -1 || cosHourAngle > 1) return null;
    const hourAngle = Math.acos(cosHourAngle) / DEG;
    const noon = meanNoon - equationOfTime * MS_PER_MINUTE;
    time = noon + sign * hourAngle * 4 * MS_PER_MINUTE;
  }
  return time;
}

/** True solar noon at [lon] on the solar day nearest [time]. */
export function solarNoon(time: number, lon: number): number {
  const meanNoon = meanNoonNear(time, lon);
  const { equationOfTime } = solarCoordinates(meanNoon);
  const noon = meanNoon - equationOfTime * MS_PER_MINUTE;
  return meanNoon - solarCoordinates(noon).equationOfTime * MS_PER_MINUTE;
}

/**
 * The first time after [after] that the sun crosses [elevation] going in [direction] at
 * [lat], [lon], or null if it doesn't within the next two days (polar day or night).
 */
export function nextCrossing(
  after: number,
  lat: number,
  lon: number,
  elevation: number,
  direction: Direction,
): number | null {
  const nearest = meanNoonNear(after, lon);
  for (let day = -1; day <= 2; day++) {
    const time = crossingOnDay(nearest + day * MS_PER_DAY, lat, lon, elevation, direction);
    if (time !== null && time > after) return time;
  }
  return null;
}

/**
 * The crossing of [elevation] going in [direction] on the same solar day as [time], or null
 * if the sun doesn't cross it that day.
 */
export function crossingOnSameDay(
  time: number,
  lat: number,
  lon: number,
  elevation: number,
  direction: Direction,
): number | null {
  return crossingOnDay(meanNoonNear(time, lon), lat, lon, elevation, direction);
}

/** The next sunset after [after] at [lat], [lon], or null in polar day or night. */
export function nextSunset(after: number, lat: number, lon: number): number | null {
  return nextCrossing(after, lat, lon, SUNSET_ELEVATION, 'setting');
}
