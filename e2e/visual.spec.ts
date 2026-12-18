import { test, expect } from '@playwright/test';
import { importJourney, journeyJson, overlaps } from './helpers';

const LONG = journeyJson({
  title: 'Long stage names',
  stages: [
    { name: 'Arrival at the north campus visitor car park and walk to the reception building', attrs: [['step_free_access', 'confirmed']] },
    { name: 'Registration and identity verification at the main examinations office counter', attrs: [['seating', 'unavailable']] },
    { name: 'Short' },
  ],
});

for (const [w, h] of [[1440, 900], [1366, 768], [1280, 800], [768, 1000], [390, 844]] as const) {
  test(`stage rows never overlap at ${w}px (long names)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await importJourney(page, LONG);
    await page.goto('/#/');
    const rows = page.locator('[data-testid=stage-bars] .stage-row');
    await expect(rows).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const r = rows.nth(i);
      const boxes = await Promise.all(['.stage-label', '.stage-bar', '.stage-pct', '.stage-status'].map((s) => r.locator(s).boundingBox()));
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) expect(overlaps(boxes[a]!, boxes[b]!), `row ${i} parts ${a}/${b} overlap`).toBe(false);
      const rowBox = (await r.boundingBox())!;
      for (const bx of boxes) expect(bx!.x + bx!.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
      // Full stage name is visible (wraps, not truncated).
      const label = r.locator('.stage-label');
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
  });
}

test('sidebar branding stays inside the sidebar (expanded and collapsed)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/');
  const aside = page.locator('aside').first();
  const brand = aside.locator('.brand-text');
  const a = (await aside.boundingBox())!;
  const b = (await brand.boundingBox())!;
  expect(b.x + b.width).toBeLessThanOrEqual(a.x + a.width);
  expect(await brand.evaluate((el) => Array.from(el.querySelectorAll('span')).every((s) => s.scrollWidth <= s.clientWidth + 1))).toBe(true);
  await expect(brand).toContainText('Accessibility Journey Intelligence');
  await page.getByRole('button', { name: /collapse/i }).first().click();
  const a2 = (await aside.boundingBox())!;
  expect(a2.width).toBeLessThan(100);
  const logo = (await aside.getByRole('link', { name: 'AccessPath home' }).boundingBox())!;
  expect(logo.x + logo.width).toBeLessThanOrEqual(a2.x + a2.width);
});

test('info tooltips anchor to their trigger, stay in the viewport and dismiss', async ({ page }) => {
  for (const w of [1440, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#/');
    const triggers = page.getByRole('button', { name: /^About / });
    const n = await triggers.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const t = triggers.nth(i);
      await t.scrollIntoViewIfNeeded();
      await t.hover();
      const id = await t.getAttribute('aria-describedby');
      const tip = page.locator(`[id="${id}"]`);
      await expect(tip, `width ${w} trigger ${i}`).toBeVisible();
      const tb = (await t.boundingBox())!;
      const pb = (await tip.boundingBox())!;
      expect(pb.y).toBeGreaterThanOrEqual(tb.y + tb.height - 1);
      expect(pb.y - (tb.y + tb.height)).toBeLessThan(16);
      expect(pb.x).toBeGreaterThanOrEqual(0);
      expect(pb.x + pb.width).toBeLessThanOrEqual(w);
      await page.mouse.move(0, 0);
      await expect(tip).toBeHidden();
    }
    const first = triggers.first();
    await page.keyboard.press('Escape');
    await first.evaluate((el) => (el as HTMLElement).blur());
    await first.focus();
    const tip = page.locator(`[id="${await first.getAttribute('aria-describedby')}"]`);
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
  }
});

test('no chart hover tooltip is left floating on Barrier Analysis', async ({ page }) => {
  await page.goto('/#/barriers');
  await page.locator('.recharts-wrapper').first().hover();
  await expect(page.locator('.recharts-tooltip-wrapper')).toHaveCount(0);
});

test('high contrast, 150% text and reduced motion render without overflow', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'High contrast' }).check();
  await page.getByRole('radio', { name: '150%' }).check();
  await page.getByRole('switch', { name: 'Reduce motion' }).click();
  for (const route of ['/', '/simulator', '/barriers']) {
    await page.goto(`/#${route}`);
    await expect(page.locator('main h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
});
