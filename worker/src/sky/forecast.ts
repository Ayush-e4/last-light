/** Cloud forecasts from Open-Meteo: one request for every cam, hourly, three days ahead. */
import type { Layers } from '../../../src/sky/score';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const HOUR = 3_600_000;

export interface Forecast {
  /** IANA time zone of the place, such as "Pacific/Honolulu". */
  timezone: string;
  /** Hour starts, ms since the epoch, with the sky in each hour. */
  times: number[];
  skies: Layers[];
}

interface Hourly {
  time: number[];
  cloud_cover_low: (number | null)[];
  cloud_cover_mid: (number | null)[];
  cloud_cover_high: (number | null)[];
  precipitation: (number | null)[];
}

interface Location {
  timezone: string;
  hourly: Hourly;
}

export function forecastUrl(places: readonly { lat: number; lon: number }[]): string {
  const params = new URLSearchParams({
    latitude: places.map((place) => place.lat.toFixed(3)).join(','),
    longitude: places.map((place) => place.lon.toFixed(3)).join(','),
    hourly: 'cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation',
    forecast_days: '3',
    timeformat: 'unixtime',
    timezone: 'auto',
  });
  return `${ENDPOINT}?${params}`;
}

function toForecast(location: Location): Forecast {
  const { hourly } = location;
  return {
    timezone: location.timezone,
    times: hourly.time.map((seconds) => seconds * 1000),
    skies: hourly.time.map((_, i) => ({
      low: hourly.cloud_cover_low[i] ?? 0,
      mid: hourly.cloud_cover_mid[i] ?? 0,
      high: hourly.cloud_cover_high[i] ?? 0,
      rain: hourly.precipitation[i] ?? 0,
    })),
  };
}

/** Forecasts for [places], in the same order. Throws if Open-Meteo doesn't answer properly. */
export async function fetchForecasts(
  places: readonly { lat: number; lon: number }[],
  fetchJson: typeof fetch = fetch,
): Promise<Forecast[]> {
  const response = await fetchJson(forecastUrl(places));
  if (!response.ok) throw new Error(`Open-Meteo answered HTTP ${response.status}`);
  const body: unknown = await response.json();
  // A single place comes back as an object, several as an array.
  const locations = (Array.isArray(body) ? body : [body]) as Location[];
  if (locations.length !== places.length) {
    throw new Error(
      `Open-Meteo returned ${locations.length} forecasts for ${places.length} places`,
    );
  }
  return locations.map(toForecast);
}

/** The sky at [time], blending the two hours around it, or null outside the forecast. */
export function skyAt(forecast: Forecast, time: number): Layers | null {
  const { times, skies } = forecast;
  const first = times[0];
  if (first === undefined || time < first) return null;
  const position = (time - first) / HOUR;
  const index = Math.floor(position);
  const before = skies[index];
  const after = skies[index + 1] ?? before;
  if (!before || !after) return null;
  const t = position - index;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    low: mix(before.low, after.low),
    mid: mix(before.mid, after.mid),
    high: mix(before.high, after.high),
    rain: mix(before.rain, after.rain),
  };
}
