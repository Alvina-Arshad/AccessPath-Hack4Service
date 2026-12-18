import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ROUTES: [string, string][] = [
  ['/', '01-overview'], ['/profile', '02-accessibility-profile'], ['/barriers', '03-barrier-analysis'],
  ['/simulator', '04-what-if-simulator'], ['/passport', '05-access-passport'], ['/organization', '06-organization-insights'],
  ['/intake', '07-analyze-instructions'], ['/planner', '08-journey-planner'], ['/settings', '09-settings'], ['/help', '10-help'],
];

for (const [route, shot] of ROUTES) {
  test(`renders ${route} without errors and passes axe`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/#${route}`);
    await expect(page.locator('main h1')).toBeVisible();
    for (const b of await page.getByRole('button', { name: 'Dismiss notification' }).all()) await b.click().catch(() => {});
    await page.screenshot({ path: `docs/screenshots/${shot}.png` });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const v = axe.violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0]?.target.join(' ')}`);
    expect(errors, errors.join('\n')).toEqual([]);
    expect(v, v.join('\n')).toEqual([]);
  });
}

test('intake flow builds a journey and shows barriers', async ({ page }) => {
  await page.goto('/#/intake');
  await page.getByRole('button', { name: /Examination notice/ }).first().click();
  await page.getByRole('button', { name: 'Analyze text' }).click();
  await expect(page.getByText('Questions to ask the provider')).toBeVisible();
  await page.getByRole('button', { name: /Build journey and detect barriers/ }).click();
  await expect(page).toHaveURL(/#\/barriers/);
  await expect(page.locator('main h1')).toBeVisible();
});

for (const width of [320, 390, 768, 1440]) {
  for (const route of ['/', '/barriers', '/simulator', '/passport', '/organization', '/intake', '/planner', '/profile', '/settings', '/help']) {
    test(`no horizontal overflow at ${width}px on ${route}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/#${route}`);
      await expect(page.locator('main h1')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
}
