/**
 * Your sunset: where you are (from the browser, or a city you search for), and the sky
 * forecast at your next sunset. Your position never leaves the browser except, rounded to about
 * 10 km, in the forecast request to Open-Meteo.
 */
import { fetchForecasts, skyAt } from '@/sky/forecast';
import { destination, LIGHT_PATH_KM } from '@/sky/light';
import { skyScore } from '@/sky/score';
import { nextSunset, solarAzimuth } from '@/sun';

export interface Place {
  /** "Your location", or the city's name and region. */
  name: string;
  lat: number;
  lon: number;
  /** IANA time zone, for showing times as the place's clock reads them. */
  timezone: string;
}

/** A sunset this recent is still "your sunset" (its afterglow may be going on). */
const RECENT = 45 * 60_000;

/** Rounds to a tenth of a degree (about 11 km), plenty for a cloud forecast. */
export function blur(degrees: number): number {
  return Math.round(degrees * 10) / 10;
}

export interface SunsetForecast {
  /** 0 (grey) to 1 (vivid). */
  score: number;
  /** The place's own time zone, from the forecast (the browser's may be somewhere else). */
  timezone: string;
}

/** The sky at the place's next sunset, or null if there's no sunset to rate. */
export async function forecastSunset(
  place: Place,
  now: number,
  fetchJson: typeof fetch = fetch,
): Promise<SunsetForecast | null> {
  const sunset = nextSunset(now - RECENT, place.lat, place.lon);
  if (sunset === null) return null;
  const here = { lat: blur(place.lat), lon: blur(place.lon) };
  const towardsSun = solarAzimuth(sunset, here.lat, here.lon);
  const path = destination(here.lat, here.lon, towardsSun, LIGHT_PATH_KM);
  const [atPlace, onPath] = await fetchForecasts(
    [here, { lat: blur(path.lat), lon: blur(path.lon) }],
    fetchJson,
  );
  const layers = atPlace && skyAt(atPlace, sunset);
  if (!layers) return null;
  const along = onPath && skyAt(onPath, sunset);
  return {
    score: skyScore({ ...layers, horizon: along?.low ?? 0 }),
    timezone: atPlace.timezone || place.timezone,
  };
}

const GEOCODER = 'https://geocoding-api.open-meteo.com/v1/search';

interface Result {
  name?: unknown;
  admin1?: unknown;
  country?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  timezone?: unknown;
}

/** Up to five places matching [query], best first. Throws if the search service fails. */
export async function searchPlaces(
  query: string,
  fetchJson: typeof fetch = fetch,
): Promise<Place[]> {
  const params = new URLSearchParams({ name: query.trim(), count: '5', language: 'en' });
  const response = await fetchJson(`${GEOCODER}?${params}`);
  if (!response.ok) throw new Error(`Place search answered HTTP ${response.status}`);
  const body = (await response.json()) as { results?: unknown };
  const results = Array.isArray(body.results) ? (body.results as Result[]) : [];
  return results.flatMap((result) => {
    const { name, admin1, country, latitude, longitude, timezone } = result;
    if (typeof name !== 'string' || typeof latitude !== 'number' || typeof longitude !== 'number') {
      return [];
    }
    const region = [admin1, country].filter((part) => typeof part === 'string' && part !== name);
    return [
      {
        name: [name, ...region].join(', '),
        lat: latitude,
        lon: longitude,
        timezone: typeof timezone === 'string' ? timezone : 'UTC',
      },
    ];
  });
}

/** Asks the browser where you are. Rejects with a message fit to show if it can't say. */
export function locate(
  geolocation: Geolocation | undefined = navigator.geolocation,
): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error('This browser can’t share your location. Search for a place instead.'));
      return;
    }
    geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          name: 'Your location',
          lat: coords.latitude,
          lon: coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? 'Location is off for this site. Search for a place instead.'
              : 'Couldn’t find your location. Search for a place instead.',
          ),
        ),
      { maximumAge: 10 * 60_000, timeout: 15_000 },
    );
  });
}
