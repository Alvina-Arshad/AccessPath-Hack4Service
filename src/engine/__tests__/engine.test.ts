import { describe, expect, it } from 'vitest';
import { analyzeJourney, withDependencies, withoutDependents } from '../accessibilityEngine';
import { DEFAULT_PROFILE, profileFromPreset } from '../requirements';
import { EXAM_SCENARIO, DEMO_SCENARIOS } from '../scenarios';
import { miniAcc, miniJourney, miniProfile, miniStage } from '../benchmark/cases';

describe('accessibility engine — classification', () => {
  it('fully compatible journey scores 100% with full evidence coverage', () => {
    const j = miniJourney([miniStage('a', 'entry', [['step_free_access', 'confirmed']]), miniStage('b', 'waiting', [['quiet_environment', 'confirmed']])]);
    const a = analyzeJourney(j, miniProfile({ step_free_access: 'essential', quiet_environment: 'preferred' }));
    expect(a.status).toBe('compatible');
    expect(a.compatibility).toBe(100);
    expect(a.evidenceCoverage).toBe(100);
    expect(a.barriers).toHaveLength(0);
    expect(a.completable).toBe(true);
  });

  it('an unmet essential requirement blocks the journey and is a critical failure point', () => {
    const j = miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']]), miniStage('b', 'activity', [])]);
    const a = analyzeJourney(j, miniProfile({ step_free_access: 'essential' }));
    expect(a.status).toBe('blocking');
    expect(a.counts.blocking).toBe(1);
    expect(a.barriers[0].type).toBe('activity_blocking');
    expect(a.barriers[0].severity).toBe('critical');
    expect(a.barriers[0].criticalFailurePoint).toBe(true);
    expect(a.barriers[0].downstreamStageIds).toEqual(['b']);
    expect(a.stages[1].reachable).toBe(false);
    expect(a.completable).toBe(false);
  });

  it('an unmet preferred requirement is a preference conflict, not a blocker', () => {
    const j = miniJourney([miniStage('a', 'waiting', [['quiet_environment', 'unavailable'], ['seating', 'confirmed']])]);
    const a = analyzeJourney(j, miniProfile({ quiet_environment: 'preferred', seating: 'essential' }));
    expect(a.status).toBe('accommodation');
    expect(a.counts.blocking).toBe(0);
    expect(a.counts.preferenceConflicts).toBe(1);
    expect(a.compatibility).toBeCloseTo((5 / 7) * 100, 5);
  });

  it('handles multiple simultaneous requirements across categories', () => {
    const j = miniJourney([
      miniStage('reg', 'registration', [['avoid_standing', 'unavailable'], ['written_announcements', 'confirmed'], ['plain_language', 'confirmed']]),
      miniStage('wait', 'waiting', [['quiet_environment', 'unavailable'], ['written_announcements', 'unavailable'], ['avoid_standing', 'confirmed']]),
    ]);
    const a = analyzeJourney(j, miniProfile({ avoid_standing: 'essential', written_announcements: 'essential', plain_language: 'preferred', quiet_environment: 'preferred' }));
    expect(a.counts.blocking).toBe(2);
    expect(a.counts.preferenceConflicts).toBe(1);
    expect(new Set(a.barriers.map((b) => b.requirementId))).toEqual(new Set(['avoid_standing', 'written_announcements', 'quiet_environment']));
  });

  it('unknown essential information means verification required and is excluded from compatibility', () => {
    const j = miniJourney([miniStage('a', 'waiting', [['seating', 'confirmed']])]);
    const a = analyzeJourney(j, miniProfile({ seating: 'preferred', written_announcements: 'essential' }));
    expect(a.status).toBe('verification');
    expect(a.counts.unverifiedEssential).toBe(1);
    expect(a.compatibility).toBe(100);
    expect(a.evidenceCoverage).toBeCloseTo((2 / 7) * 100, 5);
    expect(a.barriers.find((b) => b.requirementId === 'written_announcements')?.resolution).toBe('verify');
  });

  it('missing stage information is never treated as accessible', () => {
    const j = miniJourney([miniStage('a', 'travel', []), miniStage('b', 'entry', [])]);
    const a = analyzeJourney(j, miniProfile({ step_free_access: 'essential' }));
    expect(a.status).toBe('verification');
    expect(a.compatibility).toBeNull();
    expect(a.counts.unknownRequirements).toBe(2);
  });

  it('empty profile: no requirements, no score, explicit empty reason', () => {
    const a = analyzeJourney(EXAM_SCENARIO, miniProfile({}));
    expect(a.activeRequirementCount).toBe(0);
    expect(a.compatibility).toBeNull();
    expect(a.evidenceCoverage).toBeNull();
    expect(a.emptyReason).toBe('no_requirements');
    expect(a.status).toBe('compatible');
  });

  it('no applicable requirements: division by zero is handled', () => {
    const j = miniJourney([miniStage('a', 'travel', [])]);
    const a = analyzeJourney(j, miniProfile({ accessible_desk: 'essential' }));
    expect(a.weights.total).toBe(0);
    expect(a.compatibility).toBeNull();
    expect(a.emptyReason).toBe('no_applicable');
  });

  it('a high aggregate score never hides a blocking barrier', () => {
    const attrs = (['plain_language', 'step_by_step', 'quiet_environment', 'advance_information', 'large_print', 'captioned_instructions', 'processing_time'] as const).map((r) => [r, 'confirmed'] as [typeof r, 'confirmed']);
    const j = miniJourney([miniStage('a', 'activity', attrs), miniStage('b', 'exit', [['step_free_access', 'unavailable'], ['plain_language', 'confirmed']])]);
    const profile = miniProfile(Object.fromEntries([...attrs.map(([r]) => [r, 'essential']), ['step_free_access', 'essential']]));
    const a = analyzeJourney(j, profile);
    expect(a.compatibility!).toBeGreaterThan(85);
    expect(a.status).toBe('blocking');
    expect(a.completable).toBe(false);
    expect(a.counts.criticalFailurePoints).toBe(1);
  });

  it('not_applicable attributes remove a requirement from a stage', () => {
    const j = miniJourney([miniStage('a', 'activity', [['written_announcements', 'not_applicable']])]);
    const a = analyzeJourney(j, miniProfile({ written_announcements: 'essential' }));
    expect(a.stages[0].checks).toHaveLength(0);
  });

  it('numeric limits: minor inconvenience within 25%, unmet beyond', () => {
    const j = (wait: number) => miniJourney([miniStage('a', 'waiting', [], { waitMinutes: wait })]);
    const p = miniProfile({ limit_wait: 'preferred' }, { maxWaitMinutes: 20 });
    expect(analyzeJourney(j(24), p).barriers[0].type).toBe('minor_inconvenience');
    expect(analyzeJourney(j(40), p).barriers[0].type).toBe('unmet_preference');
    expect(analyzeJourney(j(20), p).barriers).toHaveLength(0);
  });
});

