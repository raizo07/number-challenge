import { test, expect, type Page } from '@playwright/test';

const now = Date.now();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const record = (
  id: string,
  mode: 'practice' | 'chain',
  playedAt: number,
  filled: number,
  won: boolean,
  level: number | null = null,
  reason: 'blocked' | 'resigned' | null = null,
  number: number | null = null,
) => ({
  id,
  runId: id,
  mode,
  playedAt,
  filled,
  won,
  multiplier: 1,
  reward: filled * 0.1,
  failureNumber: number,
  failureLevel: level,
  failureReason: reason,
});

const history = [
  record('p1', 'practice', now - HOUR, 18, true),
  record('p2', 'practice', now - DAY - HOUR, 12, false, 12, 'blocked', 517),
  record('p3', 'practice', now - 2 * DAY - HOUR, 9, false, 9, 'blocked', 700),
  record('p4', 'practice', now - 3 * DAY - HOUR, 8, false, 8, 'resigned'),
  record('c1', 'chain', now - 4 * DAY - HOUR, 12, false, 12, 'blocked', 517),
];

async function seedHistory(page: Page) {
  await page.addInitScript((records) => {
    localStorage.setItem('slotline:runs:v1', JSON.stringify(records));
    localStorage.setItem(
      'slotline:practice:v1',
      JSON.stringify({ runs: 12, wins: 3, bestFilled: 18, totalFilled: 140, streak: 1, bestStreak: 2, xp: 2340 }),
    );
  }, history);
}

