import { describe, expect, it } from 'vitest';
import { fetchForecasts, forecastUrl, skyAt, type Forecast } from './forecast';

const HOUR = 3_600_000;
const START = Date.UTC(2026, 11, 2);

function location(timezone: string, lows: number[]) {
  return {
    timezone,
    hourly: {
      time: lows.map((_, i) => (START + i * HOUR) / 1000),
      cloud_cover_low: lows,
      cloud_cover_mid: lows.map(() => 10),
      cloud_cover_high: lows.map(() => null),
      precipitation: lows.map(() => 0),
    },
  };
}

const respond =
  (body: unknown, status = 200) =>
  async () =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('forecastUrl', () => {
  it('asks for every place in one request', () => {
    const url = new URL(
      forecastUrl([
        { lat: 20.9271, lon: -156.6951 },
        { lat: 38.98, lon: 1.3 },
      ]),
    );
    expect(url.searchParams.get('latitude')).toBe('20.927,38.980');
    expect(url.searchParams.get('longitude')).toBe('-156.695,1.300');
    expect(url.searchParams.get('timezone')).toBe('auto');
  });
});

describe('fetchForecasts', () => {
  it('reads several places, filling gaps in the data with zero', async () => {
    const forecasts = await fetchForecasts(
      [
        { lat: 0, lon: 0 },
        { lat: 1, lon: 1 },
      ],
      respond([location('Europe/Madrid', [10, 20]), location('Pacific/Honolulu', [30, 40])]),
    );
    expect(forecasts.map((forecast) => forecast.timezone)).toEqual([
      'Europe/Madrid',
      'Pacific/Honolulu',
    ]);
    expect(forecasts[1]?.skies[0]).toEqual({ low: 30, mid: 10, high: 0, rain: 0 });
    expect(forecasts[0]?.times[1]).toBe(START + HOUR);
  });

  it('reads a single place, which comes back as an object', async () => {
    const forecasts = await fetchForecasts([{ lat: 0, lon: 0 }], respond(location('UTC', [5])));
    expect(forecasts).toHaveLength(1);
  });

  it('throws on errors and mismatched answers', async () => {
    await expect(fetchForecasts([{ lat: 0, lon: 0 }], respond({}, 429))).rejects.toThrow(
      'HTTP 429',
    );
    await expect(
      fetchForecasts(
        [
          { lat: 0, lon: 0 },
          { lat: 1, lon: 1 },
        ],
        respond([location('UTC', [5])]),
      ),
    ).rejects.toThrow('1 forecasts for 2 places');
  });
});

describe('skyAt', () => {
  const forecast: Forecast = {
    timezone: 'UTC',
    times: [START, START + HOUR],
    skies: [
      { low: 0, mid: 0, high: 0, rain: 0 },
      { low: 100, mid: 50, high: 20, rain: 1 },
    ],
  };

  it('blends the hours around the time', () => {
    expect(skyAt(forecast, START + HOUR / 4)).toEqual({ low: 25, mid: 12.5, high: 5, rain: 0.25 });
  });

  it('holds the last hour and gives up outside the forecast', () => {
    expect(skyAt(forecast, START + HOUR + 1000)?.low).toBe(100);
    expect(skyAt(forecast, START - 1)).toBeNull();
    expect(skyAt(forecast, START + 5 * HOUR)).toBeNull();
  });
});
