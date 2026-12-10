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
  await expect(dialog.getByRole('button', { name: 'Apply Settings' })).toHaveCSS('background-color', 'rgb(255, 204, 0)');
  const unavailable = dialog.getByRole('radio', { name: /unavailable/ });
  await expect(unavailable.first()).toBeDisabled();
  await expect(unavailable.first().locator('pattern')).toHaveAttribute('patternTransform', 'rotate(45)');
  const notifications = dialog.getByRole('checkbox', { name: /Enable Online/ });
  await expect(notifications).not.toBeChecked();
  await notifications.click();
  await expect(page.locator('html')).toHaveAttribute('data-asked-for-notifications', 'true');
  await expect(notifications).not.toBeChecked();
  await expect(dialog).not.toContainText('Browser permission');
});

test('placing a stone plays a click with music off and shows Player 2’s direction', async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0.25;
    localStorage.setItem('hexPlayer2ControlType', 'human');
    localStorage.setItem('hexGameMusicEnabledV1', 'false');
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      return originalPlay.call(this).then(() => {
        if (/\/stone[^/]*\.wav$/.test(new URL(this.src).pathname)) {
          document.documentElement.dataset.stonePlayed = 'true';
        }
      });
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.hex-turn-banner[data-side="1"]')).toContainText('Connect left to right');
  await page.getByRole('button', { name: 'Cell R4C4 Empty' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-stone-played', 'true');
  const turn = page.locator('.hex-turn-banner[data-side="2"]');
  await expect(turn.getByText('Player 2')).toBeVisible();
  await expect(turn).toContainText('Connect top to bottom');
  await expect(page.locator('.board-side-ribbon')).toBeVisible();
});

test('touch drags preview the cell under the finger and commit only on release', async ({ page, context, hasTouch }) => {
  test.skip(!hasTouch);
  await page.addInitScript(() => {
    Math.random = () => 0.25;
    localStorage.setItem('hexPlayer2ControlType', 'human');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  const start = page.getByRole('button', { name: 'Cell R4C4 Empty' });
  const target = page.getByRole('button', { name: 'Cell R5C5 Empty' });
  const startBox = (await start.boundingBox())!;
  const targetBox = (await target.boundingBox())!;
  const touchStart = [{ x: startBox.x + startBox.width / 2, y: startBox.y + startBox.height / 2 }];
  const touchTarget = [{ x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 }];
  const input = await context.newCDPSession(page);

  await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchStart });
  await expect(start).toHaveAttribute('data-preview', 'true');
  await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touchTarget });
  await expect(target).toHaveAttribute('data-preview', 'true');
  await expect(start).not.toHaveAttribute('data-preview', 'true');
  await expect(page.getByRole('button', { name: /Cell .* Piece/ })).toHaveCount(0);
  await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('button', { name: 'Cell R5C5 Player 1 Piece' })).toBeVisible();
  await expect(start).toBeVisible();

  await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchStart });
  await expect(start).toHaveAttribute('data-preview', 'true');
  await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 1, y: 1 }] });
  await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('[data-preview]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Cell .* Piece/ })).toHaveCount(1);
});
