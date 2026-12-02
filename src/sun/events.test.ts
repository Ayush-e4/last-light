import { getTimes } from 'suncalc';
import { describe, expect, it } from 'vitest';
import { between, seededRandom } from '@/test/random';
import { nextCrossing, nextSunset, solarNoon, SUNSET_ELEVATION } from './events';
import { solarElevation } from './position';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const TROMSO = { lat: 69.65, lon: 18.96 };
const MUMBAI = { lat: 19.08, lon: 72.88 };

describe('nextSunset', () => {
  it('agrees with an independent ephemeris to within half a minute', () => {
    const random = seededRandom(42);
    let checked = 0;
    for (let i = 0; i < 1_000; i++) {
      const after = between(random, Date.UTC(2020, 0, 1), Date.UTC(2035, 0, 1));
      const lat = between(random, -60, 60);
      const lon = between(random, -180, 180);
      const sunset = nextSunset(after, lat, lon);
      expect(sunset).not.toBeNull();
      if (sunset === null) continue;
      const reference = getTimes(new Date(sunset), lat, lon).sunset;
      if (reference === null) continue;
      expect(Math.abs(sunset - reference.getTime())).toBeLessThan(MINUTE / 2);
      checked++;
    }
    expect(checked).toBeGreaterThan(900);
  });

  it('is the next one, within a day, and the sun is at the sunset elevation then', () => {
    const random = seededRandom(1);
    for (let i = 0; i < 300; i++) {
      const after = between(random, Date.UTC(2024, 0, 1), Date.UTC(2030, 0, 1));
      const lat = between(random, -60, 60);
      const lon = between(random, -180, 180);
      const sunset = nextSunset(after, lat, lon);
      if (sunset === null) throw new Error(`no sunset at ${lat}, ${lon}`);
      expect(sunset).toBeGreaterThan(after);
      expect(sunset - after).toBeLessThan(DAY + 10 * MINUTE);
      expect(solarElevation(sunset, lat, lon)).toBeCloseTo(SUNSET_ELEVATION, 1);
      expect(solarElevation(sunset + 10 * MINUTE, lat, lon)).toBeLessThan(SUNSET_ELEVATION);
    }
  });

  it('rolls over to tomorrow once tonight’s sunset has passed', () => {
    const today = nextSunset(Date.UTC(2026, 11, 2, 0), MUMBAI.lat, MUMBAI.lon);
    if (today === null) throw new Error('no sunset in Mumbai');
    const tomorrow = nextSunset(today + MINUTE, MUMBAI.lat, MUMBAI.lon);
    if (tomorrow === null) throw new Error('no sunset in Mumbai');
    expect(tomorrow - today).toBeGreaterThan(DAY - 5 * MINUTE);
    expect(tomorrow - today).toBeLessThan(DAY + 5 * MINUTE);
  });

  it('is null in the midnight sun and the polar night', () => {
    expect(nextSunset(Date.UTC(2026, 5, 21), TROMSO.lat, TROMSO.lon)).toBeNull();
    expect(nextSunset(Date.UTC(2026, 11, 21), TROMSO.lat, TROMSO.lon)).toBeNull();
  });
});

describe('nextCrossing', () => {
  it('finds sunrise before sunset on the same day', () => {
    const after = Date.UTC(2026, 2, 1, 0);
    const rise = nextCrossing(after, 51.5, -0.12, SUNSET_ELEVATION, 'rising');
    const set = nextCrossing(after, 51.5, -0.12, SUNSET_ELEVATION, 'setting');
    if (rise === null || set === null) throw new Error('London should have both');
    expect(rise).toBeLessThan(set);
    expect(set - rise).toBeGreaterThan(10 * HOUR);
    expect(set - rise).toBeLessThan(12 * HOUR);
  });
});

describe('solarNoon', () => {
  it('is when the sun is highest', () => {
    const noon = solarNoon(Date.UTC(2026, 10, 3, 9), MUMBAI.lon);
    const peak = solarElevation(noon, MUMBAI.lat, MUMBAI.lon);
    expect(solarElevation(noon - 2 * MINUTE, MUMBAI.lat, MUMBAI.lon)).toBeLessThan(peak);
    expect(solarElevation(noon + 2 * MINUTE, MUMBAI.lat, MUMBAI.lon)).toBeLessThan(peak);
  });
});
