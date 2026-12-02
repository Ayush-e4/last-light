-- The live cams, synced from data/cams.json. The liveness check keeps `video` and `status`
-- current: when a stream restarts under a new video id, `video` moves on while
-- `catalogue_video` remembers what the catalogue said.
CREATE TABLE cams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  country TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  channel TEXT NOT NULL,
  catalogue_video TEXT NOT NULL,
  video TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (status IN ('unknown', 'live', 'offline', 'blocked')),
  checked_at INTEGER,
  live_at INTEGER,
  failures INTEGER NOT NULL DEFAULT 0
) STRICT;

-- Small key/value facts about the database itself, such as which catalogue it last synced.
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
