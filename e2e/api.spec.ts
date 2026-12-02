import { expect, test } from '@playwright/test';
import data from '../data/cams.json' with { type: 'json' };

const API = 'http://127.0.0.1:8787';

test.describe('the API', () => {
  // One browser-free run is enough; the phone project would only repeat it.
  test.skip(({ isMobile }) => isMobile, 'API checks run once, on desktop');

  test('reports every catalogue cam with its stream and status', async ({ request }) => {
    const response = await request.get(`${API}/api/cams`, {
      headers: { Origin: 'http://127.0.0.1:3100' },
    });
    expect(response.ok()).toBe(true);
    expect(response.headers()['access-control-allow-origin']).toBe('http://127.0.0.1:3100');
    const body = (await response.json()) as {
      cams: { id: string; video: string; status: string }[];
    };
    expect(body.cams.map((cam) => cam.id).sort()).toEqual(data.cams.map((cam) => cam.id).sort());
    for (const cam of body.cams) {
      expect(cam.video).toMatch(/^[\w-]{11}$/);
      expect(['unknown', 'live', 'offline', 'blocked']).toContain(cam.status);
    }
  });

  test('runs its scheduled job', async ({ request }) => {
    const response = await request.get(`${API}/__scheduled?cron=*/10+*+*+*+*`);
    expect(response.ok()).toBe(true);
  });
});
