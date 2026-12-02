import { expect, test } from './fixtures';

declare global {
  interface Window {
    fakeYouTube: { failFirst: boolean; requested: string[]; unmuted: number };
  }
}

const watchedVideo = async (page: import('@playwright/test').Page) => {
  const href = await page
    .getByRole('complementary')
    .getByRole('link', { name: 'Watch live' })
    .getAttribute('href');
  return href?.split('v=')[1] ?? '';
};

test('plays the sunset it is following', async ({ page }) => {
  await page.goto('/');
  const player = page.getByRole('region', { name: 'Live sunset video' });
  await expect(player).toHaveAttribute('data-status', 'playing');
  const video = await watchedVideo(page);
  await expect(player.locator(`[data-fake-video="${video}"]`)).toHaveCount(1);
});

test('skips a stream that will not play and follows the next best sunset', async ({ page }) => {
  await page.addInitScript(() => {
    window.fakeYouTube = { failFirst: true, requested: [], unmuted: 0 };
  });
  await page.goto('/');
  const player = page.getByRole('region', { name: 'Live sunset video' });
  await expect(player).toHaveAttribute('data-status', 'playing');
  const requested = await page.evaluate(() => window.fakeYouTube.requested);
  expect(requested.length).toBeGreaterThanOrEqual(2);
  const [first, playing] = [requested[0], requested.at(-1)];
  expect(playing).not.toBe(first);
  expect(await watchedVideo(page)).toBe(playing);
});

test('turns the sound on for every stream with one tap', async ({ page }) => {
  await page.goto('/');
  const player = page.getByRole('region', { name: 'Live sunset video' });
  await player.getByRole('button', { name: 'Sound on' }).click();
  await expect(player.getByRole('button', { name: 'Sound off' })).toBeVisible();
  expect(await page.evaluate(() => window.fakeYouTube.unmuted)).toBeGreaterThan(0);
});
