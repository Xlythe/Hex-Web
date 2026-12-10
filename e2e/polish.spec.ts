import { expect, test } from '@playwright/test';

test('the wheel leaves vertical scrolling and pull-to-refresh to the browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hex-wheel')).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  await expect(page.locator('html')).toHaveCSS('overscroll-behavior-y', 'auto');
  await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden');
  await expect(page.locator('#root')).toHaveCSS('overflow-y', 'visible');
});

test('backing out of online signup preserves the local opponent', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hexPlayer2ControlType', 'human');
    localStorage.setItem('hexAiDifficulty', 'medium');
    Math.random = () => 0.25;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Online', exact: true }).click();
  await page.getByRole('button', { name: 'Sign Up', exact: true }).click();
  const signup = page.getByRole('dialog', { name: 'Create account' });
  await expect(signup.locator('input')).toHaveCount(2);
  await signup.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Back to main menu' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: /Cell .* Piece/ })).toHaveCount(0);
  await expect(page.locator('.hex-turn-name')).toHaveText('Player 1');
  expect(await page.evaluate(() => [localStorage.getItem('hexPlayer2ControlType'), localStorage.getItem('hexAiDifficulty')]))
    .toEqual(['human', 'medium']);
});

test('fullscreen keeps the board, turn and game actions together', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hexPlayer2ControlType', 'human');
    Math.random = () => 0.25;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Enter Fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Exit Fullscreen' })).toBeVisible();
  await expect(page.locator('.hex-turn-name')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Game actions' })).toBeVisible();
  await page.getByRole('button', { name: 'Cell R1C1 Empty' }).click();
  await expect(page.getByRole('button', { name: 'Undo last move' })).toBeEnabled();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('settings show three AI levels and a denied notification preference stays off', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hexAiDifficulty', 'tree');
    localStorage.setItem('hexGameChatNotificationsEnabledV1', 'true');
    Object.defineProperty(window, 'Notification', { value: {
      permission: 'denied',
      requestPermission: async () => {
        document.documentElement.dataset.askedForNotifications = 'true';
        return 'denied';
      }
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Game Settings' });
  for (const section of ['Player Profiles', 'Appearance']) {
    const button = dialog.getByRole('button', { name: section });
    if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
  }
  await expect(dialog.locator('input[name="aiDifficulty"]')).toHaveCount(3);
  await expect(dialog.getByRole('radio', { name: 'hard', exact: true })).toBeChecked();
  const notifications = dialog.getByRole('checkbox', { name: /Enable Online/ });
  await expect(notifications).not.toBeChecked();
  await notifications.click();
  await expect(page.locator('html')).toHaveAttribute('data-asked-for-notifications', 'true');
  await expect(notifications).not.toBeChecked();
  await expect(dialog).not.toContainText('Browser permission');
});
