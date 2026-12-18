import { describe, expect, it } from 'vitest';
import { exportJourneyJson, parseJourneyJson, sanitizeProfile, validateJourneyImport } from '../validation';
import { DEMO_SCENARIOS } from '../scenarios';

describe('scenario import validation', () => {
  it('round-trips every demo scenario through export and import', () => {
    for (const j of DEMO_SCENARIOS) {
      const r = parseJourneyJson(exportJourneyJson(j));
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.journey.stages).toHaveLength(j.stages.length);
        expect(r.journey.accommodations).toHaveLength(j.accommodations.length);
        expect(r.journey.origin).toBe('imported');
      }
    }
  });

  it('rejects malformed JSON with a useful message', () => {
    const r = parseJourneyJson('{ not json');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/not valid JSON/);
  });

  it('rejects unknown stage kinds, requirements and references', () => {
    const r = validateJourneyImport({
      title: 'Bad',
      stages: [{ id: 's1', name: 'One', kind: 'teleport', attributes: [{ requirementId: 'flying', status: 'confirmed' }] }],
      accommodations: [{ id: 'a1', label: 'X', stageIds: ['nope'], resolves: [], availability: 'maybe' }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join('\n')).toMatch(/stages\[0\]\.kind/);
      expect(r.errors.join('\n')).toMatch(/requirementId/);
      expect(r.errors.join('\n')).toMatch(/unknown id "nope"/);
      expect(r.errors.join('\n')).toMatch(/availability/);
    }
  });

  it('rejects dependency cycles, duplicate ids and empty journeys', () => {
    expect(validateJourneyImport({ title: 'x', stages: [] }).ok).toBe(false);
    const dup = validateJourneyImport({ title: 'x', stages: [{ id: 'a', name: 'A', kind: 'entry' }, { id: 'a', name: 'B', kind: 'exit' }] });
    expect(dup.ok).toBe(false);
    const cycle = validateJourneyImport({
      title: 'x',
      stages: [{ id: 'a', name: 'A', kind: 'entry' }],
      accommodations: [
        { id: 'p', label: 'P', stageIds: ['a'], resolves: [], availability: 'available', dependsOn: ['q'] },
        { id: 'q', label: 'Q', stageIds: ['a'], resolves: [], availability: 'available', dependsOn: ['p'] },
      ],
    });
    expect(cycle.ok).toBe(false);
  });

  it('drops unknown fields and never keeps executable content', () => {
    const r = validateJourneyImport({ title: 'x', onload: 'alert(1)', stages: [{ id: 'a', name: '<img src=x onerror=alert(1)>', kind: 'entry', script: 'evil()' }] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Object.keys(r.journey)).not.toContain('onload');
      expect(Object.keys(r.journey.stages[0])).not.toContain('script');
      // Text is kept as inert text; React renders it escaped.
      expect(typeof r.journey.stages[0].name).toBe('string');
    }
  });

  it('rejects oversized files and unsupported versions', () => {
    expect(parseJourneyJson('x'.repeat(600 * 1024)).ok).toBe(false);
    expect(validateJourneyImport({ format: 'accesspath.journey', version: 99, journey: {} }).ok).toBe(false);
  });

  it('sanitizes stored profiles and rejects corrupted ones', () => {
    expect(sanitizeProfile(null)).toBeNull();
    expect(sanitizeProfile({ preferences: 'x' })).toBeNull();
    const p = sanitizeProfile({ preferences: { step_free_access: 'essential', bogus: 'essential', seating: 'sometimes' }, limits: { maxWaitMinutes: -5, maxWalkMeters: 300 } })!;
    expect(p.preferences).toEqual({ step_free_access: 'essential' });
    expect(p.limits).toEqual({ maxWaitMinutes: null, maxWalkMeters: 300 });
  });
});
