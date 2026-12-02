/**
 * The tests' own `test`: every page gets fakes in place of YouTube's player API and Open-Meteo's
 * forecast and place search, so the suite never depends on, or calls, outside services.
 */
import { readFileSync } from 'node:fs';
import { test as base } from '@playwright/test';

const FAKE_YOUTUBE = readFileSync(new URL('./fake-youtube.js', import.meta.url), 'utf8');
const HOUR = 3_600_000;

/** Three days of hourly forecast from today's midnight: some mid and high cloud, no low. */
function fakeForecast(places: number) {
  const midnight = Math.floor(Date.now() / (24 * HOUR)) * 24 * HOUR;
  const hours = Array.from({ length: 72 }, (_, i) => i);
  const location = {
    timezone: 'Europe/Lisbon',
    hourly: {
      time: hours.map((i) => (midnight + i * HOUR) / 1000),
      cloud_cover_low: hours.map(() => 0),
      cloud_cover_mid: hours.map(() => 40),
      cloud_cover_high: hours.map(() => 50),
      precipitation: hours.map(() => 0),
    },
  };
  return places === 1 ? location : Array.from({ length: places }, () => location);
}

export const LISBON = {
  name: 'Lisbon',
  admin1: 'Lisbon',
  country: 'Portugal',
  latitude: 38.72,
  longitude: -9.13,
  timezone: 'Europe/Lisbon',
};

export const test = base.extend<{ fakeYouTube: void }>({
  fakeYouTube: [
    // On the context, so every page a test opens gets it, not just the first.
    async ({ context }, use) => {
      await context.route('https://www.youtube.com/iframe_api', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: FAKE_YOUTUBE }),
      );
      await context.route('https://api.open-meteo.com/**', (route) => {
        const latitudes = new URL(route.request().url()).searchParams.get('latitude') ?? '';
        return route.fulfill({ json: fakeForecast(latitudes.split(',').length) });
      });
      await context.route('https://geocoding-api.open-meteo.com/**', (route) => {
        const name = new URL(route.request().url()).searchParams.get('name') ?? '';
        return route.fulfill({
          json: name.toLowerCase().startsWith('lis') ? { results: [LISBON] } : {},
        });
      });
      await use();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
