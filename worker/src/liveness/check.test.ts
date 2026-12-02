import { describe, expect, it } from 'vitest';
import type { Cam } from '../../../src/cams/catalog';
import { syncCatalogue } from '../catalogue';
import { testDatabase } from '../test/sqlite';
import type { LiveStream, VideoState } from '../youtube/pages';
import type { LiveSource } from '../youtube/source';
import { checkLiveness, chooseCams } from './check';

const NOW = Date.UTC(2026, 11, 2, 12);
const CHANNEL = 'UC0123456789abcdefghijkl';

const cam = (id: string, video: string, lon: number, channel = CHANNEL): Cam => ({
  id,
  name: id,
  place: 'P',
  country: 'US',
  lat: 20,
  lon,
  video,
  channel,
});

function source(videos: Record<string, VideoState>, channels: Record<string, LiveStream[]> = {}) {
  const calls = { videos: [] as string[], channels: [] as string[] };
  const fake: LiveSource = {
    async video(id) {
      calls.videos.push(id);
      return videos[id] ?? { kind: 'gone' };
    },
    async channelStreams(channel) {
      calls.channels.push(channel);
      return channels[channel] ?? [];
    },
  };
  return { fake, calls };
}

async function setup(cams: Cam[]) {
  const db = testDatabase();
  await syncCatalogue(db, cams);
  const state = () =>
    db.sqlite
      .prepare('SELECT id, video, status, title, failures, live_at FROM cams ORDER BY id')
      .all();
  return { db, state };
}

describe('checkLiveness', () => {
  it('marks live cams live and remembers their titles', async () => {
    const { db, state } = await setup([cam('a', 'aaaaaaaaaaa', 0)]);
    const { fake } = source({ aaaaaaaaaaa: { kind: 'live', title: 'Beach A' } });
    expect(await checkLiveness(db, fake, NOW)).toEqual({
      checked: 1,
      live: 1,
      replaced: 0,
      offline: 0,
    });
    expect(state()).toEqual([
      {
        id: 'a',
        video: 'aaaaaaaaaaa',
        status: 'live',
        title: 'Beach A',
        failures: 0,
        live_at: NOW,
      },
    ]);
  });

  it('follows a restarted stream to its new video', async () => {
    const { db, state } = await setup([cam('a', 'aaaaaaaaaaa', 0)]);
    const { fake } = source(
      { aaaaaaaaaaa: { kind: 'ended', title: 'Sunset Beach A Live Cam' } },
      { [CHANNEL]: [{ video: 'newvideo000', title: 'Sunset Beach A Live Cam 4K' }] },
    );
    const summary = await checkLiveness(db, fake, NOW);
    expect(summary.replaced).toBe(1);
    expect(state()[0]).toMatchObject({
      video: 'newvideo000',
      status: 'live',
      title: 'Sunset Beach A Live Cam 4K',
    });
  });

  it('marks a cam offline when its channel has nothing that matches', async () => {
    const { db, state } = await setup([cam('a', 'aaaaaaaaaaa', 0), cam('b', 'bbbbbbbbbbb', 10)]);
    const { fake } = source(
      { aaaaaaaaaaa: { kind: 'gone' }, bbbbbbbbbbb: { kind: 'live', title: 'B' } },
      { [CHANNEL]: [{ video: 'unrelated00', title: 'Something else entirely' }] },
    );
    await checkLiveness(db, fake, NOW);
    expect(state()[0]).toMatchObject({
      id: 'a',
      video: 'aaaaaaaaaaa',
      status: 'offline',
      failures: 1,
    });
  });

  it('records blocked streams and leaves unknown ones alone', async () => {
    const { db, state } = await setup([cam('a', 'aaaaaaaaaaa', 0), cam('b', 'bbbbbbbbbbb', 10)]);
    const { fake } = source({
      aaaaaaaaaaa: { kind: 'blocked', title: 'A' },
      bbbbbbbbbbb: { kind: 'unknown' },
    });
    await checkLiveness(db, fake, NOW);
    expect(state()).toMatchObject([
      { id: 'a', status: 'blocked' },
      { id: 'b', status: 'unknown', failures: 0 },
    ]);
  });

  it('stays within its request budget', async () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      cam(`c${i}`, `video${String(i).padStart(6, '0')}`, i),
    );
    const { db } = await setup(many);
    const { fake, calls } = source({});
    await checkLiveness(db, fake, NOW, 20);
    expect(calls.videos).toHaveLength(20);
    expect(calls.channels.length).toBeLessThanOrEqual(5);
  });
});

describe('chooseCams', () => {
  it('puts golden-hour-soon cams first, then the longest unchecked', () => {
    // At 12:00 UTC golden hour is near at about 72°E and far away at -120°.
    const rows = [
      {
        id: 'far-fresh',
        lat: 20,
        lon: -120,
        channel: CHANNEL,
        video: 'x',
        title: null,
        checked_at: NOW - 1,
      },
      {
        id: 'far-stale',
        lat: 20,
        lon: -120,
        channel: CHANNEL,
        video: 'y',
        title: null,
        checked_at: null,
      },
      {
        id: 'soon',
        lat: 20,
        lon: 72,
        channel: CHANNEL,
        video: 'z',
        title: null,
        checked_at: NOW - 1,
      },
    ];
    expect(chooseCams(rows, NOW, 3).map((row) => row.id)).toEqual([
      'soon',
      'far-stale',
      'far-fresh',
    ]);
  });
});
