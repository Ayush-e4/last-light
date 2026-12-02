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

  test('counts who is watching, live', async ({ page }) => {
    // From the page, so the browser sends the site's Origin as it will in production.
    await page.goto('/');
    const cam = data.cams[0]?.id ?? '';
    const heard = await page.evaluate(
      async ({ url, cam }) => {
        type Audience = { type: string; total: number; cams: Record<string, number> };
        const open = () =>
          new Promise<WebSocket>((resolve, reject) => {
            const socket = new WebSocket(url);
            socket.onopen = () => resolve(socket);
            socket.onerror = () => reject(new Error('no connection'));
          });
        const [watcher, browser] = await Promise.all([open(), open()]);
        const counted = new Promise<Audience>((resolve) => {
          browser.onmessage = (event: MessageEvent<string>) => {
            const message = JSON.parse(event.data) as Audience;
            if (message.cams[cam] === 1) resolve(message);
          };
        });
        watcher.send(JSON.stringify({ type: 'watch', cam }));
        const message = await counted;
        watcher.close();
        browser.close();
        return message;
      },
      { url: `${API.replace('http', 'ws')}/api/live`, cam },
    );
    expect(heard.type).toBe('audience');
    expect(heard.total).toBeGreaterThanOrEqual(2);
  });

  test('runs its scheduled job', async ({ request }) => {
    const response = await request.get(`${API}/__scheduled?cron=*/10+*+*+*+*`);
    expect(response.ok()).toBe(true);
  });
});
