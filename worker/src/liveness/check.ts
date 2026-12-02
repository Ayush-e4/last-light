/**
 * The liveness check, run by the cron: re-checks the cams that matter most right now, follows
 * streams that restarted under a new video id, and records what it found.
 */
import { nextGoldenHour } from '../../../src/sun';
import type { CamStatus } from '../cams';
import type { Database } from '../database';
import type { LiveSource } from '../youtube/source';
import { pickReplacement } from './match';

/** Workers allow 50 outbound requests per run; leave room for channel lookups. */
export const CHECKS_PER_RUN = 20;
const MAX_CHANNEL_LOOKUPS = 5;
/** Cams whose golden hour is under way or this close get checked first. */
const SOON = 2 * 60 * 60 * 1000;

interface Row {
  id: string;
  lat: number;
  lon: number;
  channel: string;
  video: string;
  title: string | null;
  checked_at: number | null;
}

export interface CheckSummary {
  checked: number;
  live: number;
  replaced: number;
  offline: number;
}

/** Cams to check this run: golden-hour-soon first, then the longest unchecked. */
export function chooseCams(rows: readonly Row[], now: number, limit: number): Row[] {
  const soon = (row: Row) => {
    const window = nextGoldenHour(now, row.lat, row.lon);
    return window !== null && window.start - now < SOON;
  };
  return rows
    .map((row) => ({ row, soon: soon(row), checked: row.checked_at ?? 0 }))
    .sort((a, b) => Number(b.soon) - Number(a.soon) || a.checked - b.checked)
    .slice(0, limit)
    .map(({ row }) => row);
}

export async function checkLiveness(
  db: Database,
  source: LiveSource,
  now: number,
  limit = CHECKS_PER_RUN,
): Promise<CheckSummary> {
  const { results } = await db
    .prepare('SELECT id, lat, lon, channel, video, title, checked_at FROM cams')
    .all<Row>();
  const perChannel = new Map<string, number>();
  for (const row of results) perChannel.set(row.channel, (perChannel.get(row.channel) ?? 0) + 1);
  const taken = new Set(results.map((row) => row.video));
  const summary: CheckSummary = { checked: 0, live: 0, replaced: 0, offline: 0 };
  let lookups = 0;

  for (const cam of chooseCams(results, now, limit)) {
    const state = await source.video(cam.video);
    summary.checked++;
    if (state.kind === 'unknown') {
      await touch(db, cam.id, now);
      continue;
    }
    if (state.kind === 'live') {
      summary.live++;
      await record(db, cam.id, now, 'live', cam.video, state.title);
      continue;
    }
    if (state.kind === 'blocked') {
      await record(db, cam.id, now, 'blocked', cam.video, state.title);
      continue;
    }
    // Ended or gone: look for the same cam under a new video on its channel.
    const streams = lookups < MAX_CHANNEL_LOOKUPS ? await source.channelStreams(cam.channel) : null;
    lookups++;
    const lastTitle = cam.title ?? (state.kind === 'ended' ? state.title : null);
    const next =
      streams && pickReplacement(streams, lastTitle, taken, perChannel.get(cam.channel) === 1);
    if (next) {
      summary.replaced++;
      summary.live++;
      taken.add(next.video);
      await record(db, cam.id, now, 'live', next.video, next.title);
    } else {
      summary.offline++;
      await record(db, cam.id, now, 'offline', cam.video, cam.title);
    }
  }
  return summary;
}

async function record(
  db: Database,
  id: string,
  now: number,
  status: CamStatus,
  video: string,
  title: string | null,
): Promise<void> {
  const live = status === 'live';
  await db
    .prepare(
      `UPDATE cams SET status = ?2, video = ?3, title = COALESCE(?4, title), checked_at = ?5,
         live_at = CASE WHEN ?6 THEN ?5 ELSE live_at END,
         failures = CASE WHEN ?6 THEN 0 ELSE failures + 1 END
       WHERE id = ?1`,
    )
    .bind(id, status, video, title, now, live ? 1 : 0)
    .run();
}

/** Marks a cam as looked at without changing what we know, so it isn't retried immediately. */
async function touch(db: Database, id: string, now: number): Promise<void> {
  await db.prepare('UPDATE cams SET checked_at = ?2 WHERE id = ?1').bind(id, now).run();
}
