import { describe, expect, it } from 'vitest';
import { CAMS } from './catalog';
import { mergeLive, type LiveCam } from './live';
import { chooseCam, rankCams, sunsetRank, SWITCH_MARGIN } from './pick';
import { GOLDEN_HIGH, GOLDEN_LOW, solarElevation, subsolarPoint, wrapLongitude } from '@/sun';

const MINUTE = 60_000;
/** Near the March equinox the sun is over the equator, so on the equator elevation ≈ 90 - Δlon. */
const NOW = Date.UTC(2026, 2, 20, 12);
const SUN = subsolarPoint(NOW);

/** A cam on the equator whose sun is at [elevation], setting (or rising). */
function camAt(elevation: number, overrides: Partial<LiveCam> = {}, rising = false): LiveCam {
  const offset = 90 - elevation;
  return {
    id: `cam-${elevation}-${rising ? 'am' : 'pm'}`,
    name: 'Cam',
    place: 'Somewhere',
    country: 'XX',
    lat: 0,
    lon: wrapLongitude(SUN.lon + (rising ? -offset : offset)),
    video: 'abcdefghijk',
    channel: 'UC0123456789abcdefghijkl',
    status: 'live',
    sky: null,
    timezone: null,
    ...overrides,
  };
}

const sky = (score: number) => ({
  at: NOW,
  score,
  low: 0,
  mid: 0,
  high: 0,
  rain: 0,
  horizon: 0,
});

describe('sunsetRank', () => {
  it('builds the test cams where it means to', () => {
    expect(solarElevation(NOW, 0, camAt(2).lon)).toBeCloseTo(2, 0);
  });

  it('only rates cams whose sun is setting through golden hour', () => {
    expect(sunsetRank(camAt(2), NOW)).not.toBeNull();
    expect(sunsetRank(camAt(GOLDEN_HIGH + 3), NOW)).toBeNull();
    expect(sunsetRank(camAt(GOLDEN_LOW - 3), NOW)).toBeNull();
    expect(sunsetRank(camAt(2, {}, true), NOW)).toBeNull();
  });

  it('prefers a better sky, and the sun nearer the horizon', () => {
    const plain = sunsetRank(camAt(1, { sky: sky(0.3) }), NOW) ?? 0;
    const vivid = sunsetRank(camAt(1, { sky: sky(0.9) }), NOW) ?? 0;
    expect(vivid).toBeGreaterThan(plain);
    expect(sunsetRank(camAt(0.5), NOW) ?? 0).toBeGreaterThan(sunsetRank(camAt(5), NOW) ?? 0);
  });

  it('ignores a forecast for some other sunset', () => {
    const stale = camAt(1, { sky: { ...sky(0.95), at: NOW - 20 * 60 * MINUTE } });
    expect(sunsetRank(stale, NOW)).toBeCloseTo(sunsetRank(camAt(1), NOW) ?? 0, 6);
  });
});

describe('rankCams', () => {
  it('puts golden hours now first, then the soonest to come, and skips dead streams', () => {
    const cams = [
      camAt(20), // golden hour in a while
      camAt(1, { status: 'offline' }),
      camAt(10), // golden hour soonest
      camAt(1),
      camAt(1, { status: 'blocked' }),
    ];
    const ranked = rankCams(cams, NOW);
    expect(ranked.map((c) => [c.index, c.kind])).toEqual([
      [3, 'now'],
      [2, 'next'],
      [0, 'next'],
    ]);
    expect(rankCams(cams, NOW, new Set([3])).map((c) => c.index)).toEqual([2, 0]);
  });

  it('always has something to play from the real catalogue, at any hour', () => {
    const cams = mergeLive(CAMS, []);
    for (let hour = 0; hour < 48; hour++) {
      const now = Date.UTC(2026, 11, 2) + hour * 60 * MINUTE;
      expect(rankCams(cams, now).length).toBeGreaterThan(0);
    }
  });
});

describe('chooseCam', () => {
  it('keeps the current sunset unless another clearly beats it', () => {
    const cams = [camAt(3, { sky: sky(0.5) }), camAt(1, { sky: sky(0.6) })];
    expect(chooseCam(cams, NOW, -1)).toBe(1);
    expect(chooseCam(cams, NOW, 0)).toBe(0);
    const better = [camAt(3, { sky: sky(0.2) }), camAt(1, { sky: sky(0.2 + SWITCH_MARGIN * 3) })];
    expect(chooseCam(better, NOW, 0)).toBe(1);
  });

  it('moves on when the current sunset is over or its stream dies', () => {
    const cams = [camAt(GOLDEN_LOW - 1), camAt(2)];
    expect(chooseCam(cams, NOW, 0)).toBe(1);
    expect(chooseCam([camAt(2), camAt(1)], NOW, 0, new Set([0]))).toBe(1);
  });

  it('waits for the soonest golden hour, and leaves it the moment one starts', () => {
    const waiting = [camAt(20), camAt(10)];
    expect(chooseCam(waiting, NOW, -1)).toBe(1);
    expect(chooseCam(waiting, NOW, 0)).toBe(1);
    expect(chooseCam([camAt(10), camAt(2)], NOW, 0)).toBe(1);
  });

  it('is -1 when nothing can play', () => {
    expect(chooseCam([camAt(1, { status: 'offline' })], NOW, -1)).toBe(-1);
  });
});
