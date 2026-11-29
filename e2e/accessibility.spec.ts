import { expect, test } from '@playwright/test';

function luminance(rgb: string): number {
  const [r, g, b] = rgb.match(/\d+/g)!.map(channel => {
    const value = Number(channel) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

for (const theme of ['light', 'dark']) {
  test(`menu labels and sign-up link are readable in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript(mode => localStorage.setItem('hexGameThemeMode', mode), theme);
    await page.goto('/');
    const labels = page.locator('.wheel-sector text');
    await expect(labels).toHaveCount(6);
    for (const label of await labels.all()) {
      await expect(label).toHaveCSS('fill', 'rgb(255, 255, 255)');
      const outline = luminance(await label.evaluate(el => getComputedStyle(el).stroke));
      expect(1.05 / (outline + .05)).toBeGreaterThanOrEqual(4.5);
    }
    await page.locator('.hex-wheel-online').click();
    await page.getByRole('button', {name: 'Login', exact: true}).click();
    const link = page.getByRole('button', {name: /have an account/});
    const ink = luminance(await link.evaluate(el => getComputedStyle(el).color));
    const panel = page.getByRole('dialog').locator(':scope > div');
    const surface = luminance(await panel.evaluate(el => getComputedStyle(el).backgroundColor));
    expect((Math.max(ink, surface) + .05) / (Math.min(ink, surface) + .05)).toBeGreaterThanOrEqual(4.5);
  });

  test(`clock and player labels are readable in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript(mode => {
      localStorage.setItem('hexGameThemeMode', mode);
      localStorage.setItem('hexPlayer2ControlType', 'human');
      localStorage.setItem('hexGameTimerSettings', JSON.stringify({mode: 'perGame', durationPerGame: 300, incrementSeconds: 5}));
    }, theme);
    await page.goto('/');
    await page.getByRole('button', {name: 'Play', exact: true}).press('Enter');
    await expect(page.locator('.hex-wheel')).toBeHidden();
    const clock = page.getByRole('timer');
    await expect(clock).toBeVisible();
    const background = luminance(await clock.evaluate(e => getComputedStyle(e).backgroundColor));
    const colors = await clock.locator('span').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).color));
    expect(colors.length).toBeGreaterThanOrEqual(4);
    for (const color of colors) {
      const ink = luminance(color);
      expect((Math.max(ink, background) + .05) / (Math.min(ink, background) + .05)).toBeGreaterThanOrEqual(4.5);
    }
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
