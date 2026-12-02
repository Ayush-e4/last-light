import { describe, expect, it } from 'vitest';
import { CAMS } from '../../src/cams/catalog';
import { parseOrigins } from './http';
import { route, type Deps } from './router';
import { testDatabase } from './test/sqlite';

const SITE = 'http://localhost:3000';

function deps(): Deps {
  return {
    db: testDatabase(),
    catalogue: CAMS,
    cors: { origins: parseOrigins(SITE) },
    now: () => 1234,
    audience: async () => new Response('room', { status: 200 }),
  };
}

const get = (path: string, origin?: string) =>
  new Request(`http://api.test${path}`, origin ? { headers: { Origin: origin } } : {});

describe('GET /api/cams', () => {
  it('lists every cam with its video and status, west to east', async () => {
    const response = await route(get('/api/cams'), deps());
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('max-age=60');
    const body = (await response.json()) as {
      generatedAt: number;
      cams: { id: string; video: string; status: string }[];
    };
    expect(body.generatedAt).toBe(1234);
    expect(body.cams.map((cam) => cam.id)).toEqual(CAMS.map((cam) => cam.id));
    expect(body.cams[0]).toEqual({
      id: CAMS[0]?.id,
      video: CAMS[0]?.video,
      status: 'unknown',
      checkedAt: null,
      liveAt: null,
      timezone: null,
      sky: null,
    });
  });
});

describe('CORS', () => {
  it('allows the site and no one else', async () => {
    const d = deps();
    const allowed = await route(get('/api/health', SITE), d);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    const other = await route(get('/api/health', 'https://evil.example'), d);
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers preflights', async () => {
    const response = await route(
      new Request('http://api.test/api/cams', { method: 'OPTIONS', headers: { Origin: SITE } }),
      deps(),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('GET');
  });
});

describe('errors', () => {
  it('404s unknown paths and 405s writes', async () => {
    expect((await route(get('/api/nope'), deps())).status).toBe(404);
    expect(
      (await route(new Request('http://api.test/api/cams', { method: 'POST' }), deps())).status,
    ).toBe(405);
  });

  it('turns a database failure into a 500 without leaking details', async () => {
    const broken: Deps = {
      ...deps(),
      db: {
        prepare: () => {
          throw new Error('disk on fire');
        },
        batch: async () => [],
      },
    };
    const original = console.error;
    console.error = () => {};
    const response = await route(get('/api/cams'), broken);
    console.error = original;
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'internal error' });
  });
});

describe('GET /api/live', () => {
  const upgrade = (origin?: string) =>
    new Request('http://api.test/api/live', {
      headers: { Upgrade: 'websocket', ...(origin ? { Origin: origin } : {}) },
    });

  it('hands WebSocket upgrades from the site to the audience room', async () => {
    const response = await route(upgrade(SITE), deps());
    expect(await response.text()).toBe('room');
  });

  it('refuses other origins and plain requests', async () => {
    expect((await route(upgrade('https://evil.example'), deps())).status).toBe(403);
    expect((await route(upgrade(), deps())).status).toBe(403);
    expect((await route(get('/api/live', SITE), deps())).status).toBe(426);
  });
});
