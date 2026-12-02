/** Reading the cams' live state for the API. */
import type { Database } from './database';

import type { CamState, CamStatus, SunsetSky } from '../../src/cams/api';

export type { CamState, CamStatus, SunsetSky };

interface Row {
  id: string;
  video: string;
  status: CamStatus;
  checked_at: number | null;
  live_at: number | null;
  timezone: string | null;
  sky_at: number | null;
  sky_low: number | null;
  sky_mid: number | null;
  sky_high: number | null;
  sky_rain: number | null;
  sky_horizon: number | null;
  sky_score: number | null;
}

function sky(row: Row): SunsetSky | null {
  if (row.sky_at === null || row.sky_score === null) return null;
  return {
    at: row.sky_at,
    score: row.sky_score,
    low: row.sky_low ?? 0,
    mid: row.sky_mid ?? 0,
    high: row.sky_high ?? 0,
    rain: row.sky_rain ?? 0,
    horizon: row.sky_horizon ?? 0,
  };
}

export async function listCamStates(db: Database): Promise<CamState[]> {
  const { results } = await db
    .prepare(
      `SELECT id, video, status, checked_at, live_at, timezone,
         sky_at, sky_low, sky_mid, sky_high, sky_rain, sky_horizon, sky_score
       FROM cams ORDER BY lon, id`,
    )
    .all<Row>();
  return results.map((row) => ({
    id: row.id,
    video: row.video,
    status: row.status,
    checkedAt: row.checked_at,
    liveAt: row.live_at,
    timezone: row.timezone,
    sky: sky(row),
  }));
}
