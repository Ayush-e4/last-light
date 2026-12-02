/**
 * An independent reference for the sun maths: Astronomy Engine (VSOP87 planetary theory, good
 * to about an arcminute), so tests check our NOAA formulas against something far more precise.
 */
import {
  Body,
  Equator,
  Horizon,
  Observer,
  SearchAltitude,
  SearchRiseSet,
  SiderealTime,
} from 'astronomy-engine';

const DAYS_TO_SEARCH = 3;

/** The sun's centre without refraction, as seen from [lat], [lon] at sea level. */
export function referencePosition(time: number, lat: number, lon: number) {
  const date = new Date(time);
  const observer = new Observer(lat, lon, 0);
  const { ra, dec } = Equator(Body.Sun, date, observer, true, true);
  const { altitude, azimuth } = Horizon(date, observer, ra, dec);
  return { elevation: altitude, azimuth };
}

/** Where the sun is overhead: its geocentric declination, and the meridian it's crossing. */
export function referenceSubsolar(time: number) {
  const date = new Date(time);
  const { ra, dec } = Equator(Body.Sun, date, new Observer(0, 0, 0), true, true);
  const lon = (((((ra - SiderealTime(date)) * 15 + 540) % 360) + 360) % 360) - 180;
  return { lat: dec, lon };
}

/** The next sunset after [time] (upper limb on the horizon, standard refraction). */
export function referenceSunset(time: number, lat: number, lon: number): number | null {
  const event = SearchRiseSet(
    Body.Sun,
    new Observer(lat, lon, 0),
    -1,
    new Date(time),
    DAYS_TO_SEARCH,
  );
  return event ? event.date.getTime() : null;
}

/** The next time after [time] the sun's centre sinks through [elevation] (no refraction). */
export function referenceDescent(
  time: number,
  lat: number,
  lon: number,
  elevation: number,
): number | null {
  const event = SearchAltitude(
    Body.Sun,
    new Observer(lat, lon, 0),
    -1,
    new Date(time),
    DAYS_TO_SEARCH,
    elevation,
  );
  return event ? event.date.getTime() : null;
}

/** The smallest difference between two angles in degrees, wrapping at 360. */
export function angleBetween(a: number, b: number): number {
  return Math.abs(((((a - b + 540) % 360) + 360) % 360) - 180);
}
