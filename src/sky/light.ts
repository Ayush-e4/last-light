/**
 * The geometry of sunset light on a round Earth: how long after sunset a cloud stays lit, and
 * where the light that colours it has to pass. Small-angle forms are used where noted; at these
 * angles (a few degrees) their error is well under 1%.
 */
import { wrapLongitude } from '../sun';

const DEG = Math.PI / 180;
/** Mean radius of the Earth, in kilometres. */
export const EARTH_RADIUS_KM = 6371;

/**
 * How far (degrees) the sun can sink below the horizon before a cloud [heightKm] up, straight
 * above you, stops catching its direct light: the ray must clear the ground (or haze up to
 * [clearanceKm]). Atmospheric refraction bends grazing rays and adds about half a degree.
 */
export function sunlitUntil(heightKm: number, clearanceKm = 0): number {
  return Math.acos((EARTH_RADIUS_KM + clearanceKm) / (EARTH_RADIUS_KM + heightKm)) / DEG;
}

/**
 * How far towards the sun (km) the light that reaches a cloud [cloudKm] up, straight above you,
 * passes as low as [blockerKm]: where a low-cloud deck that high would cut it off. The ray's
 * lowest point lies sunward at distance R·θ and height h - Rθ²/2, so it touches the blocker's
 * top at d = √(2R(h - b)).
 */
export function lightPathDistance(cloudKm: number, blockerKm: number): number {
  return Math.sqrt(2 * EARTH_RADIUS_KM * Math.max(0, cloudKm - blockerKm));
}

/**
 * Where on the light path to look for cloud that would block a sunset's colour: about where
 * rays to mid and high cloud (4 to 10 km up) skim the tops of low cloud (about 2 km), which
 * [lightPathDistance] puts at 160 to 320 km.
 */
export const LIGHT_PATH_KM = 200;

/** The point [km] along the great circle from [lat], [lon] on initial bearing [bearing]. */
export function destination(
  lat: number,
  lon: number,
  bearing: number,
  km: number,
): { lat: number; lon: number } {
  const delta = km / EARTH_RADIUS_KM;
  const phi1 = lat * DEG;
  const theta = bearing * DEG;
  const sinPhi2 =
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.min(1, Math.max(-1, sinPhi2)));
  const lambda = Math.atan2(
    Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
    Math.cos(delta) - Math.sin(phi1) * sinPhi2,
  );
  return { lat: phi2 / DEG, lon: wrapLongitude(lon + lambda / DEG) };
}
