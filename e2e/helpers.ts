import type { Page } from '@playwright/test';

export function journeyJson(opts: { title: string; stages: { name: string; attrs?: [string, string][] }[]; accommodations?: unknown[] }) {
  return JSON.stringify({
    format: 'accesspath.journey', version: 1,
    journey: {
      title: opts.title, organization: 'Test office (fictional)', activityType: 'custom',
      stages: opts.stages.map((s, i) => ({ id: `s${i}`, name: s.name, kind: i === 0 ? 'entry' : 'activity', waitMinutes: 5, walkMeters: 20, attributes: (s.attrs ?? []).map(([requirementId, status]) => ({ requirementId, status })) })),
      accommodations: opts.accommodations ?? [],
    },
  });
}

export async function importJourney(page: Page, json: string) {
  await page.goto('/#/settings');
  await page.locator('input[type=file][accept*="json"]').setInputFiles({ name: 'journey.json', mimeType: 'application/json', buffer: Buffer.from(json) });
}

type Box = { x: number; y: number; width: number; height: number };
export const overlaps = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
