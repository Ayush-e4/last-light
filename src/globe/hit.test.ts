import { describe, expect, it } from 'vitest';
import { placeAt } from './hit';
import { project, type ScreenPoint, type View } from './view';

const view: View = { lat: 20, lon: 0, cx: 300, cy: 300, radius: 200 };
const places = [
  { lat: 20, lon: 0 },
  { lat: 22, lon: 3 },
  { lat: -20, lon: 180 },
];

function screen(i: number): ScreenPoint {
  const place = places[i];
  if (!place) throw new Error(`no place ${i}`);
  return project(view, place.lat, place.lon, { x: 0, y: 0, visible: false });
}

describe('placeAt', () => {
  it('finds the dot under the pointer', () => {
    const { x, y } = screen(1);
    expect(placeAt(view, places, x + 2, y - 2, 12)).toBe(1);
  });

  it('picks the nearest of two close dots', () => {
    const a = screen(0);
    expect(placeAt(view, places, a.x + 1, a.y, 40)).toBe(0);
  });

  it('misses when nothing is within reach', () => {
    expect(placeAt(view, places, 10, 10, 12)).toBe(-1);
  });

  it('ignores dots on the far side', () => {
    // The far-side place projects onto the disc too, but is hidden.
    const hidden = screen(2);
    expect(hidden.visible).toBe(false);
    expect(placeAt(view, [places[2] ?? { lat: 0, lon: 0 }], hidden.x, hidden.y, 12)).toBe(-1);
  });
});
