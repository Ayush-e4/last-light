/** Reading the cams' live state for the API. */
import type { Database } from './database';

export type CamStatus = 'unknown' | 'live' | 'offline' | 'blocked';

/** What the site needs on top of the catalogue it already ships: is each cam up, and on which video. */
export interface CamState {
  id: string;
  video: string;
  status: CamStatus;
  /** When the stream was last checked / last seen live, in ms since the epoch. */
  checkedAt: number | null;
  liveAt: number | null;
}

interface Row {
  id: string;
  video: string;
  status: CamStatus;
  checked_at: number | null;
  live_at: number | null;
}

export async function listCamStates(db: Database): Promise<CamState[]> {
  const { results } = await db
    .prepare('SELECT id, video, status, checked_at, live_at FROM cams ORDER BY lon, id')
    .all<Row>();
  return results.map((row) => ({
    id: row.id,
    video: row.video,
    status: row.status,
    checkedAt: row.checked_at,
    liveAt: row.live_at,
  }));
}
