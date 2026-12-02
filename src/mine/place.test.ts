import { describe, expect, it } from 'vitest';
import { blur, forecastSunset, locate, searchPlaces } from './place';

const HOUR = 3_600_000;
const LISBON = { name: 'Lisbon', lat: 38.7223, lon: -9.1393, timezone: 'Europe/Lisbon' };
const NOW = Date.UTC(2026, 11, 2, 12);

function hourly(low: number) {
  const hours = Array.from({ length: 72 }, (_, i) => i);
  return {
    timezone: 'Europe/Lisbon',
    hourly: {
      time: hours.map((i) => (Date.UTC(2026, 11, 2) + i * HOUR) / 1000),
      cloud_cover_low: hours.map(() => low),
      cloud_cover_mid: hours.map(() => 40),
      cloud_cover_high: hours.map(() => 50),
      precipitation: hours.map(() => 0),
    },
  };
}

describe('blur', () => {
  it('rounds to a tenth of a degree', () => {
    expect(blur(38.7223)).toBe(38.7);
    expect(blur(-9.1393)).toBe(-9.1);
  });
});

describe('forecastSunset', () => {
  it('asks for your blurred place and its light path, and scores the sky', async () => {
    const urls: string[] = [];
    const fetchJson = (async (url: string) => {
      urls.push(url);
      return Response.json([hourly(0), hourly(0)]);
    }) as typeof fetch;
    const forecast = await forecastSunset({ ...LISBON, timezone: 'Asia/Kolkata' }, NOW, fetchJson);
    expect(forecast?.score).toBeGreaterThan(0.7);
    // The place's own zone wins over the browser's.
    expect(forecast?.timezone).toBe('Europe/Lisbon');
    const params = new URL(urls[0] ?? '').searchParams;
    const [lat, pathLat] = (params.get('latitude') ?? '').split(',').map(Number);
    const [lon, pathLon] = (params.get('longitude') ?? '').split(',').map(Number);
    expect([lat, lon]).toEqual([38.7, -9.1]);
    // December: the light comes from the south-west.
    expect(pathLon).toBeLessThan(-10);
    expect(pathLat).toBeLessThan(38.7);
  });

  it('marks a sunset down when its light path is blocked', async () => {
    const respond = (pathLow: number) =>
      (async () => Response.json([hourly(0), hourly(pathLow)])) as unknown as typeof fetch;
    const clear = (await forecastSunset(LISBON, NOW, respond(0)))?.score ?? 0;
    const blocked = (await forecastSunset(LISBON, NOW, respond(95)))?.score ?? 0;
    expect(blocked).toBeLessThan(clear - 0.3);
  });

  it('has nothing to rate in the polar night', async () => {
    const tromso = { name: 'Tromsø', lat: 69.65, lon: 18.96, timezone: 'Europe/Oslo' };
    const never = (async () => {
      throw new Error('should not ask');
    }) as typeof fetch;
    expect(await forecastSunset(tromso, Date.UTC(2026, 11, 21), never)).toBeNull();
  });
});

describe('searchPlaces', () => {
  it('names places with their region and country, skipping malformed results', async () => {
    const fetchJson = (async () =>
      Response.json({
        results: [
          {
            name: 'Lisbon',
            admin1: 'Lisbon',
            country: 'Portugal',
            latitude: 38.72,
            longitude: -9.13,
            timezone: 'Europe/Lisbon',
          },
          { name: 'Nowhere' },
        ],
      })) as unknown as typeof fetch;
    expect(await searchPlaces(' lisbon ', fetchJson)).toEqual([
      { name: 'Lisbon, Portugal', lat: 38.72, lon: -9.13, timezone: 'Europe/Lisbon' },
    ]);
  });

  it('finds nothing without results, and throws when the service fails', async () => {
    const empty = (async () => Response.json({})) as unknown as typeof fetch;
    expect(await searchPlaces('zzzz', empty)).toEqual([]);
    const down = (async () => new Response('', { status: 503 })) as unknown as typeof fetch;
    await expect(searchPlaces('lisbon', down)).rejects.toThrow('HTTP 503');
  });
});

describe('locate', () => {
  const geolocation = (outcome: 'ok' | 'denied' | 'unavailable') =>
    ({
      getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => {
        if (outcome === 'ok') {
          ok({ coords: { latitude: 51.5, longitude: -0.12 } } as GeolocationPosition);
        } else {
          fail({
            code: outcome === 'denied' ? 1 : 2,
            PERMISSION_DENIED: 1,
          } as GeolocationPositionError);
        }
      },
    }) as unknown as Geolocation;

  it('resolves to where you are', async () => {
    expect(await locate(geolocation('ok'))).toMatchObject({
      name: 'Your location',
      lat: 51.5,
      lon: -0.12,
    });
  });

  it('explains why it can’t', async () => {
    await expect(locate(geolocation('denied'))).rejects.toThrow('Location is off');
    await expect(locate(geolocation('unavailable'))).rejects.toThrow('Couldn’t find');
  });
});
