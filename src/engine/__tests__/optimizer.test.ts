import { describe, expect, it } from 'vitest';
import { analyzeJourney } from '../accessibilityEngine';
import { buildJourneyGraph, optimizeJourney } from '../journeyOptimizer';
import { minimumAccommodations } from '../minimumAccommodation';
import { analyzeOrganization } from '../organization';
import { DEFAULT_PROFILE, SYNTHETIC_PROFILES } from '../requirements';
import { EXAM_SCENARIO, ADMIN_SCENARIO } from '../scenarios';
import { miniAcc, miniJourney, miniProfile, miniStage } from '../benchmark/cases';

describe('journey optimizer (layered DAG + dynamic programming)', () => {
  it('improves the demonstration journey', () => {
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(o.method).toBe('dynamic-programming');
    expect(o.original.counts.blocking).toBe(4);
    expect(o.recommended.analysis.counts.blocking).toBe(0);
    expect(o.compatibilityAfter!).toBeGreaterThan(o.compatibilityBefore!);
    expect(o.graph.layers).toBe(EXAM_SCENARIO.stages.length);
    expect(o.explanation.length).toBeGreaterThan(2);
  });

  it('never removes or relaxes essential requirements', () => {
    const before = JSON.stringify(DEFAULT_PROFILE);
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(JSON.stringify(DEFAULT_PROFILE)).toBe(before);
    expect(o.recommended.analysis.activeRequirementCount).toBe(o.original.activeRequirementCount);
    const essentialChecks = (a: typeof o.original) => a.stages.flatMap((s) => s.checks.filter((c) => c.importance === 'essential').map((c) => `${s.stageId}:${c.requirementId}`)).sort();
    expect(essentialChecks(o.recommended.analysis)).toEqual(essentialChecks(o.original));
  });

  it('keeps unverified essentials visible instead of reporting them as solved', () => {
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(o.recommended.analysis.status).toBe('verification');
    expect(o.recommended.conditional).toBe(true);
    expect(o.remainingBlockers.every((b) => b.type === 'unverified_essential')).toBe(true);
  });

  it('respects accommodation dependencies', () => {
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    const ids = new Set(o.recommended.accommodationIds);
    expect(ids.has('ex-seated-registration')).toBe(true);
    expect(ids.has('ex-acc-request')).toBe(true);
    for (const id of ids) {
      const acc = EXAM_SCENARIO.accommodations.find((a) => a.id === id)!;
      for (const d of acc.dependsOn) expect(ids.has(d)).toBe(true);
    }
  });

  it('never selects unavailable accommodations', () => {
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(o.recommended.accommodationIds).not.toContain('ex-drop-off');
    for (const alt of o.alternatives) {
      for (const id of alt.accommodationIds) expect(EXAM_SCENARIO.accommodations.find((a) => a.id === id)!.availability).not.toBe('unavailable');
    }
    const g = buildJourneyGraph(ADMIN_SCENARIO, SYNTHETIC_PROFILES[2]);
    expect(g.candidates.map((c) => c.id)).not.toContain('pa-quiet-area');
  });

  it('chooses lexicographically: fewer blockers beats less time', () => {
    const j = miniJourney(
      [miniStage('a', 'entry', [['step_free_access', 'unavailable']])],
      [miniAcc('slow', ['a'], ['step_free_access'], 'available', { timeCostMinutes: 30 })],
    );
    const o = optimizeJourney(j, miniProfile({ step_free_access: 'essential' }));
    expect(o.recommended.accommodationIds).toEqual(['slow']);
    expect(o.additionalMinutes).toBe(30);
  });

  it('offers alternatives so the user keeps control', () => {
    const o = optimizeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(o.alternatives.length).toBeGreaterThan(0);
    for (let i = 1; i < o.alternatives.length; i++) expect(o.alternatives[i].rank).toBeGreaterThan(o.alternatives[i - 1].rank);
  });
});

describe('minimum accommodation optimizer', () => {
  it('finds the smallest set that resolves essential conflicts', () => {
    const m = minimumAccommodations(EXAM_SCENARIO, [DEFAULT_PROFILE], { strategy: 'min_interventions' });
    expect(m.method).toBe('exhaustive');
    expect(m.recommended.unmetEssential).toBe(0);
    expect(m.recommended.interventions).toBe(5);
    expect(new Set(m.recommended.accommodationIds)).toEqual(new Set(['ex-acc-request', 'ex-side-entrance', 'ex-seated-registration', 'ex-quiet-room', 'ex-written-announcements']));
    expect(m.necessity).toHaveLength(5);
  });

  it('strategies trade off differently but never leave more essential conflicts', () => {
    const r = minimumAccommodations(EXAM_SCENARIO, [DEFAULT_PROFILE], { strategy: 'min_time' });
    const c = r.strategyComparison;
    for (const s of Object.values(c)) expect(s.unmetEssential).toBe(c.min_interventions.unmetEssential);
    expect(c.min_time.addedMinutes).toBeLessThanOrEqual(c.min_interventions.addedMinutes);
    expect(c.max_inclusion.unmetPreferred).toBeLessThanOrEqual(c.min_interventions.unmetPreferred);
  });

  it('supports multiple synthetic profiles', () => {
    const m = minimumAccommodations(EXAM_SCENARIO, SYNTHETIC_PROFILES, { strategy: 'min_interventions', mode: 'simulation' });
    expect(m.recommended.profilesCount).toBe(SYNTHETIC_PROFILES.length);
    expect(m.recommended.unmetEssential).toBeLessThan(m.baseline.unmetEssential);
  });

  it('excludes unavailable accommodations unless organization planning allows them', () => {
    const individual = minimumAccommodations(ADMIN_SCENARIO, [SYNTHETIC_PROFILES[2]], { strategy: 'min_interventions' });
    expect(individual.excluded.map((e) => e.accommodationId)).toContain('pa-quiet-area');
    const org = minimumAccommodations(ADMIN_SCENARIO, [SYNTHETIC_PROFILES[2]], { strategy: 'min_interventions', mode: 'simulation', allowUnavailable: true });
    expect(org.excluded.map((e) => e.accommodationId)).not.toContain('pa-quiet-area');
  });
});

describe('organization simulation', () => {
  it('ranks improvements by modeled impact and recalculates when improvements are enabled', () => {
    const before = analyzeOrganization(EXAM_SCENARIO, SYNTHETIC_PROFILES, []);
    expect(before.profilesBlockedBefore).toBeGreaterThan(0);
    expect(before.impacts[0].priority).toBe('High');
    const after = analyzeOrganization(EXAM_SCENARIO, SYNTHETIC_PROFILES, ['ex-side-entrance', 'ex-seated-registration']);
    expect(after.enabledIds).toContain('ex-acc-request'); // dependency auto-included
    expect(after.blockingAfter).toBeLessThan(before.blockingAfter);
    // Prerequisite-only items are not ranked on their own.
    expect(before.impacts.map((i) => i.accommodation.id)).not.toContain('ex-acc-request');
  });

  it('organization results never alter the individual analysis', () => {
    const a1 = analyzeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    analyzeOrganization(EXAM_SCENARIO, SYNTHETIC_PROFILES, ['ex-side-entrance']);
    const a2 = analyzeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(a2).toEqual(a1);
  });
});