describe('accessibility engine — accommodations', () => {
  const journey = miniJourney(
    [miniStage('a', 'entry', [['step_free_access', 'unavailable']], { walkMeters: 100 }), miniStage('b', 'waiting', [['written_announcements', 'unavailable']])],
    [
      miniAcc('side', ['a'], ['step_free_access'], 'available', { effects: { walkMetersDelta: 250 }, timeCostMinutes: 4 }),
      miniAcc('ramp', ['a'], ['step_free_access'], 'unavailable'),
      miniAcc('screens', ['b'], ['written_announcements'], 'unknown'),
      miniAcc('form', [], [], 'available', { timeCostMinutes: 15 }),
      miniAcc('room', ['b'], ['written_announcements'], 'on_request', { dependsOn: ['form'] }),
    ],
  );
  const profile = miniProfile({ step_free_access: 'essential', written_announcements: 'essential' });

  it('unavailable accommodations are ignored in plan mode', () => {
    const a = analyzeJourney(journey, profile, { apply: ['ramp'] });
    expect(a.counts.blocking).toBe(2);
    expect(a.ineffectiveAccommodations[0].accommodationId).toBe('ramp');
  });

  it('confirmed accommodations resolve barriers; status becomes accommodation needed', () => {
    const a = analyzeJourney(journey, profile, { apply: ['side', 'form', 'room'] });
    expect(a.counts.blocking).toBe(0);
    expect(a.status).toBe('accommodation');
    expect(a.addedMinutes).toBe(19);
  });

  it('unknown-availability accommodations are conditional, never confirmed', () => {
    const a = analyzeJourney(journey, profile, { apply: ['side', 'screens'] });
    expect(a.status).toBe('verification');
    expect(a.counts.conditionalResolutions).toBe(1);
  });

  it('accommodations with missing prerequisites are ineffective', () => {
    const a = analyzeJourney(journey, profile, { apply: ['room'] });
    expect(a.appliedAccommodationIds).not.toContain('room');
    expect(a.ineffectiveAccommodations.some((x) => x.accommodationId === 'room')).toBe(true);
  });

  it('side effects surface: a longer route can break a walking limit', () => {
    const p = miniProfile({ step_free_access: 'essential', limit_walk: 'essential' }, { maxWalkMeters: 200 });
    const a = analyzeJourney(journey, p, { apply: ['side'] });
    const walk = a.stages[0].checks.find((c) => c.requirementId === 'limit_walk')!;
    expect(walk.outcome).toBe('unmet');
    expect(walk.viaAccommodationIds).toEqual(['side']);
  });

  it('simulation mode assumes unverified accommodations and labels them as simulated', () => {
    const a = analyzeJourney(journey, profile, { apply: ['side', 'screens'], mode: 'simulation' });
    expect(a.counts.blocking).toBe(0);
    expect(a.counts.simulatedAssumptions).toBe(1);
    expect(a.stages[1].checks[0].simulated).toBe(true);
  });

  it('original and simulated results are consistent', () => {
    for (const j of DEMO_SCENARIOS) {
      const original = analyzeJourney(j, DEFAULT_PROFILE);
      const emptySim = analyzeJourney(j, DEFAULT_PROFILE, { apply: [], mode: 'simulation' });
      expect(emptySim.compatibility).toEqual(original.compatibility);
      expect(emptySim.counts).toEqual(original.counts);
      // For confirmed accommodations, plan and simulation agree exactly.
      const confirmed = withDependencies(j, j.accommodations.filter((a) => a.availability === 'available' || a.availability === 'on_request').map((a) => a.id))
        .filter((id) => ['available', 'on_request'].includes(j.accommodations.find((a) => a.id === id)!.availability));
      const plan = analyzeJourney(j, DEFAULT_PROFILE, { apply: confirmed, mode: 'plan' });
      const sim = analyzeJourney(j, DEFAULT_PROFILE, { apply: confirmed, mode: 'simulation' });
      expect(sim.compatibility).toEqual(plan.compatibility);
      expect(sim.counts.blocking).toEqual(plan.counts.blocking);
      expect(sim.counts.simulatedAssumptions).toBe(0);
    }
  });

  it('dependency helpers add prerequisites and remove dependents', () => {
    expect(withDependencies(journey, ['room']).sort()).toEqual(['form', 'room']);
    expect(withoutDependents(journey, ['form', 'room', 'side'], ['form'])).toEqual(['side']);
  });
});

