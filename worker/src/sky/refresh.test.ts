import { describe, expect, it } from 'vitest';
import type { Cam } from '../../../src/cams/catalog';
import { nextSunset } from '../../../src/sun';
import { syncCatalogue } from '../catalogue';
import { testDatabase } from '../test/sqlite';
import { refreshSkies, SKY_REFRESH } from './refresh';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 2, 6);
const CAMS: Cam[] = [
  {
    id: 'ibiza',
    name: 'I',
    place: 'P',
    country: 'ES',
    lat: 38.98,
    lon: 1.3,
    video: 'aaaaaaaaaaa',
    channel: 'UC0123456789abcdefghijkl',
  },
  {
    id: 'maui',
    name: 'M',
    place: 'P',
    country: 'US',
    lat: 20.93,
    lon: -156.7,
    video: 'bbbbbbbbbbb',
    channel: 'UC0123456789abcdefghijkl',
  },
];

/** A fake Open-Meteo: clear skies with some high cloud, for three days from midnight. */
function openMeteo() {
  const calls: string[] = [];
  const hours = Array.from({ length: 72 }, (_, i) => i);
  const location = (timezone: string) => ({
    timezone,
    hourly: {
      time: hours.map((i) => (Date.UTC(2026, 11, 2) + i * HOUR) / 1000),
      cloud_cover_low: hours.map(() => 0),
      cloud_cover_mid: hours.map(() => 40),
      cloud_cover_high: hours.map(() => 50),
      precipitation: hours.map(() => 0),
    },
  });
  const fetchJson = async (url: string | URL | Request) => {
    calls.push(String(url));
    return Response.json([location('Europe/Madrid'), location('Pacific/Honolulu')]);
  };
  return { calls, fetchJson: fetchJson as typeof fetch };
}

describe('refreshSkies', () => {
  it("stores each cam's time zone and the sky at its next sunset", async () => {
    const db = testDatabase();
    await syncCatalogue(db, CAMS);
    const { fetchJson, calls } = openMeteo();
    expect(await refreshSkies(db, NOW, fetchJson)).toBe(true);
    expect(calls).toHaveLength(1);
    const rows = db.sqlite
      .prepare('SELECT id, timezone, sky_at, sky_mid, sky_high, sky_score FROM cams ORDER BY id')
      .all();
    expect(rows).toEqual([
      {
        id: 'ibiza',
        timezone: 'Europe/Madrid',
        sky_at: Math.round(nextSunset(NOW - 45 * 60_000, 38.98, 1.3) ?? NaN),
        sky_mid: 40,
        sky_high: 50,
        sky_score: 1,
      },
      {
        id: 'maui',
        timezone: 'Pacific/Honolulu',
        sky_at: Math.round(nextSunset(NOW - 45 * 60_000, 20.93, -156.7) ?? NaN),
        sky_mid: 40,
        sky_high: 50,
        sky_score: 1,
      },
    ]);
  });

  it('waits an hour between refreshes', async () => {
    const db = testDatabase();
    await syncCatalogue(db, CAMS);
    const { fetchJson, calls } = openMeteo();
    await refreshSkies(db, NOW, fetchJson);
    expect(await refreshSkies(db, NOW + 10 * 60_000, fetchJson)).toBe(false);
    expect(await refreshSkies(db, NOW + SKY_REFRESH, fetchJson)).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it('leaves the stored skies alone when Open-Meteo fails, and retries next time', async () => {
    const db = testDatabase();
    await syncCatalogue(db, CAMS);
    const failing = (async () => new Response('busy', { status: 503 })) as typeof fetch;
    await expect(refreshSkies(db, NOW, failing)).rejects.toThrow('HTTP 503');
    const { fetchJson } = openMeteo();
    expect(await refreshSkies(db, NOW + 60_000, fetchJson)).toBe(true);
  });
});
