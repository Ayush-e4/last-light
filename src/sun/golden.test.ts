import { describe, expect, it } from 'vitest';
import { referenceDescent } from '@/test/ephemeris';
import { between, seededRandom } from '@/test/random';
import { GOLDEN_HIGH, GOLDEN_LOW, goldenProgress, inGoldenHour, nextGoldenHour } from './golden';
import { solarElevation } from './position';

const MINUTE = 60_000;

describe('inGoldenHour', () => {
  it('covers +6° down to -4°', () => {
    expect(inGoldenHour(GOLDEN_HIGH)).toBe(true);
    expect(inGoldenHour(0)).toBe(true);
    expect(inGoldenHour(GOLDEN_LOW)).toBe(true);
    expect(inGoldenHour(6.01)).toBe(false);
    expect(inGoldenHour(-4.01)).toBe(false);
  });
});

describe('goldenProgress', () => {
  it('runs from 0 to 1 across the band and clamps outside it', () => {
    expect(goldenProgress(GOLDEN_HIGH)).toBe(0);
    expect(goldenProgress(1)).toBeCloseTo(0.5);
    expect(goldenProgress(GOLDEN_LOW)).toBe(1);
    expect(goldenProgress(30)).toBe(0);
    expect(goldenProgress(-30)).toBe(1);
  });
});

describe('nextGoldenHour', () => {
  it('starts and ends when a precise ephemeris says the sun crosses +6° and -4°', () => {
    const random = seededRandom(99);
    for (let i = 0; i < 300; i++) {
      const after = between(random, Date.UTC(1990, 0, 1), Date.UTC(2060, 0, 1));
      const lat = between(random, -55, 55);
      const lon = between(random, -180, 180);
      const window = nextGoldenHour(after, lat, lon);
      if (window === null) throw new Error(`no golden hour at ${lat}, ${lon}`);
      const start = referenceDescent(window.start - 60 * MINUTE, lat, lon, GOLDEN_HIGH);
      const end = referenceDescent(window.end - 60 * MINUTE, lat, lon, GOLDEN_LOW);
      if (start === null || end === null) throw new Error(`no reference at ${lat}, ${lon}`);
      expect(Math.abs(window.start - start)).toBeLessThan(25_000);
      expect(Math.abs(window.end - end)).toBeLessThan(25_000);
    }
  });

  it('spans the band and hasn’t ended yet', () => {
    const random = seededRandom(5);
    for (let i = 0; i < 300; i++) {
      const after = between(random, Date.UTC(2022, 0, 1), Date.UTC(2032, 0, 1));
      const lat = between(random, -55, 55);
      const lon = between(random, -180, 180);
      const window = nextGoldenHour(after, lat, lon);
      if (window === null) throw new Error(`no golden hour at ${lat}, ${lon}`);
      expect(window.end).toBeGreaterThan(after);
      expect(window.end - window.start).toBeGreaterThan(20 * MINUTE);
      expect(window.end - window.start).toBeLessThan(3 * 60 * MINUTE);
      expect(solarElevation(window.start, lat, lon)).toBeCloseTo(GOLDEN_HIGH, 1);
      expect(solarElevation(window.end, lat, lon)).toBeCloseTo(GOLDEN_LOW, 1);
    }
  });

  it('returns the one in progress', () => {
    const first = nextGoldenHour(Date.UTC(2026, 11, 2), 19.08, 72.88);
    if (first === null) throw new Error('Mumbai has golden hour');
    const middle = (first.start + first.end) / 2;
    expect(nextGoldenHour(middle, 19.08, 72.88)).toEqual(first);
  });

  it('runs the other way in the morning', () => {
    const morning = nextGoldenHour(Date.UTC(2026, 11, 2), 19.08, 72.88, 'rising');
    if (morning === null) throw new Error('Mumbai has a morning golden hour');
    expect(solarElevation(morning.start, 19.08, 72.88)).toBeCloseTo(GOLDEN_LOW, 1);
    expect(solarElevation(morning.end, 19.08, 72.88)).toBeCloseTo(GOLDEN_HIGH, 1);
  });

  it('is null when the sun never sinks to -4°', () => {
    expect(nextGoldenHour(Date.UTC(2026, 5, 21), 69.65, 18.96)).toBeNull();
  });
});
