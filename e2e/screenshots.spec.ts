import { screenshotPixels } from './screenshotPixels';
import { expect, Page, test } from '@playwright/test';

const screenshot = async (page: Page, name: string) => {
  await page.addStyleTag({
    content: `
      html, body { overflow-anchor: none !important; }
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        scroll-behavior: auto !important;
      }
    `,
  });
  await page.evaluate(() => {
    // Reset after disabling animations and scroll anchoring, which can move a
    // short landscape viewport when a dialog or waiting room replaces content.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    document.scrollingElement?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    document.getElementById('root')?.scrollTo(0, 0);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  if ((page.viewportSize()?.height ?? Infinity) <= 500) {
    await expect.poll(() => page.evaluate(() =>
      document.getElementById('root')?.scrollTop ?? -1,
    )).toBe(0);
    await expect.poll(() => page.locator('.hex-game-card').evaluate(card =>
      Math.round(card.getBoundingClientRect().top),
    )).toBeGreaterThanOrEqual(0);
  }
  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(horizontalOverflow).toBeLessThanOrEqual(1);
  await expect(page).toHaveScreenshot(`${name}.png`);
};

const scrollDialogToBottom = async (page: Page) => {
  await page.getByRole('dialog').evaluate(dialog => {
    const scroller = dialog.querySelector('.overflow-y-auto') ?? dialog;
    scroller.scrollTop = scroller.scrollHeight;
  });
};

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Game Settings' })).toBeVisible();
};

const chooseOpponent = async (page: Page, type: 'human') => {
  await openSettings(page);
  const profilesSection = page.getByRole('button', { name: /Player Profiles/ });
  if ((await profilesSection.getAttribute('aria-expanded')) !== 'true') {
    await profilesSection.click();
  }
  await page.locator(`input[name="player2ControlType"][value="${type}"]`).check();
  await page.getByRole('button', { name: 'Apply Settings' }).click();
};

const configureOnlinePlay = async (page: Page) => {
  const exit = page.getByRole('button', { name: 'Exit', exact: true });
  if (await exit.isVisible()) await exit.click();
  await page.getByRole('button', { name: 'Online', exact: true }).click();
  const confirm = page.getByRole('button', { name: 'Play online', exact: true });
  if (await confirm.isVisible()) await confirm.click();
  await expect(
    page.getByRole('heading', { name: 'Online Play Requires Login' }),
  ).toBeVisible();
};

const createAccount = async (page: Page, nickname = 'VisualTester') => {
  await page.getByRole('button', { name: 'Sign Up' }).click();
  await page.getByLabel(/Nickname/).fill(nickname);
  await page.getByLabel(/^Password/).fill('correct horse battery staple');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Sign Up', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Open user profile menu' }),
  ).toBeVisible();
};

test.beforeEach(async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
    Date.now = () => Date.UTC(2026, 0, 15, 12, 0, 0);
    Math.random = () => 0.25;
  });
  await page.goto('/');
  if (/wheel|home menu|main menu/.test(testInfo.title)) return;
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hex' })).toBeAttached();
});

test('local game page', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'phone-landscape') {
    for (const name of ['Exit', 'Restart current game', 'Undo last move']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
  }
  await screenshot(page, 'local-game');
  const viewport = page.viewportSize()!;
  const ribbon = (await page.locator('.hex-turn-banner').boundingBox())!;
  const board = (await page.locator('.hex-board').boundingBox())!;
  const card = (await page.locator('.hex-game-card').boundingBox())!;
  if (testInfo.project.name === 'phone-portrait') {
    expect(ribbon.y + ribbon.height).toBeLessThanOrEqual(board.y);
    await expect(page.getByRole('group', { name: 'Game actions' })).toBeInViewport({ ratio: 1 });
    return;
  }
  const edge = viewport.width > 1024 ? card.x + 1 : 0;
  expect(Math.abs(ribbon.x - edge)).toBeLessThan(1);
  expect(Math.abs(ribbon.x + ribbon.width - (viewport.width - edge))).toBeLessThan(1);
  expect(ribbon.y).toBeGreaterThan(board.y);
  expect(ribbon.y + ribbon.height).toBeLessThan(board.y + board.height);
});