test('V1 theme and sound preferences switch and persist', async ({ page }) => {
  await page.goto('/?v=1');
  await expect(page).toHaveTitle(/Slotline/);
  await expect(page.locator('.site-header .logo-number')).toHaveText('SLOTLINE');
  const wordSpacing = await page.locator('.hero-line--sans').evaluate((el) => parseFloat(getComputedStyle(el).wordSpacing));
  expect(wordSpacing).toBeGreaterThan(8);
  await expect(page.locator('.protocol-strip')).not.toContainText('CELO');
  await expect(page.locator('.hero .eyebrow')).not.toContainText('CELO');
  await expect(page.locator('.site-footer')).toContainText('built on Celo');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.locator('.site-header .theme-toggle').click();
  await page.getByRole('menuitemradio', { name: /Light/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'light');

  await page.locator('.site-header .sound-toggle').click();
  const effectsSwitch = page.getByRole('switch', { name: 'Sound effects' });
  await expect(effectsSwitch).toHaveAttribute('aria-checked', 'true');
  await effectsSwitch.click();
  await expect(effectsSwitch).toHaveAttribute('aria-checked', 'false');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('.site-header .sound-toggle').click();
  await expect(page.getByRole('switch', { name: 'Sound effects' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.sound-slider')).toBeDisabled();
  await expect(page.locator('.sound-menu__value')).toHaveText('60%');
});

test('the visual How to Play explainer advances and opens the full rules', async ({ page }) => {
  await page.goto('/?v=1');
  await page.locator('.site-nav button', { hasText: 'How to play' }).click();
  await expect(page.locator('.how-modal')).toBeVisible();
  await expect(page.locator('.explainer__progress')).toHaveText('01 / 05');
  await expect(page.locator('.explainer__copy h3')).toHaveText('You always see two numbers.');
  await expect(page.locator('.explainer__nav').first()).toBeDisabled();

  await page.locator('.explainer__nav--next').click();
  await expect(page.locator('.explainer__progress')).toHaveText('02 / 05');
  await expect(page.locator('.explainer__copy h3')).toHaveText('Low goes left. High goes right.');
  await expect(page.locator('.explain-slot--legal')).toHaveCount(2);
  await expect(page.locator('.explain-slot--blocked')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Rules' }).click();
  await expect(page.locator('.how-rules')).toBeVisible();
  await expect(page.locator('.rule-step')).toHaveCount(6);
  await page.locator('.how-modal .modal-close').click();
});

test('player report shows failure points, streaks and local leaderboard data', async ({ page }) => {
  await seedHistory(page);
  await page.goto('/?v=1');
  await page.locator('.site-nav button', { hasText: 'My stats' }).click();
  await expect(page.locator('.stats-modal')).toBeVisible();
  await expect(page.locator('.stats-card')).toHaveCount(6);
  await expect(page.locator('.streak-card')).toHaveCount(2);
  await expect(page.locator('.failure-bar')).toHaveCount(17);
  await expect(page.locator('.streak-card--daily')).toContainText('DAILY PLAY STREAK');
  await expect(page.locator('.run-row')).toHaveCount(4);
  await page.locator('.stats-modal .modal-close').click();

  await page.locator('.site-nav a[href="#leaderboard"]').click();
  await page.getByRole('tab', { name: /Local bests/ }).click();
  await expect(page.locator('.leaderboard-table--local .leaderboard-row')).toHaveCount(4);
  await page.getByRole('tab', { name: /On-chain top 10/ }).click();
  await expect(page.locator('.leaderboard-empty')).toContainText('waiting for a Celo deployment');
});

test('V1 practice run starts and places a number; mobile menu stays contained', async ({ page }) => {
  await page.goto('/?v=1');
  await page.locator('.hero-actions .btn--yellow').click();
  await expect(page.locator('.game-shell')).toBeVisible();
  await expect(page.locator('.stage-head .micro-label')).toHaveText('SLOTLINE');
  await expect(page.locator('.slot--legal')).toHaveCount(18);
  await page.locator('.slot--legal').first().click();
  await expect(page.locator('.stage-counter')).toContainText('01');
  await expect(page.locator('.slot--filled')).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?v=1');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.locator('.mobile-menu-btn').click();
  await page.locator('.site-nav button', { hasText: 'How to play' }).click();
  await expect(page.locator('.how-modal')).toBeVisible();
});


test('V2 is the default, starts a focused practice run in one click, and V1 is one switch away', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.v2-shell')).toBeVisible();
  await expect(page.locator('.v2-title__top')).toHaveText('LUCK HAS');
  const spacing = await page.locator('.v2-title__top').evaluate((el) => parseFloat(getComputedStyle(el).wordSpacing));
  expect(spacing).toBeGreaterThan(12);
  await expect(page.locator('.v2-step')).toHaveCount(3);
  await expect(page.locator('.v2-main')).not.toContainText('Celo');
  await expect(page.locator('.v2-footer')).toContainText('Built on Celo');
  await expect(page.locator('.site-header')).toHaveCount(0);

  await page.locator('.v2-quiet-btn').click();
  await expect(page.locator('.how-modal')).toBeVisible();
  await page.locator('.how-modal .modal-close').click();

  await page.locator('.v2-cta').click();
  await expect(page.locator('.game-shell--focus')).toBeVisible();
  await expect(page.locator('.first-move-tip--focus')).toContainText('Tap a glowing slot.');
  await expect(page.locator('.game-rail--right')).toBeHidden();
  await expect(page.locator('.game-protocol-bar')).toBeHidden();
  await expect(page.locator('.field-readout')).toBeHidden();
  await expect(page.locator('.slot--legal')).toHaveCount(18);
  await page.locator('.slot--legal').first().click();
  await expect(page.locator('.slot--filled')).toHaveCount(1);
  await page.waitForTimeout(250);
  if (await page.locator('.result-modal').isVisible().catch(() => false)) {
    await page.locator('.result-modal .modal-close').click();
  }

  await page.getByRole('button', { name: 'Leave game' }).click();
  await expect(page.locator('.v2-shell')).toBeVisible();
  await page.locator('.v2-version-btn').click();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page).toHaveURL(/\?v=1$/);
  await page.reload();
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('.v2-shell')).toHaveCount(0);

  await page.locator('.site-footer button', { hasText: 'Simple V2' }).click();
  await expect(page.locator('.v2-shell')).toBeVisible();
  await expect(page).toHaveURL(/\?v=2$/);
});

test('V2 mobile fits the viewport, puts the draw first, and starts without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?v=2');
  await expect(page.locator('.v2-shell')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.locator('.v2-help-icon')).toBeVisible();
  await expect(page.locator('.v2-header__link')).toBeHidden();
  await page.locator('.v2-cta').click();
  await expect(page.locator('.game-shell--focus')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.locator('.slot--legal')).toHaveCount(18);

  const order = await page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().top ?? -1;
    return [top('.game-rail--left .draw-panel'), top('.game-stage'), top('.focus-power-tip')];
  });
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
});
