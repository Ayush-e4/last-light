import { describe, expect, it } from 'vitest';
import { bearingTo, GOLDEN_LOW, SUNSET_ELEVATION } from '@/sun';
import {
  destination,
  EARTH_RADIUS_KM,
  LIGHT_PATH_KM,
  lightPathDistance,
  sunlitUntil,
} from './light';

const DEG = Math.PI / 180;

/** Great-circle distance in km (haversine), to check [destination] independently. */
function distance(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dPhi = (b.lat - a.lat) * DEG;
  const dLambda = (b.lon - a.lon) * DEG;
  const h =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

describe('sunlitUntil', () => {
  it('keeps high cloud lit for 3 to 3.5 degrees past sunset, before refraction', () => {
    expect(sunlitUntil(8)).toBeCloseTo(2.87, 2);
    expect(sunlitUntil(12)).toBeCloseTo(3.51, 2);
    expect(sunlitUntil(0)).toBe(0);
  });

  it('puts the end of golden hour where cirrus loses the light, refraction included', () => {
    // Standard horizontal refraction: 34′ of sunset's 50′ (the other 16′ is the sun's radius).
    const refraction = 34 / 60;
    expect(-SUNSET_ELEVATION).toBeCloseTo(refraction + 16 / 60, 2);
    expect(-GOLDEN_LOW).toBeGreaterThan(sunlitUntil(8) + refraction);
    expect(-GOLDEN_LOW).toBeLessThan(sunlitUntil(12) + refraction + 0.1);
  });

  it('ends sooner when haze hides the ground-level light', () => {
    expect(sunlitUntil(10, 2)).toBeLessThan(sunlitUntil(10));
  });
});

describe('lightPathDistance', () => {
  it('puts the deciding low cloud 160 to 320 km sunward', () => {
    expect(lightPathDistance(4, 2)).toBeCloseTo(160, -1);
    expect(lightPathDistance(10, 2)).toBeCloseTo(319, -1);
    expect(LIGHT_PATH_KM).toBeGreaterThan(lightPathDistance(4, 2));
    expect(LIGHT_PATH_KM).toBeLessThan(lightPathDistance(10, 2));
  });

  it('agrees with the exact chord geometry', () => {
    // Exact: the ray's lowest point is R·θ away at height (R + h)·cos θ - R.
    const h = 6;
    const b = 2;
    const theta = Math.acos((EARTH_RADIUS_KM + b) / (EARTH_RADIUS_KM + h));
    expect(lightPathDistance(h, b)).toBeCloseTo(EARTH_RADIUS_KM * theta, -1);
  });
});

describe('destination', () => {
  it('goes the right distance on the right bearing', () => {
    const from = { lat: 34.01, lon: -118.5 };
    for (const bearing of [0, 75, 180, 250, 300]) {
      const to = destination(from.lat, from.lon, bearing, LIGHT_PATH_KM);
      expect(distance(from, to)).toBeCloseTo(LIGHT_PATH_KM, 6);
      expect(bearingTo(from.lat, from.lon, to)).toBeCloseTo(bearing, 6);
    }
  });

  it('wraps across the date line', () => {
    const to = destination(-17.7, 178.5, 90, 300);
    expect(to.lon).toBeLessThan(-178);
  });
});
