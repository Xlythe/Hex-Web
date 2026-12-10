import { screenshotPixels } from './screenshotPixels';
import { expect, test } from '@playwright/test';

function luminance(rgb: string): number {
  const [r, g, b] = rgb.match(/\d+/g)!.map(channel => {
    const value = Number(channel) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

for (const theme of ['light', 'dark']) {
  test(`plain white menu labels and sign-up link contrast in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript(mode => localStorage.setItem('hexGameThemeMode', mode), theme);
    await page.goto('/');
    const labels = page.locator('.wheel-sector text');
    await expect(labels).toHaveCount(6);
    for (const label of await labels.all()) {
      await expect(label).toHaveCSS('fill', 'rgb(255, 255, 255)');
      await expect(label).toHaveCSS('stroke', 'none');
    }
    await page.locator('.hex-wheel-online').click();
    await page.getByRole('button', {name: 'Login', exact: true}).click();
    const link = page.getByRole('button', {name: /have an account/});
    const ink = luminance(await link.evaluate(el => getComputedStyle(el).color));
    const panel = page.getByRole('dialog').locator(':scope > div');
    const surface = luminance(await panel.evaluate(el => getComputedStyle(el).backgroundColor));
    expect((Math.max(ink, surface) + .05) / (Math.min(ink, surface) + .05)).toBeGreaterThanOrEqual(4.5);
  });

  test(`clock and player labels are readable in the ${theme} theme`, async ({ page }, testInfo) => {
    await page.addInitScript(mode => {
      localStorage.setItem('hexGameThemeMode', mode);
      localStorage.setItem('hexPlayer2ControlType', 'human');
      localStorage.setItem('hexGameTimerSettings', JSON.stringify({mode: mode === 'light' ? 'perGame' : 'perTurn', durationPerGame: 300, durationPerTurn: 30, incrementSeconds: 5}));
    }, theme);
    await page.goto('/');
    await page.getByRole('button', {name: 'Play', exact: true}).press('Enter');
    await expect(page.locator('.hex-wheel')).toBeHidden();
    const board = page.locator('.hex-board-stage');
    const clock = board.getByRole('timer');
    const activePlayer = board.locator('.hex-turn-name');
    const first = await activePlayer.innerText();
    await expect(clock).toHaveAccessibleName('Time left for ' + first);
    await expect(clock).toHaveText(/^Time left\d+:\d{2}$/);
    await expect(page.getByRole('timer')).toHaveCount(1);
    const ribbon = board.locator('.hex-turn-banner');
    await expect(ribbon.locator('strong')).toHaveCSS('text-align', 'left');
    await expect(activePlayer).toHaveCSS('text-shadow', 'none');
    await expect(clock).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(activePlayer).toHaveCSS('color', 'rgb(255, 255, 255)');
    const box = (await clock.boundingBox())!;
    const stripe = (await ribbon.boundingBox())!;
    // Read the painted ends of the ribbon, including the shading behind each label.
    const leftInset = testInfo.project.name === 'phone-portrait' ? 8 : 2;
    for (const x of [stripe.x + leftInset, stripe.x + stripe.width - 3]) {
      const pixel = await screenshotPixels(page, {x: Math.floor(x), y: Math.floor(stripe.y + stripe.height / 2), width: 1, height: 1});
      expect(1.05 / (luminance(pixel.slice(0, 3).join(' ')) + .05)).toBeGreaterThanOrEqual(4.5);
    }
    expect(box.x).toBeGreaterThan(stripe.x + stripe.width / 2);
    expect(box.y).toBeGreaterThanOrEqual(stripe.y);
    expect(box.y + box.height).toBeLessThanOrEqual(stripe.y + stripe.height);
    await page.getByRole('button', {name: 'Cell R1C1 Empty', exact: true}).click();
    await expect(activePlayer).not.toHaveText(first);
    await expect(clock).toHaveAccessibleName('Time left for ' + await activePlayer.innerText());
    const actions = page.getByRole('group', {name: 'Game actions'});
    const centers = await actions.getByRole('button').evaluateAll(buttons => buttons.map(button => {
      const rect = button.getBoundingClientRect();
      return {x: rect.x, y: rect.y + rect.height / 2};
    }));
    const music = centers[centers.length - 1];
    expect(Math.abs(music.y - centers[0].y)).toBeLessThan(2);
    expect(music.x - centers[0].x).toBeGreaterThan(100);
    await page.getByRole('button', {name: 'Open Help'}).click();
    const rules = page.locator('.game-rules');
    const surface = luminance(await rules.evaluate(el => getComputedStyle(el).backgroundColor));
    const rulesText = await rules.locator('h2, h3, p, li, li > span').evaluateAll(nodes =>
      nodes.map(node => getComputedStyle(node).color));
    expect(rulesText.length).toBeGreaterThan(10);
    for (const color of rulesText) {
      const ink = luminance(color);
      expect((Math.max(ink, surface) + .05) / (Math.min(ink, surface) + .05)).toBeGreaterThanOrEqual(4.5);
    }
    await page.getByRole('button', {name: 'Close help'}).click();
    const settings = page.getByRole('button', {name: 'Open Settings'});
    await settings.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings).toBeFocused();
  });
}
