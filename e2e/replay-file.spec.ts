import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test('import, export, reopen and play an Android replay', async ({ page }) => {
  const source = resolve('testdata/android-game.rhex');
  await page.goto('/');
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await page.getByLabel('Import replay').setInputFiles(source);
  const replay = page.getByRole('button', { name: /Replay game from/ });
  await expect(replay).toContainText('Alice Wins');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export replay' }).click();
  const path = await (await download).path();
  expect(await readFile(path!, 'utf8')).toBe(await readFile(source, 'utf8'));
  await page.reload();
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await replay.click();
  await expect(page.getByRole('button', { name: /Stop Replay/ }).first()).toBeVisible();
});

test('a played win highlights only the minimum chain and exports the same finish', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hexGameLastBoardSize', '3');
    localStorage.setItem('hexPlayer2ControlType', 'human');
  });
  await page.goto('/');
  if (!await page.getByRole('button', { name: 'Cell R1C1 Empty' }).isVisible())
    await page.getByRole('button', { name: 'Play', exact: true }).click();
  // A3, A1, C1, B1, C2, A2, B3. C1 belongs to Red but is outside the shortest chain.
  for (const cell of ['R3C1', 'R1C1', 'R1C3', 'R1C2', 'R2C3', 'R2C1', 'R3C2'])
    await page.getByRole('button', { name: 'Cell ' + cell + ' Empty' }).click();
  for (const cell of ['R3C1', 'R3C2', 'R2C3'])
    await expect(page.getByRole('button', { name: 'Cell ' + cell + ' Player 1 Piece' })).toHaveCSS('opacity', '1');
  await expect(page.getByRole('button', { name: 'Cell R1C3 Player 1 Piece' })).toHaveCSS('opacity', '0.7');
  await expect(page.getByLabel('Import replay')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export replay' }).click();
  const file = await download;
  const replay = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(replay.result).toEqual({ winner: 1, reason: 'connection' });
  expect(replay.moveList.moveList).toHaveLength(7);
});

test('dropping an Android replay on the home screen plays the first stone', async ({page}) => {
  await page.goto('/');
  const transfer = await page.evaluateHandle(text => {
    const data = new DataTransfer();
    data.items.add(new File([text], 'match.rhex'));
    return data;
  }, await readFile(resolve('testdata/android-game.rhex'), 'utf8'));
  await page.dispatchEvent('.hex-app-shell', 'drop', {dataTransfer: transfer});
  await expect(page.getByRole('button', {name: /Cell .* Player 1 Piece/}).first()).toBeVisible();
  await expect(page.getByRole('button', {name: 'Open Chat'})).toHaveCount(0);
});

test('swap changes each player’s edges and preserves the opening stone on screen', async ({page}, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem('hexGameLastBoardSize', '3');
    localStorage.setItem('hexPlayer2ControlType', 'human');
    localStorage.setItem('hexGameSwapRuleEnabled', 'false');
  });
  await page.goto('/');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  const tile = (cell: string, owner: string) =>
    page.getByRole('button', {name: 'Cell ' + cell + ' ' + owner});
  const banner = page.locator('.hex-turn-banner');
  const portrait = testInfo.project.name === 'phone-portrait';
  const ribbon = portrait ? banner : page.locator('.hex-turn-banner[data-side="1"], .board-side-ribbon:visible');
  const colorProperty = portrait ? 'border-inline-start-color' : 'background-color';
  const starter = await banner.locator('span').innerText();
  const firstColor = await ribbon.evaluate((el, property) => getComputedStyle(el).getPropertyValue(property), colorProperty);
  await tile('R1C2', 'Empty').click();
  const secondColor = await ribbon.evaluate((el, property) => getComputedStyle(el).getPropertyValue(property), colorProperty);
  const responder = await banner.locator('span').innerText();
  await tile('R1C2', 'Player 1 Piece').click();
  await expect(banner).toContainText(starter);
  await expect(ribbon).toHaveCSS(colorProperty, secondColor);
  await expect(tile('R1C2', 'Player 1 Piece').locator('polygon')).toHaveCSS('fill', firstColor);
  for (const cell of ['R1C1', 'R2C2', 'R2C1', 'R3C3', 'R3C1']) {
    await tile(cell, 'Empty').click();
    if (cell === 'R1C1') {
      await expect(banner).toContainText(responder);
      await expect(ribbon).toHaveCSS(colorProperty, firstColor);
      await expect(tile(cell, 'Player 2 Piece').locator('polygon')).toHaveCSS('fill', secondColor);
    }
  }
  await expect(page.getByText(starter + ' Wins!', {exact: false})).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Export replay'}).click();
  const replay = JSON.parse(await readFile((await (await download).path())!, 'utf8'));
  expect(replay.moveList.moveList[1].swap).toBe(true);
});
