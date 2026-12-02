import { describe, expect, it } from 'vitest';
import { CAMS } from './catalog';
import { sunsetCoverage } from './coverage';
import { mergeLive } from './live';

const DAYS = [
  ['March equinox', Date.UTC(2026, 2, 20)],
  ['June solstice', Date.UTC(2026, 5, 21)],
  ['September equinox', Date.UTC(2026, 8, 22)],
  ['December solstice', Date.UTC(2026, 11, 21)],
] as const;

/**
 * The floor the catalogue must keep. Raise these as cams are added; a change that lowers
 * coverage (a cam removed, a bad coordinate) then fails here instead of going unnoticed.
 */
const MIN_PLAYING = 0.5;
const MAX_WAIT_MINUTES = 170;

describe('sunsetCoverage', () => {
  it('is full for a ring of cams all the way round the equator, and empty for none', () => {
    const ring = mergeLive(
      Array.from({ length: 72 }, (_, i) => ({
        id: `ring-${i}`,
        name: 'Ring',
        place: 'Equator',
        country: 'XX',
        lat: 0,
        lon: -180 + i * 5,
        video: 'abcdefghijk',
        channel: 'UC0123456789abcdefghijkl',
      })),
      [],
    );
    expect(sunsetCoverage(ring, DAYS[0][1]).playing).toBe(1);
    expect(sunsetCoverage([], DAYS[0][1])).toEqual({ playing: 0, longestWait: 24 * 3_600_000 });
  });

  for (const [name, start] of DAYS) {
    it(`keeps a sunset playing most of the day: ${name}`, () => {
      const { playing, longestWait } = sunsetCoverage(mergeLive(CAMS, []), start);
      expect(playing).toBeGreaterThanOrEqual(MIN_PLAYING);
      expect(longestWait / 60_000).toBeLessThanOrEqual(MAX_WAIT_MINUTES);
    });
  }
});
