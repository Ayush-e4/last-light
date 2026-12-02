/** The hourly sky refresh: what the clouds will be doing at each cam's next sunset. */
import { nextSunset } from '../../../src/sun';
import { skyScore } from '../../../src/sky/score';
import type { Database } from '../database';
import { fetchForecasts, skyAt } from './forecast';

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
  const forecasts = await fetchForecasts(cams, fetchJson);

  const update = db.prepare(
    `UPDATE cams SET timezone = ?2, sky_at = ?3, sky_low = ?4, sky_mid = ?5, sky_high = ?6,
       sky_rain = ?7, sky_score = ?8 WHERE id = ?1`,
  );
  const statements = cams.map((cam, i) => {
    const forecast = forecasts[i];
    const sunset = nextSunset(now - RECENT, cam.lat, cam.lon);
    const sky = forecast && sunset !== null ? skyAt(forecast, sunset) : null;
    return update.bind(
      cam.id,
      forecast?.timezone ?? null,
      sky && sunset !== null ? Math.round(sunset) : null,
      sky?.low ?? null,
      sky?.mid ?? null,
      sky?.high ?? null,
      sky?.rain ?? null,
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
