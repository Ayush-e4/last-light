import { describe, expect, it } from 'vitest';
import { between, seededRandom } from '@/test/random';
import {
  layout,
  pick,
  project,
  writeDirection,
  writeRotation,
  type ScreenPoint,
  type View,
} from './view';

const view: View = { lat: 18, lon: 120, cx: 400, cy: 300, radius: 200 };

function point(): ScreenPoint {
  return { x: 0, y: 0, visible: false };
}

describe('writeRotation', () => {
  it('is a proper rotation (orthonormal, determinant 1)', () => {
    const random = seededRandom(11);
    for (let i = 0; i < 50; i++) {
      const m = Array.from(
        writeRotation(between(random, -80, 80), between(random, -180, 180), new Float32Array(9)),
      );
      const column = (c: number) => m.slice(c * 3, c * 3 + 3);
      const dot = (a: number[], b: number[]) =>
        a.reduce((sum, value, k) => sum + value * (b[k] ?? 0), 0);
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          expect(dot(column(a), column(b))).toBeCloseTo(a === b ? 1 : 0, 5);
        }
      }
      const [x, y, z] = [column(0), column(1), column(2)];
      const cross = [
        (x[1] ?? 0) * (y[2] ?? 0) - (x[2] ?? 0) * (y[1] ?? 0),
        (x[2] ?? 0) * (y[0] ?? 0) - (x[0] ?? 0) * (y[2] ?? 0),
        (x[0] ?? 0) * (y[1] ?? 0) - (x[1] ?? 0) * (y[0] ?? 0),
      ];
      expect(dot(cross, z)).toBeCloseTo(1, 5);
    }
  });

  it('turns the view axis (towards the viewer) onto the place facing the viewer', () => {
    const m = writeRotation(view.lat, view.lon, new Float32Array(9));
    const facing = writeDirection(view.lat, view.lon, new Float32Array(3));
    // The third column is where view +z lands.
    expect(m[6]).toBeCloseTo(facing[0] ?? NaN, 6);
    expect(m[7]).toBeCloseTo(facing[1] ?? NaN, 6);
    expect(m[8]).toBeCloseTo(facing[2] ?? NaN, 6);
  });
});

describe('pick', () => {
  it('finds the facing place at the centre of the disc', () => {
    const place = pick(view, view.cx, view.cy);
    expect(place?.lat).toBeCloseTo(view.lat, 6);
    expect(place?.lon).toBeCloseTo(view.lon, 6);
  });

  it('puts north up and east to the right', () => {
    const above = pick(view, view.cx, view.cy - 50);
    const right = pick(view, view.cx + 50, view.cy);
    expect(above?.lat).toBeGreaterThan(view.lat);
    expect(right?.lon).toBeGreaterThan(view.lon);
  });

  it('is null off the disc', () => {
    expect(pick(view, view.cx + view.radius + 1, view.cy)).toBeNull();
    expect(pick(view, 0, 0)).toBeNull();
  });

  it('undoes project for every visible place', () => {
    const random = seededRandom(3);
    const out = point();
    let checked = 0;
    for (let i = 0; i < 500; i++) {
      const lat = between(random, -89, 89);
      const lon = between(random, -180, 180);
      if (!project(view, lat, lon, out).visible) continue;
      const place = pick(view, out.x, out.y);
      if (!place) throw new Error(`visible point (${lat}, ${lon}) picked nothing`);
      expect(place.lat).toBeCloseTo(lat, 3);
      expect(Math.abs(((place.lon - lon + 540) % 360) - 180)).toBeLessThan(1e-3);
      checked++;
    }
    expect(checked).toBeGreaterThan(150);
  });
});

describe('project', () => {
  it('hides the far side', () => {
    expect(project(view, -view.lat, view.lon - 180, point()).visible).toBe(false);
    expect(project(view, view.lat, view.lon, point()).visible).toBe(true);
  });
});

describe('layout', () => {
  it('keeps the globe inside the viewport on phones and desktops', () => {
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
      [2560, 1080],
      [320, 480],
    ] as const) {
      const { cx, cy, radius } = layout(width, height);
      expect(cx - radius).toBeGreaterThanOrEqual(0);
      expect(cx + radius).toBeLessThanOrEqual(width);
      expect(cy - radius).toBeGreaterThan(0);
      expect(cy + radius).toBeLessThan(height);
    }
  });
});
