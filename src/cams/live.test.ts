import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CamState } from './api';
import { CAMS } from './catalog';
import { apiBase, fetchCamStates, mergeLive } from './live';

const state = (id: string, overrides: Partial<CamState> = {}): CamState => ({
  id,
  video: 'zzzzzzzzzzz',
  status: 'live',
  checkedAt: 1,
  liveAt: 1,
  timezone: 'UTC',
  sky: null,
  ...overrides,
});

describe('apiBase', () => {
  it('prefers the configured URL, without a trailing slash', () => {
    expect(apiBase('https://api.example/', 'lastlight.example')).toBe('https://api.example');
  });

  it('falls back to the local worker only when running locally', () => {
    expect(apiBase(undefined, 'localhost')).toBe('http://127.0.0.1:8787');
    expect(apiBase('', '127.0.0.1')).toBe('http://127.0.0.1:8787');
    expect(apiBase(undefined, 'lastlight.example')).toBeNull();
  });
});

describe('mergeLive', () => {
  it('keeps catalogue order and lays the live state over it', () => {
    const [first, second] = CAMS;
    if (!first || !second) throw new Error('catalogue too small');
    const merged = mergeLive(CAMS, [state(second.id, { status: 'offline' }), state('atlantis')]);
    expect(merged.map((cam) => cam.id)).toEqual(CAMS.map((cam) => cam.id));
    expect(merged[0]).toMatchObject({ video: first.video, status: 'unknown', sky: null });
    expect(merged[1]).toMatchObject({ video: 'zzzzzzzzzzz', status: 'offline', timezone: 'UTC' });
  });
});

describe('fetchCamStates', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the parsed states', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ generatedAt: 1, cams: [state('a')] }));
    expect(await fetchCamStates('http://api.test')).toEqual([state('a')]);
  });

  it('throws on an HTTP error or a body that isn’t a cam list', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 502 }));
    await expect(fetchCamStates('http://api.test')).rejects.toThrow('HTTP 502');
    vi.stubGlobal('fetch', async () => Response.json({ hello: 'world' }));
    await expect(fetchCamStates('http://api.test')).rejects.toThrow('cam list');
  });
});
