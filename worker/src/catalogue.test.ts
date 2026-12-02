import { describe, expect, it } from 'vitest';
import type { Cam } from '../../src/cams/catalog';
import { fingerprint, syncCatalogue } from './catalogue';
import { testDatabase } from './test/sqlite';

const cam = (id: string, video: string, extra: Partial<Cam> = {}): Cam => ({
  id,
  name: `Cam ${id}`,
  place: 'Somewhere',
  country: 'PT',
  lat: 38.6,
  lon: -9.2,
  video,
  channel: 'UC0123456789abcdefghijkl',
  ...extra,
});

function rows(db: ReturnType<typeof testDatabase>) {
  return db.sqlite
    .prepare('SELECT id, name, video, catalogue_video, status FROM cams ORDER BY id')
    .all();
}

describe('syncCatalogue', () => {
  it('inserts the catalogue into an empty database', async () => {
    const db = testDatabase();
    expect(await syncCatalogue(db, [cam('a', 'aaaaaaaaaaa'), cam('b', 'bbbbbbbbbbb')])).toBe(true);
    expect(rows(db)).toEqual([
      {
        id: 'a',
        name: 'Cam a',
        video: 'aaaaaaaaaaa',
        catalogue_video: 'aaaaaaaaaaa',
        status: 'unknown',
      },
      {
        id: 'b',
        name: 'Cam b',
        video: 'bbbbbbbbbbb',
        catalogue_video: 'bbbbbbbbbbb',
        status: 'unknown',
      },
    ]);
  });

  it('writes nothing when the catalogue is unchanged', async () => {
    const db = testDatabase();
    const catalogue = [cam('a', 'aaaaaaaaaaa')];
    await syncCatalogue(db, catalogue);
    expect(await syncCatalogue(db, catalogue)).toBe(false);
  });

  it("keeps the checker's video and status unless the catalogue's video changes", async () => {
    const db = testDatabase();
    await syncCatalogue(db, [cam('a', 'aaaaaaaaaaa')]);
    db.sqlite.exec("UPDATE cams SET video = 'newstream01', status = 'live'");

    await syncCatalogue(db, [cam('a', 'aaaaaaaaaaa', { name: 'Renamed' })]);
    expect(rows(db)).toEqual([
      {
        id: 'a',
        name: 'Renamed',
        video: 'newstream01',
        catalogue_video: 'aaaaaaaaaaa',
        status: 'live',
      },
    ]);

    await syncCatalogue(db, [cam('a', 'edited00000', { name: 'Renamed' })]);
    expect(rows(db)).toEqual([
      {
        id: 'a',
        name: 'Renamed',
        video: 'edited00000',
        catalogue_video: 'edited00000',
        status: 'unknown',
      },
    ]);
  });

  it('drops cams removed from the catalogue', async () => {
    const db = testDatabase();
    await syncCatalogue(db, [cam('a', 'aaaaaaaaaaa'), cam('b', 'bbbbbbbbbbb')]);
    await syncCatalogue(db, [cam('b', 'bbbbbbbbbbb')]);
    expect(rows(db).map((row) => row.id)).toEqual(['b']);
  });
});

describe('fingerprint', () => {
  it('changes when any field changes', () => {
    expect(fingerprint([cam('a', 'aaaaaaaaaaa')])).not.toBe(
      fingerprint([cam('a', 'aaaaaaaaaaa', { lat: 38.7 })]),
    );
    expect(fingerprint([cam('a', 'aaaaaaaaaaa')])).toBe(fingerprint([cam('a', 'aaaaaaaaaaa')]));
  });
});
