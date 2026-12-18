import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { importJourney, journeyJson } from './helpers';

test.beforeEach(async ({ page }) => { await page.goto('/#/'); await page.evaluate(() => localStorage.clear()); await page.reload(); });

test('primary workflow: intake → evidence → profile → barriers → optimizer → simulation → passport', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/intake');
  await page.getByRole('button', { name: 'Examination notice' }).click();
  await page.getByRole('button', { name: 'Analyze text' }).click();
  const findings = page.getByRole('button', { name: /^Sentence \d+:/ });
  expect(await findings.count()).toBeGreaterThan(3);
  await expect(page.getByText('Questions to ask the provider')).toBeVisible();
  // Reject one finding during review.
  await page.getByRole('checkbox', { name: 'Include this finding' }).first().uncheck();
  await page.getByRole('button', { name: /Build journey and detect barriers/ }).click();
  await expect(page).toHaveURL(/#\/barriers/);

  await page.goto('/#/profile');
  await page.getByRole('button', { name: /Sensory-friendly/ }).click();
  await page.getByRole('button', { name: /Combined/ }).click();
  await page.getByRole('button', { name: 'Save Profile' }).isDisabled();
  await page.getByRole('button', { name: 'Analyze Current Journey' }).click();
  await expect(page).toHaveURL(/#\/barriers/);
  await expect(page.getByText(/critical failure/i).first()).toBeVisible();

  await page.goto('/#/simulator');
  const summary = page.getByTestId('min-summary');
  await expect(summary).toContainText('Essential conflicts');
  await page.getByRole('button', { name: 'Apply this combination' }).click();
  await expect(page.getByText('Minimum combination applied to the simulation.').first()).toBeVisible();
  await page.getByText('Optimization details').click();
  await expect(page.getByText(/Method: (exhaustive|greedy)/)).toBeVisible();

  await page.goto('/#/passport');
  const copy = page.getByRole('button', { name: 'Copy as Text' });
  await expect(copy).toBeDisabled();
  await page.getByRole('checkbox', { name: /I have reviewed this passport/ }).check();
  await copy.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('ACCESS PASSPORT');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON' }).click()]);
  const json = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
  expect(json.format).toBe('accesspath.passport');
  expect(json.essential.length).toBeGreaterThan(0);
});

test('custom scenario creation in the planner', async ({ page }) => {
  await page.goto('/#/planner');
  await page.getByRole('button', { name: /Custom activity/ }).click();
  await page.getByLabel('Title').fill('My custom visit');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Analyze', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My custom visit' })).toBeVisible();
  await page.getByRole('button', { name: 'Save and open barrier analysis' }).click();
  await expect(page).toHaveURL(/#\/barriers/);
  await page.reload();
  await expect(page.locator('option', { hasText: 'My custom visit' }).first()).toBeAttached();
});

test('unavailable accommodations are excluded and dependencies auto-enable', async ({ page }) => {
  const acc = (id: string, label: string, availability: string, dependsOn: string[] = [], stageIds = ['s0']) => ({ id, label, description: '', stageIds, resolves: ['step_free_access'], availability, timeCostMinutes: 5, effort: 'low', costUnits: 2, dependsOn, source: 'test' });
  await importJourney(page, journeyJson({ title: 'Deps', stages: [{ name: 'Entrance', attrs: [['step_free_access', 'unavailable']] }], accommodations: [
    acc('booking', 'Book assistance', 'available', [], []),
    acc('ramp', 'Portable ramp', 'available', ['booking']),
    acc('lift', 'Goods lift', 'unavailable'),
  ] }));
  await page.goto('/#/simulator');
  await expect(page.getByText('Excluded', { exact: true })).toBeVisible();
  await expect(page.locator('main')).toContainText('Goods lift');
  await page.getByRole('switch', { name: 'Portable ramp' }).click();
  await expect(page.getByRole('switch', { name: 'Book assistance' })).toBeChecked();
});

test('unknown essential evidence means verification required', async ({ page }) => {
  await importJourney(page, journeyJson({ title: 'Unknown entrance', stages: [{ name: 'Entrance' }] }));
  await expect(page.getByText('Imported "Unknown entrance".').first()).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Verification required').first()).toBeVisible();
});

test('impossible optimization reports unresolved essential conflicts', async ({ page }) => {
  await importJourney(page, journeyJson({ title: 'Stairs only', stages: [{ name: 'Entrance', attrs: [['step_free_access', 'unavailable']] }] }));
  await page.goto('/#/simulator');
  await expect(page.getByText(/cannot be resolved with the accommodations offered/)).toBeVisible();
  await expect(page.getByText('Ask the provider:')).toBeVisible();
});

test('invalid imports show an accessible error', async ({ page }) => {
  await importJourney(page, '{"journey": {"title": "", "stages": "nope"}}');
  await expect(page.getByRole('alert')).toContainText('could not be imported');
});

test('organization simulation recalculates and exports CSV', async ({ page }) => {
  await page.goto('/#/organization');
  const kpi = page.getByText(/^\d+ → \d+$/).first();
  const before = await kpi.textContent();
  await page.getByRole('button', { name: 'Apply optimized set' }).click();
  await expect(kpi).not.toHaveText(before!);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  expect(readFileSync((await dl.path())!, 'utf8')).toContain('"Improvement","Synthetic profiles affected"');
});

test('settings persist across reload and reset demonstration works', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'High contrast' }).check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
  await page.getByRole('button', { name: 'Reset demonstration' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByText('Demonstration restored. Display settings kept.').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
});

test('guided demo walks all seven steps and restores user data on exit', async ({ page }) => {
  await importJourney(page, journeyJson({ title: 'My own journey', stages: [{ name: 'Entrance' }] }));
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try Interactive Demo' }).click();
  await page.getByRole('button', { name: 'Start demo' }).click();
  const tour = page.getByTestId('demo-tour');
  for (let i = 1; i <= 7; i++) {
    await expect(tour).toContainText(`Step ${i} of 7`);
    if (i === 3) await expect(page.getByRole('button', { name: /^Sentence \d+:/ }).first()).toBeVisible();
    if (i === 5) await expect(page.getByTestId('min-summary')).toBeVisible();
    if (i < 7) await tour.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page).toHaveURL(/#\/passport/);
  await tour.getByRole('button', { name: 'Back' }).click();
  await expect(tour).toContainText('Step 6 of 7');
  await tour.getByRole('button', { name: 'Exit demo and restore my data' }).click();
  await expect(tour).toBeHidden();
  await expect(page.getByRole('combobox').filter({ hasText: 'My own journey' }).first()).toBeVisible();
});

test('keyboard: skip link and simulator switches are operable', async ({ page }) => {
  await page.goto('/#/simulator');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  const sw = page.getByRole('switch', { name: /Quiet waiting room/ });
  await sw.focus();
  await page.keyboard.press('Space');
  await expect(sw).toBeChecked();
});
