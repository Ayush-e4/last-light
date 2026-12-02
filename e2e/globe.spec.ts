import { expect, test } from '@playwright/test';

test('the globe draws, loads the Earth and turns without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  const globe = page.getByRole('img', { name: /The Earth/ });
  await expect(globe).toHaveAttribute('data-state', 'ready', { timeout: 15_000 });

  const box = await globe.boundingBox();
  if (!box) throw new Error('globe has no box');
  await page.mouse.move(box.width / 2, box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.width / 2 + 120, box.height / 2, { steps: 6 });
  await page.mouse.up();
  await globe.focus();
  await page.keyboard.press('ArrowLeft');

  expect(errors).toEqual([]);
});

test('the Earth imagery is cached for good', async ({ request }) => {
  const response = await request.get('/earth/v1/day-2048.avif');
  expect(response.ok()).toBe(true);
  expect(response.headers()['cache-control']).toContain('immutable');
  expect(response.headers()['content-type']).toBe('image/avif');
});
