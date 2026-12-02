import { expect, test } from '@playwright/test';

test('the home page shows Last Light without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('Last Light');
  await expect(page.getByRole('heading', { level: 1, name: 'Last Light' })).toBeVisible();
  expect(errors).toEqual([]);
});
