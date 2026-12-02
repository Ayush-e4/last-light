import { getPosition } from 'suncalc';
import { describe, expect, it } from 'vitest';
import { between, seededRandom } from '@/test/random';
import { solarCoordinates, solarElevation, subsolarPoint, wrapLongitude } from './position';

const MARCH_EQUINOX_2026 = Date.UTC(2026, 2, 20, 14, 46);
const JUNE_SOLSTICE_2026 = Date.UTC(2026, 5, 21, 8, 24);
const DECEMBER_SOLSTICE_2026 = Date.UTC(2026, 11, 21, 20, 50);

describe('solarCoordinates', () => {
  it('puts the sun over the equator at the March equinox', () => {
    expect(solarCoordinates(MARCH_EQUINOX_2026).declination).toBeCloseTo(0, 2);
  });

  it('puts the sun over the tropics at the solstices', () => {
    expect(solarCoordinates(JUNE_SOLSTICE_2026).declination).toBeCloseTo(23.436, 2);
    expect(solarCoordinates(DECEMBER_SOLSTICE_2026).declination).toBeCloseTo(-23.436, 2);
  });

  it('keeps the equation of time within its known range all year', () => {
    for (let day = 0; day < 365; day++) {
      const { equationOfTime } = solarCoordinates(Date.UTC(2026, 0, 1 + day, 12));
      expect(equationOfTime).toBeGreaterThan(-14.7);
      expect(equationOfTime).toBeLessThan(16.6);
    }
  });
});

describe('wrapLongitude', () => {
  it('wraps into [-180, 180)', () => {
    expect(wrapLongitude(0)).toBe(0);
    expect(wrapLongitude(180)).toBe(-180);
    expect(wrapLongitude(190)).toBe(-170);
    expect(wrapLongitude(-190)).toBe(170);
    expect(wrapLongitude(725)).toBe(5);
  });
});

describe('subsolarPoint', () => {
  it('has the sun straight overhead there', () => {
    const time = Date.UTC(2026, 6, 4, 3, 17);
    const { lat, lon } = subsolarPoint(time);
    expect(solarElevation(time, lat, lon)).toBeCloseTo(90, 6);
  });

  it('is near Greenwich at noon UTC, give or take the equation of time', () => {
    const { lon } = subsolarPoint(Date.UTC(2026, 3, 15, 12));
    expect(Math.abs(lon)).toBeLessThan(1);
  });

  it('moves west by 15° an hour', () => {
    const start = Date.UTC(2026, 8, 1, 6);
    const a = subsolarPoint(start).lon;
    const b = subsolarPoint(start + 3_600_000).lon;
    expect(wrapLongitude(a - b)).toBeCloseTo(15, 1);
  });
});

describe('solarElevation', () => {
  it('matches an independent ephemeris wherever the sun is well up', () => {
    const random = seededRandom(20_261_202);
    let checked = 0;
    for (let i = 0; i < 2_000; i++) {
      const time = between(random, Date.UTC(2020, 0, 1), Date.UTC(2035, 0, 1));
      const lat = between(random, -89, 89);
      const lon = between(random, -180, 180);
      const reference = getPosition(new Date(time), lat, lon).altitude;
      // suncalc adds refraction; above 10° it lifts the sun by under 0.1°.
      if (reference < 10) continue;
      expect(Math.abs(solarElevation(time, lat, lon) - reference)).toBeLessThan(0.15);
      checked++;
    }
    expect(checked).toBeGreaterThan(400);
  });

  it('is never above 90° or below -90°', () => {
    const random = seededRandom(7);
    for (let i = 0; i < 500; i++) {
      const elevation = solarElevation(
        between(random, 0, Date.UTC(2040, 0, 1)),
        between(random, -90, 90),
        between(random, -180, 180),
      );
      expect(Math.abs(elevation)).toBeLessThanOrEqual(90);
    }
  });
});
