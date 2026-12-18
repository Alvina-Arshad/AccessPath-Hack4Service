import { test, expect } from '@playwright/test';

// Captures documentation screenshots of the real application (docs/screenshots).
const DIR = 'docs/screenshots';
const clearToasts = async (page: import('@playwright/test').Page) => { for (const b of await page.getByRole('button', { name: 'Dismiss notification' }).all()) await b.click().catch(() => {}); };
test.describe.configure({ mode: 'serial' });

test('showcase screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/intake');
  await page.getByRole('button', { name: 'Examination notice' }).click();
  await page.getByRole('button', { name: 'Analyze text' }).click();
  await clearToasts(page); await page.screenshot({ path: `${DIR}/11-document-extraction-evidence.png` });

  await page.goto('/#/simulator');
  await expect(page.getByTestId('min-summary')).toBeVisible();
  await page.getByTestId('min-summary').scrollIntoViewIfNeeded();
  await clearToasts(page); await page.screenshot({ path: `${DIR}/12-minimum-accommodation-result.png` });
  await page.getByRole('button', { name: 'Apply this combination' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await clearToasts(page); await page.screenshot({ path: `${DIR}/13-before-after-comparison.png` });

  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try Interactive Demo' }).click();
  await page.getByRole('button', { name: 'Start demo' }).click();
  for (let i = 0; i < 3; i++) await page.getByTestId('demo-tour').getByRole('button', { name: 'Next' }).click();
  await clearToasts(page); await page.screenshot({ path: `${DIR}/14-guided-demo.png` });
  await page.getByRole('button', { name: 'Exit demo and restore my data' }).click();
  await clearToasts(page);
  await expect(page.getByRole('button', { name: 'Dismiss notification' })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/');
  await clearToasts(page); await page.screenshot({ path: `${DIR}/15-mobile-overview.png`, fullPage: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'High contrast' }).check();
  await page.goto('/#/simulator');
  await clearToasts(page); await page.screenshot({ path: `${DIR}/16-high-contrast-simulator.png` });
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'Light' }).check();
});
