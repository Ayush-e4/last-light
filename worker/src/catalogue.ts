/**
 * Keeps the cams table in step with data/cams.json: adds new cams, updates edited ones, drops
 * removed ones. Skips all writes when the catalogue hasn't changed since the last sync.
 */
import type { Cam } from '../../src/cams/catalog';
import type { Database } from './database';

const VERSION_KEY = 'catalogue';

/** A short, stable fingerprint of the catalogue (FNV-1a over its JSON). */
export function fingerprint(cams: readonly Cam[]): string {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(cams)) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Syncs [cams] into [db]. Returns whether anything was written. */
export async function syncCatalogue(db: Database, cams: readonly Cam[]): Promise<boolean> {
  const version = fingerprint(cams);
  const current = await db
    .prepare('SELECT value FROM meta WHERE key = ?1')
    .bind(VERSION_KEY)
    .first<{ value: string }>();
  if (current?.value === version) return false;

  // A new catalogue video id (an edit to cams.json) wins over whatever the checker found;
  // otherwise keep the checker's current video and status.
  const upsert = `
    INSERT INTO cams (id, name, place, country, lat, lon, channel, catalogue_video, video)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
    ON CONFLICT (id) DO UPDATE SET
      name = excluded.name,
      place = excluded.place,
      country = excluded.country,
      lat = excluded.lat,
      lon = excluded.lon,
      channel = excluded.channel,
      video = CASE WHEN cams.catalogue_video = excluded.catalogue_video
        THEN cams.video ELSE excluded.video END,
      status = CASE WHEN cams.catalogue_video = excluded.catalogue_video
        THEN cams.status ELSE 'unknown' END,
      catalogue_video = excluded.catalogue_video`;
  const statements = cams.map((cam) =>
    db
      .prepare(upsert)
      .bind(cam.id, cam.name, cam.place, cam.country, cam.lat, cam.lon, cam.channel, cam.video),
  );
  const ids = JSON.stringify(cams.map((cam) => cam.id));
  statements.push(
    db.prepare('DELETE FROM cams WHERE id NOT IN (SELECT value FROM json_each(?1))').bind(ids),
    db
      .prepare(
        'INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      )
      .bind(VERSION_KEY, version),
  );
  await db.batch(statements);
  return true;
}
