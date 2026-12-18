import { test, expect, type Page } from '@playwright/test';

// Final Devpost screenshots of the real app at 1440×960 (docs/screenshots/final).
const DIR = 'docs/screenshots/final';
const W = 1440, H = 960;
async function shot(page: Page, name: string) {
  for (const b of await page.locator('button[aria-label="Dismiss notification"]').all()) await b.click().catch(() => {});
  await expect(page.locator('button[aria-label="Dismiss notification"]')).toHaveCount(0);
  await page.mouse.move(W - 2, H - 2);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

test('final submission screenshots', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: W, height: H });
  await page.goto('/#/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await shot(page, '01-overview');

  await page.goto('/#/simulator');
  await page.getByRole('button', { name: 'Apply this combination' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '02-what-if-simulator-optimized');

  await page.getByTestId('min-summary').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 230));
  await shot(page, '03-minimum-accommodation-optimizer');

  await page.goto('/#/intake');
  await page.getByRole('button', { name: 'Examination notice' }).click();
  await page.getByRole('button', { name: 'Analyze text' }).click();
  await shot(page, '04-analyze-instructions-evidence');

  await page.goto('/#/barriers');
  await shot(page, '05-barrier-analysis');
  await page.goto('/#/profile');
  await shot(page, '06-accessibility-profile');
  await page.goto('/#/passport');
  await page.getByLabel('Display name (optional)').fill('Alex');
  await page.getByRole('checkbox', { name: /I have reviewed this passport/ }).check();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '07-access-passport');
  await page.goto('/#/organization');
  await page.getByRole('button', { name: 'Apply optimized set' }).click();
  await shot(page, '08-organization-insights');
  await page.goto('/#/planner');
  await page.getByRole('button', { name: /University examination/ }).click();
  await shot(page, '09-journey-planner');

  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try Interactive Demo' }).click();
  await page.getByRole('button', { name: 'Start demo' }).click();
  for (let i = 0; i < 3; i++) await page.getByTestId('demo-tour').getByRole('button', { name: 'Next' }).click();
  await page.waitForTimeout(200);
  await shot(page, '10-guided-demo');
  await page.getByRole('button', { name: 'Exit demo and restore my data' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/');
  await shot(page, '11-mobile-overview');
  await page.goto('/#/simulator');
  await shot(page, '11b-mobile-simulator');

  await page.setViewportSize({ width: W, height: H });
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'High contrast' }).check();
  await page.goto('/#/');
  await shot(page, '12-high-contrast-overview');
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'Light' }).check();
});
