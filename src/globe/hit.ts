/** Which cam dot, if any, is under a point on screen. */
import { project, type ScreenPoint, type View } from './view';

const point: ScreenPoint = { x: 0, y: 0, visible: false };

/**
 * Index of the visible place in [places] nearest to ([x], [y]) in CSS pixels, if one is within
 * [reach] pixels, else -1. Fingers are blunt, so callers pass a generous reach on touch.
 */
export function placeAt(
  view: View,
  places: readonly { lat: number; lon: number }[],
  x: number,
  y: number,
  reach: number,
): number {
  let best = -1;
  let bestDistance = reach * reach;
  places.forEach((place, i) => {
    project(view, place.lat, place.lon, point);
    if (!point.visible) return;
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (distance <= bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
