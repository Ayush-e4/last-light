import { expect, test } from './fixtures';

test('shows how many people are watching, live', async ({ context }) => {
  // Two visitors following the same sunset see each other in the count.
  const first = await context.newPage();
  const second = await context.newPage();
  for (const page of [first, second]) await page.goto('/');
  for (const page of [first, second]) {
    await expect(page.getByText(/watching sunsets now/)).toBeVisible();
    await expect(page.getByRole('complementary')).toContainText(/(?<!\d)([2-9]|\d{2,}) watching/);
  }
  await second.close();
  await first.close();
});
