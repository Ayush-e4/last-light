/**
 * Where the sun is, from NOAA's solar calculator (after Meeus, "Astronomical Algorithms").
 * Accurate to about a hundredth of a degree for dates within a few centuries of 2000, far
 * finer than a pixel on the globe or a second on a sunset countdown.
 *
 * Angles are degrees unless a name says otherwise. Longitudes are east-positive.
 */

const DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const JULIAN_UNIX_EPOCH = 2_440_587.5;
const J2000 = 2_451_545;

/** The sun's place in the sky as seen from Earth's centre, for one instant. */
export interface SolarCoordinates {
  /** Latitude of the point where the sun is straight overhead (the subsolar point). */
  declination: number;
  /** How far sundial time runs ahead of clock time, in minutes (about -14 to +16). */
  equationOfTime: number;
}

/** The point on Earth where the sun is straight overhead. */
export interface SubsolarPoint {
  lat: number;
  lon: number;
}

/** Julian centuries since J2000.0 for [time] (milliseconds since the Unix epoch). */
function julianCentury(time: number): number {
  const julianDay = time / MS_PER_DAY + JULIAN_UNIX_EPOCH;
  return (julianDay - J2000) / 36_525;
}

function wrap360(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Wraps a longitude into [-180, 180). */
export function wrapLongitude(degrees: number): number {
  return wrap360(degrees + 180) - 180;
}

/** The sun's declination and the equation of time at [time] (ms since the Unix epoch). */
export function solarCoordinates(time: number): SolarCoordinates {
  const t = julianCentury(time);
  const meanLongitude = wrap360(280.46646 + t * (36_000.76983 + t * 0.0003032));
  const meanAnomaly = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const m = meanAnomaly * DEG;
  const centre =
    Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m) * 0.000289;
  const omega = (125.04 - 1934.136 * t) * DEG;
  const apparentLongitude = (meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(omega)) * DEG;

  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = (meanObliquity + 0.00256 * Math.cos(omega)) * DEG;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude)) / DEG;

  const l0 = meanLongitude * DEG;
  const y = Math.tan(obliquity / 2) ** 2;
  const equationOfTime =
    (4 / DEG) *
    (y * Math.sin(2 * l0) -
      2 * eccentricity * Math.sin(m) +
      4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l0) -
      0.5 * y * y * Math.sin(4 * l0) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * m));

  return { declination, equationOfTime };
}

/** Minutes since UTC midnight for [time]. */
function utcMinutes(time: number): number {
  return (((time % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY) / 60_000;
}

/** Where the sun is straight overhead at [time] (ms since the Unix epoch). */
export function subsolarPoint(time: number): SubsolarPoint {
  const { declination, equationOfTime } = solarCoordinates(time);
  // Local solar noon happens where true solar time is 720 minutes.
  const lon = wrapLongitude((720 - utcMinutes(time) - equationOfTime) / 4);
  return { lat: declination, lon };
}

/**
 * The sun's geometric elevation above the horizon at [lat], [lon], at [time]: the angle a
 * level line of sight would make with the sun's centre, ignoring the atmosphere's bending.
 */
export function solarElevation(time: number, lat: number, lon: number): number {
  return elevationFrom(subsolarPoint(time), lat, lon);
}

/** The elevation of a sun overhead at [sun], seen from [lat], [lon]. */
export function elevationFrom(sun: SubsolarPoint, lat: number, lon: number): number {
  const phi = lat * DEG;
  const delta = sun.lat * DEG;
  const hourAngle = (lon - sun.lon) * DEG;
  const sinElevation =
    Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(hourAngle);
  return Math.asin(Math.min(1, Math.max(-1, sinElevation))) / DEG;
}

/**
 * The sun's azimuth at [lat], [lon], at [time]: degrees clockwise from true north (90 is due
 * east, 270 due west). The sun lies along the great circle towards the subsolar point, so this
 * is that circle's initial bearing.
 */
export function solarAzimuth(time: number, lat: number, lon: number): number {
  return bearingTo(lat, lon, subsolarPoint(time));
}

/** Initial great-circle bearing from [lat], [lon] towards [to], clockwise from north. */
export function bearingTo(lat: number, lon: number, to: SubsolarPoint): number {
  const phi1 = lat * DEG;
  const phi2 = to.lat * DEG;
  const deltaLambda = (to.lon - lon) * DEG;
  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  return wrap360(Math.atan2(y, x) / DEG);
}