test('local Player 2 turn after the opening move', async ({ page }) => {
  await chooseOpponent(page, 'human');
  await page.getByRole('button', {name: 'Cell R5C5 Empty', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Cell R5C5 Player 1 Piece', exact: true})).toBeVisible();
  await expect(page.locator('.hex-turn-name')).toHaveText('Player 2');
  await expect(page.locator('.hex-turn-banner strong')).toHaveText('Your turn');
  await expect(page.locator('.board-side-ribbon')).toHaveCSS('background-color', 'rgb(75, 165, 226)');
  await page.mouse.move(1, 1);
  await screenshot(page, 'local-player-two-turn');
});

test('Android inspired wheel opens its menu destinations', async ({ page }) => {
  await page.locator('.hex-wheel-help').click();
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /close/i }).first().click();
  await page.locator('.hex-wheel-settings').click();
  await expect(page.getByRole('heading', { name: 'Game Settings' })).toBeVisible();
});

test('wheel edge blends the Online band directly into its shadow', async ({ page }) => {
  const wheel = page.locator('.hex-wheel-art');
  const sector = page.locator('.hex-wheel-online');
  const bandColor = await sector.locator('path[fill]').evaluate(el => getComputedStyle(el).fill);
  const [red, , blue] = bandColor.match(/\d+/g)!.map(Number);

  for (const angle of [0, 17]) {
    await wheel.evaluate((svg, angle) => { svg.style.transform = `rotate(${angle}deg)`; }, angle);
    const clip = await sector.evaluate(el => {
      // Sample the outer slope away from the label, vertices and adjacent colors.
      const point = new DOMPoint(-38, -129.904).matrixTransform((el as SVGGElement).getScreenCTM()!);
      return { x: Math.floor(point.x) - 4, y: Math.floor(point.y) - 4, width: 8, height: 8 };
    });
    const pixels = await screenshotPixels(page, clip);
    const reds = pixels.filter((_, i) => i % 4 === 0);
    // A pale underlayer raises red above the band's red at partially covered pixels.
    expect(Math.max(...reds)).toBeLessThanOrEqual(red + 2);
    expect(reds.some((r, i) => pixels[4 * i + 2] - r > 2 && pixels[4 * i + 2] - r < blue - red - 2)).toBe(true);
  }
});

test('wheel follows a swipe and its labels rotate with it', async ({ page }) => {
  const wheel = page.locator('.hex-wheel');
  const bounds = await wheel.boundingBox();
  expect(bounds).not.toBeNull();
  const centerX = bounds!.x + bounds!.width / 2;
  const centerY = bounds!.y + bounds!.height / 2;
  const radius = bounds!.width * .39;
  const art = wheel.locator('svg');
  const before = await art.evaluate(element => getComputedStyle(element).transform);
  await page.mouse.move(centerX - radius, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX, centerY - radius, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => art.evaluate(element => getComputedStyle(element).transform)).not.toBe(before);
  await expect(page.locator('.hex-wheel-replay')).toHaveAttribute('transform', 'rotate(180)');
  await page.locator('.hex-wheel-help').click();
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
});

test('wheel tolerates finger jitter and shows feedback on the pressed sector', async ({ page }) => {
  const sector = page.locator('.hex-wheel-help');
  const icon = sector.locator('image');
  const bounds = (await icon.boundingBox())!;
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 4, y - 3);
  await expect(sector.locator('.wheel-wedge')).toHaveCSS('fill', 'rgb(219, 222, 221)');
  await expect(page.locator('.hex-wheel-art')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await screenshot(page, 'pressed-wheel');
  await page.mouse.up();
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
});

