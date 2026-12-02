/**
 * The hourly sky refresh: what the clouds will be doing at each cam's next sunset, both above
 * the cam and out along the light path towards the setting sun.
 */
import { destination, LIGHT_PATH_KM } from '../../../src/sky/light';
import { skyScore, type Sky } from '../../../src/sky/score';
import { nextSunset, solarAzimuth } from '../../../src/sun';
import type { Database } from '../database';
import { fetchForecasts, skyAt } from '../../../src/sky/forecast';

const MINUTE = 60_000;
/** Refresh at most this often; forecasts update hourly. */
export const SKY_REFRESH = 55 * MINUTE;
/** A sunset this recent still counts as "the" sunset (the afterglow is still worth watching). */
const RECENT = 45 * MINUTE;
const STAMP_KEY = 'skies';

interface Row {
  id: string;
  lat: number;
  lon: number;
}

interface Plan {
  cam: Row;
  sunset: number | null;
  /** Where to sample the light path; the cam itself when there's no sunset to aim at. */
  path: { lat: number; lon: number };
}

function plan(cam: Row, now: number): Plan {
  const sunset = nextSunset(now - RECENT, cam.lat, cam.lon);
  if (sunset === null) return { cam, sunset, path: cam };
  const towardsSun = solarAzimuth(sunset, cam.lat, cam.lon);
  return { cam, sunset, path: destination(cam.lat, cam.lon, towardsSun, LIGHT_PATH_KM) };
}

/** Refreshes every cam's sunset sky if the last refresh is stale. Returns whether it ran. */
export async function refreshSkies(
  db: Database,
  now: number,
  fetchJson: typeof fetch = fetch,
): Promise<boolean> {
  const stamp = await db
    .prepare('SELECT value FROM meta WHERE key = ?1')
    .bind(STAMP_KEY)
    .first<{ value: string }>();
  if (stamp && now - Number(stamp.value) < SKY_REFRESH) return false;

  const { results: cams } = await db
    .prepare('SELECT id, lat, lon FROM cams ORDER BY id')
    .all<Row>();
  if (cams.length === 0) return false;
  const plans = cams.map((cam) => plan(cam, now));
  // One request: every cam, then every light-path point, in the same order.
  const forecasts = await fetchForecasts([...cams, ...plans.map((p) => p.path)], fetchJson);

  const update = db.prepare(
    `UPDATE cams SET timezone = ?2, sky_at = ?3, sky_low = ?4, sky_mid = ?5, sky_high = ?6,
       sky_rain = ?7, sky_horizon = ?8, sky_score = ?9 WHERE id = ?1`,
  );
  const statements = plans.map(({ cam, sunset }, i) => {
    const here = forecasts[i];
    const path = forecasts[cams.length + i];
    const layers = here && sunset !== null ? skyAt(here, sunset) : null;
    const along = path && sunset !== null ? skyAt(path, sunset) : null;
    const sky: Sky | null = layers && { ...layers, horizon: along?.low ?? 0 };
    return update.bind(
      cam.id,
      here?.timezone ?? null,
      sky && sunset !== null ? Math.round(sunset) : null,
      sky?.low ?? null,
      sky?.mid ?? null,
      sky?.high ?? null,
      sky?.rain ?? null,
      sky?.horizon ?? null,
      sky ? Math.round(skyScore(sky) * 100) / 100 : null,
    );
  });
  statements.push(
    db
      .prepare(
        'INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      )
      .bind(STAMP_KEY, String(now)),
  );
  await db.batch(statements);
  return true;
}
