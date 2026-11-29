import { expect, test } from '@playwright/test';

test('rules link opens the rules and can be dismissed back to the game', async ({ page }) => {
  await page.goto('/rules');
  const rules = page.getByRole('dialog', { name: 'Game Rules' });
  await expect(rules).toBeVisible();
  await rules.getByRole('button', { name: 'Close help' }).click();
  await expect(rules).toBeHidden();
});

test('publishes a JSON association for the Android game', async ({ request }) => {
  const response = await request.get('/.well-known/assetlinks.json', { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/json');
  const [statement] = await response.json();
  expect(statement.target.package_name).toBe('com.sam.hex');
  expect(statement.relation).toContain('delegate_permission/common.handle_all_urls');
});