test('touchscreen wheel opens a section after a small finger movement', async ({ page, context, isMobile }) => {
  test.skip(!isMobile);
  const icon = page.locator('.hex-wheel-help image');
  await icon.scrollIntoViewIfNeeded();
  const box = (await icon.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const input = await context.newCDPSession(page);
  await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 4, y: y + 2 }] });
  await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
});

test('wheel crossing the hub has no half-turn or accidental click', async ({ page }) => {
  const wheel = page.locator('.hex-wheel');
  const box = (await wheel.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2, radius = box.width * .32;
  await page.mouse.move(x - radius, y);
  await page.mouse.down();
  await page.mouse.move(x + radius, y);
  await page.mouse.up();
  await expect(wheel.locator('svg')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('wheel flick carries farther than a paused drag and snaps to a sector', async ({ page }) => {
  const wheel = page.locator('.hex-wheel');
  const box = (await wheel.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2, r = box.width * .3;
  const angle = () => wheel.locator('svg').evaluate(el => Number(el.style.transform.match(/rotate\(([-.\d]+)deg\)/)?.[1]));
  for (const pause of [true, false]) {
    const before = await angle();
    await page.mouse.move(x - r, y);
    await page.mouse.down();
    await page.mouse.move(x, y - r, { steps: 8 });
    if (pause) await page.waitForTimeout(120);
    await page.mouse.up();
    const destination = await angle();
    expect(destination % 60).toBe(0);
    if (pause) expect(Math.abs(destination - before - 90)).toBeLessThanOrEqual(30.01);
    else expect(destination - before).toBeGreaterThan(120);
    await expect.poll(() => wheel.locator('svg').evaluate(el => el.getAnimations().length)).toBe(0);
  }
});

test('a fast reverse wheel fling keeps moving after a second and slows into a face', async ({ page, context }) => {
  const wheel = page.locator('.hex-wheel');
  const box = (await wheel.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2, radius = box.width * .32;
  const input = await context.newCDPSession(page);
  const start = await page.evaluate(() => performance.timeOrigin + performance.now());
  for (const [i, angle] of [0, -.4, -.8, -1.2].entries()) {
    await input.send('Input.dispatchMouseEvent', {
      type: i === 0 ? 'mousePressed' : 'mouseMoved', button: 'left', buttons: 1, clickCount: 1,
      x: x + radius * Math.sin(angle), y: y - radius * Math.cos(angle), timestamp: (start + 32 * i) / 1000,
    });
  }
  await input.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1,
    x: x + radius * Math.sin(-1.2), y: y - radius * Math.cos(-1.2), timestamp: (start + 100) / 1000 });
  const art = wheel.locator('svg');
  await expect.poll(() => art.evaluate(svg => svg.getAnimations().length)).toBe(1);
  const motion = await art.evaluate(svg => {
    const animation = svg.getAnimations()[0];
    animation.pause();
    const duration = Number(animation.effect!.getComputedTiming().duration);
    const angleAt = (ms: number) => {
      animation.currentTime = ms;
      const matrix = new DOMMatrix(getComputedStyle(svg).transform);
      return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
    };
    const turn = (ms: number) => (angleAt(ms + 50) - angleAt(ms) + 540) % 360 - 180;
    const middle = turn(1000), end = turn(duration - 100);
    animation.finish();
    return { middle, end, duration, destination: parseFloat(svg.style.transform.slice(7)) };
  });
  expect(motion.duration).toBeGreaterThan(1500);
  expect(motion.destination).toBeLessThan(-360);
  expect(Math.abs(motion.destination % 60)).toBe(0);
  expect(motion.middle).toBeLessThan(-4);
  expect(motion.end).toBeGreaterThan(motion.middle);
  expect(motion.end).toBeLessThan(0);
});

test('board actions undo, confirm restart and resume after exit', async ({ page }) => {
  const cell = page.getByRole('button', { name: /^Cell R1C1 / });
  const undo = page.getByRole('button', { name: 'Undo last move' });
  const restart = page.getByRole('button', { name: 'Restart current game' });
  const exit = page.getByRole('button', { name: 'Exit', exact: true });
  await cell.click();
  await exit.click();
  await expect(cell).toBeHidden();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(cell).toHaveAccessibleName(/Piece/);
  await undo.click();
  await expect(cell).toHaveAccessibleName(/Empty/);
  await cell.click();
  await restart.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset Game' }).click();
  await expect(cell).toHaveAccessibleName(/Empty/);
});

test('fullscreen stays in the top right corner in both modes', async ({ page }) => {
  for (const name of ['Enter Fullscreen', 'Exit Fullscreen']) {
    const toggle = page.getByRole('button', { name });
    const bounds = (await toggle.boundingBox())!;
    const card = (await page.locator('.hex-game-card').boundingBox())!;
    expect(bounds.y - card.y).toBeLessThanOrEqual(12);
    expect(card.x + card.width - bounds.x - bounds.width).toBeLessThanOrEqual(12);
    await toggle.click();
  }
  await expect(page.getByRole('button', { name: 'Enter Fullscreen' })).toBeVisible();
});

test('help page', async ({ page }) => {
  await page.getByRole('button', { name: 'Open Help' }).click();
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
  await screenshot(page, 'help');
  await scrollDialogToBottom(page);
  await screenshot(page, 'help-bottom');
});

test('settings page', async ({ page }) => {
  await openSettings(page);
  await screenshot(page, 'settings');
  await scrollDialogToBottom(page);
  await screenshot(page, 'settings-bottom');
  const off = page.getByRole('radio', {name: 'Off', exact: true});
  await off.check();
  await off.press('ArrowRight');
  const perTurn = page.getByRole('radio', {name: 'Per Turn', exact: true});
  await expect(perTurn).toBeChecked();
  await expect(perTurn.locator('..')).toHaveCSS('outline-style', 'solid');
  await expect(perTurn).toHaveCSS('opacity', '0');
});

test('new-game confirmation page', async ({ page }) => {
  await page.getByRole('button', { name: 'Cell R1C1 Empty', exact: true }).click();
  await page.getByRole('button', { name: 'Restart current game' }).click();
  await expect(page.getByRole('heading', { name: 'Reset Game?' })).toBeVisible();
  await screenshot(page, 'new-game-confirmation');
});

test('online login-required, login, and signup pages', async ({ page }) => {
  await configureOnlinePlay(page);
  const back = page.getByRole('button', { name: 'Back to main menu' });
  await expect(back).toHaveText('');
  await screenshot(page, 'online-login-required');
  if (page.viewportSize()!.width > 1024) {
    const frame = (await page.locator('.hex-game-card').boundingBox())!;
    const title = (await page.getByRole('heading', {name: 'Hex', exact: true}).boundingBox())!;
    expect(title.y - frame.y).toBeGreaterThanOrEqual(11);
  }
  await back.click();
  await page.locator('.hex-wheel-online').click();
  await expect(page.getByRole('heading', {name: 'Online Play Requires Login'})).toBeVisible();

  await page.getByRole('button', { name: 'Login' }).click();
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await screenshot(page, 'login');
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Sign Up' }).click();
  await expect(
    page.getByRole('heading', { name: 'Create account' }),
  ).toBeVisible();
  await screenshot(page, 'signup');
});

test('profile and online lobby pages', async ({ page }) => {
  await configureOnlinePlay(page);
  await createAccount(page);

  await page.getByRole('button', { name: 'Open user profile menu' }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Profile' })).toBeVisible();
  await screenshot(page, 'profile');
  await page.getByRole('button', { name: 'Close profile' }).click();

  await page.getByRole('button', { name: 'Browse Games' }).click();
  await expect(page.getByRole('heading', { name: 'Game Lobby' })).toBeVisible();
  await screenshot(page, 'online-lobby');
});

test('create-game and waiting-room pages', async ({ page }) => {
  await configureOnlinePlay(page);
  await createAccount(page);

  await page.getByRole('button', { name: 'Create Game' }).click();
  await expect(page.getByRole('heading', { name: 'Create Online Game' })).toBeVisible();
  const size = page.getByLabel('Board Size');
  await expect(size).toHaveCSS('padding-left', '12px');
  await expect(size).toHaveCSS('background-position-x', /12px/);
  await screenshot(page, 'create-online-game');

  await page.getByTestId('submit-create-game-button').click();
  await expect(page.getByText(/Waiting Room: Game created/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Chat' })).toHaveCount(1);
  await screenshot(page, 'waiting-room');
  const boardLabel = page.locator('label[for=boardSize]');
  const colorLabel = page.locator('legend').filter({hasText: 'Your color'});
  await expect(colorLabel).toHaveCSS('font-size', await boardLabel.evaluate(el => getComputedStyle(el).fontSize));
  const picker = (await page.getByRole('radiogroup', {name: 'Color picker'}).boundingBox())!;
  expect((await boardLabel.boundingBox())!.y - picker.y - picker.height).toBeGreaterThanOrEqual(16);

  const selected = page.getByRole('radio', {checked: true});
  await selected.scrollIntoViewIfNeeded();
  const swatch = (await selected.boundingBox())!;
  const width = Math.round(swatch.width);
  const row = await screenshotPixels(page, {x: Math.round(swatch.x), y: Math.floor(swatch.y + swatch.height / 2), width, height: 1});
  const center = Math.floor(width / 2);
  const fill = row.slice(center * 4, center * 4 + 3);
  const outline = fill.map(channel => Math.round(channel * .55));
  const isOutline = (x: number) => outline.every((channel, i) => Math.abs(row[x * 4 + i] - channel) <= 2);
  const edges = Array.from({length: width}, (_, x) => x).filter(isOutline);
  const left = edges.filter(x => x < center).length;
  const right = edges.length - left;
  expect(Math.min(left, right)).toBeGreaterThan(0);
  expect(Math.abs(left - right)).toBeLessThanOrEqual(1); // Subpixel positioning can round a sloping edge.
});

test('online game and chat pages', async ({ page }) => {
  test.setTimeout(75000);
  await configureOnlinePlay(page);
  await createAccount(page);
  await page.getByRole('button', { name: 'Create Game' }).click();
  await page.getByTestId('submit-create-game-button').click();

  await expect(page.getByRole('button', { name: 'Open Chat' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Open Chat' })).toHaveCount(1);
  await page.getByRole('button', {name: 'Ready Up'}).click({timeout: 30000});
  await expect(page.getByRole('button', {name: 'Cell R1C1 Empty'})).toBeVisible({timeout: 30000});
  const tools = page.locator('.game-tools');
  const centers = await tools.locator('button:visible').evaluateAll(buttons =>
    buttons.map(button => { const box = button.getBoundingClientRect(); return box.y + box.height / 2; }));
  expect(centers.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(2);
  await expect(page.locator('.hex-turn-banner')).toHaveCSS('color', 'rgb(255, 255, 255)');
  const clock = page.locator('.hex-board-stage').getByRole('timer');
  await expect(clock).toBeVisible();
  await expect(clock).toHaveText(/^Time left\d+:\d{2}$/);
  await expect(page.locator('.game-footer')).toHaveCount(0);
  await screenshot(page, 'online-game');

  await page.getByRole('button', { name: 'Open Chat' }).click();
  await expect(page.getByRole('heading', { name: 'Game Chat' })).toBeVisible();
  await page.getByLabel('Message your opponent').fill('Good luck!');
  await page.getByRole('button', {name: 'Send message'}).click();
  await expect(page.getByRole('log')).toContainText('Good luck!');
  const sentMessage = page.getByRole('article').filter({hasText: 'Good luck!'});
  await expect(sentMessage.locator('small')).toHaveText('12:00 PM');
  const chat = page.getByRole('dialog', {name: 'Game chat'});
  const checkPanel = async (floating: boolean) => {
    expect(await chat.evaluate(panel => panel.matches(':modal'))).toBe(!floating);
    const bounds = (await chat.boundingBox())!;
    const view = page.viewportSize()!;
    if (floating) {
      expect(bounds.height).toBeLessThan(view.height - 64);
      expect(bounds.x).toBeGreaterThan(view.width / 3);
    } else {
      expect(bounds.height).toBe(view.height);
      expect(bounds.width).toBe(view.width);
    }
  };
  await expect(clock).toBeHidden();
  await checkPanel(page.viewportSize()!.height >= 540 && page.viewportSize()!.width >= 700);
  await screenshot(page, 'game-chat');
  if (page.viewportSize()!.width === 1280) {
    await page.setViewportSize({width: 820, height: 1000});
    const banner = (await page.locator('.hex-turn-banner').boundingBox())!;
    const board = (await page.locator('.hex-board').boundingBox())!;
    expect(banner.y).toBeGreaterThan(board.y);
    expect(banner.y + banner.height).toBeLessThan(board.y + board.height);
    await checkPanel(true);
    await screenshot(page, 'game-chat-tablet');
    await page.setViewportSize({width: 412, height: 915});
    await expect.poll(() => chat.evaluate(panel => panel.matches(':modal'))).toBe(true);
    await checkPanel(false);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', {name: 'Open Chat'})).toBeFocused();
    await expect(clock).toBeVisible();
  }
});

test('main menu opens and closes the board', async ({ page }) => {
  await screenshot(page, 'main-menu');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cell R1C1 Empty' })).toBeVisible();
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await expect(page.locator('.hex-wheel')).toBeVisible();
});

test('all six home menu sectors open their destinations', async ({page}) => {
  for (const [sector, destination] of [
    ['settings', 'Game Settings'], ['online', 'Login'], ['replay', 'Import replay'],
    ['help', 'Game Rules'], ['account', 'Leaderboard'], ['play', 'Cell R1C1 Empty'],
  ]) {
    await page.goto('/');
    await page.locator('.hex-wheel-' + sector).click();
    if (sector === 'play' || sector === 'online' || sector === 'replay') {
      await expect(page.getByRole('button', {name: destination, exact:true})).toBeVisible();
    } else {
      await expect(page.getByRole('heading', {name: destination, exact:true})).toBeVisible();
    }
    if (sector === 'play') await expect(page.getByRole('button', {name:'Open Chat'})).toHaveCount(0);
  }
});

test('home menu wheel hover and records dismissal', async ({page, isMobile}) => {
  const account = page.locator('.hex-wheel-account');
  if (!isMobile) {
    await account.hover();
    await expect(account.locator('.wheel-wedge')).toHaveCSS('fill', 'rgb(200, 214, 223)');
  }
  await account.click();
  const close = page.getByRole('button', {name: 'Close leaderboard'});
  const bounds = (await close.boundingBox())!;
  expect(Math.min(bounds.height, bounds.width)).toBeGreaterThanOrEqual(44);
  await page.getByRole('heading', {name: 'Leaderboard'}).click();
  await expect(close).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(close).toHaveCount(0);
  await account.click();
  await close.click();
  await expect(close).toHaveCount(0);
});

test('tile hover previews a move and paused music has a visible state', async ({page, isMobile}) => {
  const tile = page.getByRole('button', {name: 'Cell R1C1 Empty'});
  if (!isMobile) {
    const face = tile.locator('polygon');
    const idle = await face.evaluate(el => getComputedStyle(el).fill);
    await tile.hover();
    await expect(face).not.toHaveCSS('fill', idle);
  }
  const music = page.locator('.game-music');
  if (await music.getAttribute('aria-pressed') === 'false') await music.click();
  await music.click();
  await expect(music).toHaveText('Music off');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
});

test.describe('two online clients', () => {
  // These named accounts and golden images belong to a fresh local mirror.
  const mirror = process.env.VITE_IGGC_API_BASE_URL;
  test.skip(process.env.VITE_USE_REAL_API !== 'true' || !mirror || !['localhost', '127.0.0.1'].includes(new URL(mirror).hostname));

  test('Player 2 turn from both seats', async ({ page: host, browser, baseURL, viewport, isMobile, hasTouch, deviceScaleFactor }, testInfo) => {
    test.setTimeout(90000);
    const guest = await browser.newPage({baseURL, viewport: viewport ?? undefined, isMobile, hasTouch, deviceScaleFactor});
    const names = testInfo.project.name === 'chrome' ? ['Rowan', 'Sky']
      : testInfo.project.name === 'phone-portrait' ? ['Morgan', 'Alex'] : ['Ash', 'River'];
    try {
      await guest.goto('/');
      await guest.getByRole('button', {name: 'Play', exact: true}).click();
      await Promise.all([configureOnlinePlay(host), configureOnlinePlay(guest)]);
      await Promise.all([createAccount(host, names[0]), createAccount(guest, names[1])]);
      await host.getByRole('button', {name: 'Create Game'}).click();
      await host.getByTestId('is-hidden-checkbox').check();
      await host.getByRole('checkbox', {name: 'Rated game'}).uncheck();
      await host.getByTestId('submit-create-game-button').click();
      await guest.getByRole('button', {name: 'Browse Games'}).click();
      await guest.getByLabel('Room code').fill(await host.getByLabel('Room code').inputValue());
      await guest.getByRole('button', {name: 'Join by code'}).click();
      await host.getByRole('button', {name: 'Ready Up'}).click();
      await guest.getByRole('button', {name: 'Ready Up'}).click();
      await host.getByRole('button', {name: 'Cell R5C5 Empty', exact: true}).click();

      for (const client of [guest, host]) {
        await expect(client.getByRole('button', {name: 'Cell R5C5 Player 1 Piece', exact: true})).toBeVisible();
        await expect(client.locator('.hex-turn-name')).toHaveText(names[1]);
        await expect(client.locator('.board-side-ribbon')).toHaveCSS('background-color', 'rgb(75, 165, 226)');
        await expect(client.getByRole('timer')).toHaveAccessibleName('Time left for ' + names[1]);
        await expect(client.locator('.hex-turn-banner strong')).toHaveText(client === guest ? 'Your turn' : "Opponent's turn");
        if (testInfo.project.name === 'phone-portrait') {
          await expect(client.locator('.hex-turn-banner')).toHaveCSS('border-inline-start-color', 'rgb(75, 165, 226)');
        } else {
          await expect(client.locator('.hex-turn-name')).toHaveCSS('text-align', 'right');
          await expect(client.locator('.board-side-ribbon')).toBeVisible();
        }
        await expect(client.getByText("It's your turn!", {exact: true})).toHaveCount(0);
        await client.mouse.move(1, 1);
        await screenshot(client, client === guest ? 'online-player-two-turn' : 'online-opponent-turn');
        if (testInfo.project.name === 'phone-landscape') {
          await expect(client.getByRole('button', {name: 'Exit', exact: true})).toBeInViewport({ratio: 1});
          const lastCell = await client.getByRole('grid').getByRole('button').last().boundingBox();
          expect(lastCell!.y + lastCell!.height).toBeLessThanOrEqual(client.viewportSize()!.height);
        }
      }
      const reply = guest.getByRole('button', {name: 'Cell R6C5 Empty', exact: true});
      await reply.click();
      await expect(host.getByRole('button', {name: 'Cell R6C5 Player 2 Piece', exact: true})).toBeVisible();
    } finally {
      await guest.close();
    }
  });
});
