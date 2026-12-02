/**
 * The tests' own `test`: every page gets the fake YouTube player API in place of the real one,
 * so the suite never depends on, or calls, YouTube.
 */
import { readFileSync } from 'node:fs';
import { test as base } from '@playwright/test';

const FAKE_YOUTUBE = readFileSync(new URL('./fake-youtube.js', import.meta.url), 'utf8');

export const test = base.extend<{ fakeYouTube: void }>({
  fakeYouTube: [
    // On the context, so every page a test opens gets it, not just the first.
    async ({ context }, use) => {
      await context.route('https://www.youtube.com/iframe_api', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: FAKE_YOUTUBE }),
      );
      await use();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
