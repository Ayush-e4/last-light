import { expect, test } from '@playwright/test';

test('tapping a cam dot shows where it is and when its golden hour is', async ({ page }) => {
  await page.goto('/');
  const globe = page.getByRole('img', { name: /The Earth/ });
  await expect(globe).toHaveAttribute('data-state', 'ready', { timeout: 15_000 });
  // It glides to the sunset it's following first; wait until it settles before aiming.
  await expect(globe).toHaveAttribute('data-motion', 'still');

  // Hover across the globe until the cursor says there's a dot underneath.
  const spot = await globe.evaluate((canvas) => {
    const box = canvas.getBoundingClientRect();
    for (let y = box.height * 0.2; y < box.height * 0.95; y += 4) {
      for (let x = box.width * 0.05; x < box.width * 0.95; x += 4) {
        const init = { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true };
        canvas.dispatchEvent(new PointerEvent('pointermove', init));
        if (canvas.style.cursor === 'pointer') return { x, y };
      }
    }
    return null;
  });
  if (!spot) throw new Error('no cam dot found on the visible side of the globe');

  await page.mouse.click(spot.x, spot.y);
  const caption = page.getByRole('complementary');
  await expect(caption).toBeVisible();
  await expect(caption.getByRole('heading', { level: 2 })).not.toBeEmpty();
  await expect(caption).toContainText(/Golden hour|Afterglow|No sunset/);
  await expect(caption.getByRole('link', { name: 'Watch live' })).toHaveAttribute(
    'href',
    /youtube\.com\/watch\?v=[\w-]{11}$/,
  );

  await caption.getByRole('button', { name: 'Back to following the sunset' }).click();
  await expect(caption).toContainText('Following the sunset');
  await expect(caption.getByRole('button')).toHaveCount(0);
});

test('opens on a sunset happening now, or the next one to come', async ({ page }) => {
  await page.goto('/');
  const caption = page.getByRole('complementary');
  await expect(caption).toContainText('Following the sunset');
  await expect(caption).toContainText(/Golden hour now|Afterglow|Golden hour in/);
});

test('fills in live state from the API without holding up the page', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const live = page.waitForResponse((response) => response.url().endsWith('/api/cams'));
  await page.goto('/');
  const response = await live;
  expect(response.status()).toBe(200);
  expect(response.headers()['access-control-allow-origin']).toBe('http://127.0.0.1:3100');
  await expect(page.getByRole('img', { name: /The Earth/ })).toHaveAttribute(
    'data-state',
    'ready',
    {
      timeout: 15_000,
    },
  );
  expect(errors).toEqual([]);
});

test('still works when the API is down', async ({ page }) => {
  await page.route('**/api/cams', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('img', { name: /The Earth/ })).toHaveAttribute(
    'data-state',
    'ready',
    {
      timeout: 15_000,
    },
  );
  await expect(page.getByRole('heading', { name: 'Last Light' })).toBeVisible();
});
