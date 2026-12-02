import { nextSunset } from '../src/sun/events';
import { expect, test } from './fixtures';

test('finds your sunset from your location', async ({ context, page }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 51.5, longitude: -0.12 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Your sunset' }).click();
  const panel = page.getByRole('region', { name: 'Your sunset' });
  await panel.getByRole('button', { name: 'Use my location' }).click();
  await expect(panel.getByRole('heading', { name: 'Your location' })).toBeVisible();
  await expect(panel).toContainText(/Golden hour now|Afterglow|Golden hour in/);
  await expect(panel).toContainText(/Sun(set at| set at) \d{1,2}:\d{2} [ap]m/);
  await expect(panel).toContainText('Sky forecast: vivid');
  // In the place's own time (the fake forecast says Lisbon's zone), not the test machine's.
  const sunset = nextSunset(Date.now() - 45 * 60_000, 51.5, -0.12) ?? 0;
  const expected = new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Europe/Lisbon',
  })
    .format(sunset)
    .toLowerCase();
  await expect(panel).toContainText(expected);
});

test('lets you search for a place when location is off', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Your sunset' }).click();
  const panel = page.getByRole('region', { name: 'Your sunset' });
  await panel.getByRole('button', { name: 'Use my location' }).click();
  await expect(panel.getByRole('alert')).toContainText('Search for a place instead');

  await panel.getByLabel('Or find a place').fill('Atlantis');
  await panel.getByRole('button', { name: 'Search' }).click();
  await expect(panel.getByRole('alert')).toContainText('Couldn’t find “Atlantis”');

  await panel.getByLabel('Or find a place').fill('Lisbon');
  await panel.getByRole('button', { name: 'Search' }).click();
  await panel.getByRole('button', { name: 'Lisbon, Portugal' }).click();
  await expect(panel.getByRole('heading', { name: 'Lisbon, Portugal' })).toBeVisible();
  await expect(panel).toContainText('Sky forecast');

  await panel.getByRole('button', { name: 'Change place' }).click();
  await expect(panel.getByRole('button', { name: 'Use my location' })).toBeVisible();
});