describe('main demonstration scenario', () => {
  it('identifies the interconnected barriers of the fictional examination', () => {
    const a = analyzeJourney(EXAM_SCENARIO, DEFAULT_PROFILE);
    expect(a.status).toBe('blocking');
    expect(a.counts.blocking).toBe(4);
    expect(a.counts.criticalFailurePoints).toBe(4);
    const ids = a.barriers.map((b) => b.id);
    expect(ids).toContain('ex-entry:step_free_access');
    expect(ids).toContain('ex-registration:avoid_standing');
    expect(ids).toContain('ex-waiting:written_announcements');
    expect(a.stages.find((s) => s.stageId === 'ex-entry')!.status).toBe('blocking');
    expect(a.stages.find((s) => s.stageId === 'ex-arrival')!.status).toBe('compatible');
  });

  it('every preset profile produces a valid analysis for every demo scenario', () => {
    for (const preset of ['combined', 'step_free', 'sensory', 'written', 'custom']) {
      for (const j of DEMO_SCENARIOS) {
        const a = analyzeJourney(j, profileFromPreset(preset));
        if (a.compatibility !== null) {
          expect(a.compatibility).toBeGreaterThanOrEqual(0);
          expect(a.compatibility).toBeLessThanOrEqual(100);
        }
        if (a.counts.blocking > 0) expect(a.status).toBe('blocking');
      }
    }
  });
});
