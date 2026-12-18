import { REQUIREMENT_MAP, WEIGHTS, activeRequirements } from './requirements';
import type {
  Accommodation,
  AnalysisCounts,
  AnalysisOptions,
  AnalysisResult,
  Barrier,
  BarrierAlternative,
  BarrierResolution,
  BarrierSeverity,
  BarrierType,
  Journey,
  JourneyStage,
  RequirementCheck,
  RequirementId,
  StageAnalysis,
  StageStatus,
  UserProfile,
  WeightTotals,
} from './types';

/**
 * Explainable, rule-based accessibility analysis.
 *
 * For each stage: find applicable requirements → compare with stage evidence →
 * apply selected accommodations → classify → score → explain.
 *
 * Scoring:
 *   essential weight 5, preferred weight 2
 *   compatibility     = satisfied known weight / known weight × 100
 *   evidence coverage = known weight / total applicable weight × 100
 * Unknown requirements are excluded from compatibility and reported separately.
 * An unmet essential requirement always produces a blocking status, whatever the score.
 */

export const STATUS_ORDER: Record<StageStatus, number> = { compatible: 0, accommodation: 1, verification: 2, blocking: 3 };
export const SEVERITY_ORDER: Record<BarrierSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

const CONFIRMED_AVAILABILITY = new Set(['available', 'on_request']);

export function isConfirmedAvailability(a: Accommodation): boolean {
  return CONFIRMED_AVAILABILITY.has(a.availability);
}

export function percent(part: number, whole: number): number | null {
  if (!Number.isFinite(whole) || whole <= 0) return null;
  return (part / whole) * 100;
}

function worstStatus(statuses: StageStatus[]): StageStatus {
  return statuses.reduce<StageStatus>((w, s) => (STATUS_ORDER[s] > STATUS_ORDER[w] ? s : w), 'compatible');
}

/** Index of the first stage an accommodation applies to (stage-less prerequisites → -1). */
export function firstStageIndex(journey: Journey, acc: Accommodation): number {
  let min = Infinity;
  for (const id of acc.stageIds) {
    const idx = journey.stages.findIndex((s) => s.id === id);
    if (idx >= 0 && idx < min) min = idx;
  }
  return min === Infinity ? -1 : min;
}

/**
 * Resolve which applied accommodations are effective. An accommodation is
 * ineffective if it does not exist, is unavailable (plan mode), or depends on an
 * accommodation that is not effective.
 */
export function resolveEffective(
  journey: Journey,
  applyIds: string[],
  mode: 'plan' | 'simulation',
  assumeDependencies = false,
): { effective: Accommodation[]; ineffective: { accommodationId: string; reason: string }[] } {
  const byId = new Map(journey.accommodations.map((a) => [a.id, a]));
  const ineffective: { accommodationId: string; reason: string }[] = [];
  let current = new Set<string>();
  for (const id of new Set(applyIds)) {
    const a = byId.get(id);
    if (!a) {
      ineffective.push({ accommodationId: id, reason: 'Not part of this journey.' });
      continue;
    }
    if (mode === 'plan' && a.availability === 'unavailable') {
      ineffective.push({ accommodationId: id, reason: 'Unavailable in the supplied data, so it cannot be part of a plan.' });
      continue;
    }
    current.add(id);
  }
  if (!assumeDependencies) {
    // Fixpoint: drop accommodations whose dependencies are not effective.
    let changed = true;
    while (changed) {
      changed = false;
      const next = new Set<string>();
      for (const id of current) {
        const a = byId.get(id)!;
        const missing = a.dependsOn.filter((d) => !current.has(d));
        if (missing.length > 0) {
          const labels = missing.map((m) => byId.get(m)?.label ?? m).join(', ');
          ineffective.push({ accommodationId: id, reason: `Requires ${labels}.` });
          changed = true;
        } else {
          next.add(id);
        }
      }
      current = next;
    }
  }
  return { effective: journey.accommodations.filter((a) => current.has(a.id)), ineffective };
}

function isApplicable(stage: JourneyStage, reqId: RequirementId): boolean {
  const req = REQUIREMENT_MAP[reqId];
  const attr = stage.attributes.find((a) => a.requirementId === reqId);
  if (attr?.status === 'not_applicable') return false;
  if (req.numeric === 'wait') return req.appliesTo.includes(stage.kind) || (stage.waitMinutes ?? 0) > 0;
  if (req.numeric === 'walk') return req.appliesTo.includes(stage.kind) || (stage.walkMeters ?? 0) > 0;
  return req.appliesTo.includes(stage.kind) || Boolean(attr);
}

export function applicableRequirementIds(stage: JourneyStage, profile: UserProfile): RequirementId[] {
  return activeRequirements(profile)
    .map((r) => r.id)
    .filter((id) => isApplicable(stage, id));
}

function applyNumericEffects(base: number | null, accs: Accommodation[], kind: 'wait' | 'walk'): number | null {
  let value = base;
  if (kind === 'wait') {
    for (const a of accs) {
      const w = a.effects?.waitMinutes;
      if (w !== undefined) value = value === null ? w : Math.min(value, w);
    }
  } else {
    for (const a of accs) {
      const d = a.effects?.walkMetersDelta;
      if (d !== undefined && value !== null) value = Math.max(0, value + d);
    }
  }
  return value;
}

interface StageEval {
  analysis: Omit<StageAnalysis, 'reachable' | 'blockedByStageIds'>;
}

export function evaluateStage(
  journey: Journey,
  stage: JourneyStage,
  stageIndex: number,
  profile: UserProfile,
  effective: Accommodation[],
  mode: 'plan' | 'simulation',
): StageEval {
  const stageAccs = effective.filter((a) => a.stageIds.includes(stage.id));
  const confirmedAccs = mode === 'simulation' ? stageAccs : stageAccs.filter(isConfirmedAvailability);
  const checks: RequirementCheck[] = [];
  const weights: WeightTotals = { satisfied: 0, known: 0, total: 0 };
  let unmetEssential = 0;
  let unknownEssential = 0;
  let unmetPreferred = 0;
  let unknownPreferred = 0;

  const effWaitConfirmed = applyNumericEffects(stage.waitMinutes, confirmedAccs, 'wait');
  const effWaitAll = applyNumericEffects(stage.waitMinutes, stageAccs, 'wait');
  // Walking additions (e.g. a longer step-free route) apply whenever the accommodation is used.
  const effWalkConfirmed = applyNumericEffects(stage.walkMeters, confirmedAccs, 'walk');
  const effWalkAll = applyNumericEffects(stage.walkMeters, stageAccs, 'walk');

  for (const { id, importance } of activeRequirements(profile)) {
    if (!isApplicable(stage, id)) continue;
    const req = REQUIREMENT_MAP[id];
    const attr = stage.attributes.find((a) => a.requirementId === id);
    const weight = WEIGHTS[importance];
    let check: RequirementCheck;

    if (req.numeric) {
      const limit = req.numeric === 'wait' ? profile.limits.maxWaitMinutes! : profile.limits.maxWalkMeters!;
      const unit = req.numeric === 'wait' ? 'min' : 'm';
      const base = req.numeric === 'wait' ? stage.waitMinutes : stage.walkMeters;
      const vConfirmed = req.numeric === 'wait' ? effWaitConfirmed : effWalkConfirmed;
      const vAll = req.numeric === 'wait' ? effWaitAll : effWalkAll;
      const changers = stageAccs.filter((a) =>
        req.numeric === 'wait' ? a.effects?.waitMinutes !== undefined : a.effects?.walkMetersDelta !== undefined,
      );
      const baseStatus = base === null ? 'unknown' : base <= limit ? 'confirmed' : 'unavailable';
      if (vConfirmed !== null && vConfirmed <= limit) {
        const baseOk = base !== null && base <= limit;
        const viaAcc = !baseOk && changers.length > 0;
        const simulated = mode === 'simulation' && viaAcc && changers.some((a) => !isConfirmedAvailability(a));
        check = {
          requirementId: id, importance, weight, baseStatus, outcome: 'satisfied',
          via: viaAcc ? (simulated ? 'simulation' : 'accommodation') : 'stage_data',
          viaAccommodationIds: viaAcc ? changers.map((a) => a.id) : [],
          conditional: false, simulated,
          numeric: { value: vConfirmed, limit, unit },
        };
      } else if (vAll !== null && vAll <= limit) {
        check = {
          requirementId: id, importance, weight, baseStatus, outcome: 'unknown', via: 'accommodation',
          viaAccommodationIds: changers.filter((a) => !isConfirmedAvailability(a)).map((a) => a.id),
          conditional: true, simulated: false,
          numeric: { value: vAll, limit, unit },
        };
      } else if (vConfirmed === null) {
        check = {
          requirementId: id, importance, weight, baseStatus: 'unknown', outcome: 'unknown', via: 'stage_data',
          viaAccommodationIds: [], conditional: false, simulated: false,
          numeric: { value: null, limit, unit },
        };
      } else {
        const worsenedBy = req.numeric === 'walk' ? changers.filter((a) => (a.effects?.walkMetersDelta ?? 0) > 0) : [];
        check = {
          requirementId: id, importance, weight, baseStatus, outcome: 'unmet',
          via: worsenedBy.length > 0 ? 'accommodation' : 'stage_data',
          viaAccommodationIds: worsenedBy.map((a) => a.id),
          conditional: false, simulated: false,
          numeric: { value: vConfirmed, limit, unit },
        };
      }
      check.note = numericNote(check, req.numeric, stageAccs);
      check.source = attr?.source ?? 'Stage timing and distance data';
    } else {
      const baseStatus = attr && attr.status !== 'not_applicable' ? attr.status : 'unknown';
      const resolvers = stageAccs.filter((a) => a.resolves.includes(id));
      const base: Pick<RequirementCheck, 'requirementId' | 'importance' | 'weight' | 'baseStatus' | 'note' | 'source'> = {
        requirementId: id, importance, weight, baseStatus, note: attr?.note, source: attr?.source,
      };
      if (baseStatus === 'confirmed') {
        check = { ...base, outcome: 'satisfied', via: 'stage_data', viaAccommodationIds: [], conditional: false, simulated: false };
      } else if (baseStatus === 'assumed') {
        check = { ...base, outcome: 'satisfied', via: 'simulation', viaAccommodationIds: [], conditional: false, simulated: true };
      } else {
        const confirmedResolvers = resolvers.filter(isConfirmedAvailability);
        if (confirmedResolvers.length > 0) {
          check = { ...base, outcome: 'satisfied', via: 'accommodation', viaAccommodationIds: confirmedResolvers.map((a) => a.id), conditional: false, simulated: false };
        } else if (resolvers.length > 0 && mode === 'simulation') {
          check = { ...base, outcome: 'satisfied', via: 'simulation', viaAccommodationIds: resolvers.map((a) => a.id), conditional: false, simulated: true };
        } else if (resolvers.length > 0) {
          // Plan mode: only unknown-availability resolvers remain → conditional.
          check = { ...base, outcome: 'unknown', via: 'accommodation', viaAccommodationIds: resolvers.map((a) => a.id), conditional: true, simulated: false };
        } else {
          check = {
            ...base,
            outcome: baseStatus === 'unavailable' ? 'unmet' : 'unknown',
            via: 'stage_data', viaAccommodationIds: [], conditional: false, simulated: false,
          };
        }
      }
    }

    weights.total += weight;
    if (check.outcome !== 'unknown') weights.known += weight;
    if (check.outcome === 'satisfied') weights.satisfied += weight;
    if (check.outcome === 'unmet') { if (importance === 'essential') unmetEssential++; else unmetPreferred++; }
    if (check.outcome === 'unknown') { if (importance === 'essential') unknownEssential++; else unknownPreferred++; }
    checks.push(check);
  }

  let status: StageStatus = 'compatible';
  if (unmetEssential > 0) status = 'blocking';
  else if (unknownEssential > 0) status = 'verification';
  else if (unmetPreferred > 0 || checks.some((c) => c.via !== 'stage_data' && c.outcome === 'satisfied')) status = 'accommodation';

  const addedMinutes = effective
    .filter((a) => firstStageIndex(journey, a) === stageIndex)
    .reduce((sum, a) => sum + a.timeCostMinutes, 0);

  return {
    analysis: {
      stageId: stage.id,
      stageName: stage.name,
      stageIndex,
      kind: stage.kind,
      required: stage.required,
      status,
      checks,
      weights,
      compatibility: percent(weights.satisfied, weights.known),
      evidenceCoverage: percent(weights.known, weights.total),
      unmetEssential,
      unknownEssential,
      unmetPreferred,
      unknownPreferred,
      appliedAccommodationIds: stageAccs.map((a) => a.id),
      addedMinutes,
      effectiveWaitMinutes: effWaitConfirmed,
      effectiveWalkMeters: effWalkConfirmed,
    },
  };
}

function numericNote(check: RequirementCheck, kind: 'wait' | 'walk', accs: Accommodation[]): string {
  const n = check.numeric!;
  const what = kind === 'wait' ? 'Waiting time' : 'Walking distance';
  if (n.value === null) return `${what} is not stated in the supplied information.`;
  const changedBy = accs.filter((a) => check.viaAccommodationIds.includes(a.id)).map((a) => a.label);
  const suffix = changedBy.length ? ` (with ${changedBy.join(', ')})` : '';
  const cmp = n.value <= n.limit ? 'within' : 'exceeds';
  return `${what} of ${n.value} ${n.unit}${suffix} ${cmp} your ${n.limit} ${n.unit} limit.`;
}

/** Transitive dependency closure helpers on the stage DAG. */
export function stageAncestors(journey: Journey): Map<string, Set<string>> {
  const byId = new Map(journey.stages.map((s) => [s.id, s]));
  const memo = new Map<string, Set<string>>();
  const visiting = new Set<string>();
  const visit = (id: string): Set<string> => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return new Set(); // cycle guard: imported data is validated, but stay safe
    visiting.add(id);
    const out = new Set<string>();
    for (const dep of byId.get(id)?.dependsOn ?? []) {
      if (!byId.has(dep)) continue;
      out.add(dep);
      for (const a of visit(dep)) out.add(a);
    }
    visiting.delete(id);
    memo.set(id, out);
    return out;
  };
  for (const s of journey.stages) visit(s.id);
  return memo;
}

export function stageDescendants(journey: Journey): Map<string, Set<string>> {
  const anc = stageAncestors(journey);
  const out = new Map<string, Set<string>>(journey.stages.map((s) => [s.id, new Set<string>()]));
  for (const [id, ancestors] of anc) for (const a of ancestors) out.get(a)?.add(id);
  return out;
}

export function alternativesFor(journey: Journey, stage: JourneyStage, reqId: RequirementId, profile: UserProfile): BarrierAlternative[] {
  const req = REQUIREMENT_MAP[reqId];
  return journey.accommodations
    .filter((a) => {
      if (!a.stageIds.includes(stage.id)) return false;
      if (req.numeric === 'wait') {
        const w = a.effects?.waitMinutes;
        return w !== undefined && profile.limits.maxWaitMinutes !== null && w <= profile.limits.maxWaitMinutes;
      }
      if (req.numeric === 'walk') {
        const d = a.effects?.walkMetersDelta;
        return d !== undefined && d < 0 && profile.limits.maxWalkMeters !== null && stage.walkMeters !== null && stage.walkMeters + d <= profile.limits.maxWalkMeters;
      }
      return a.resolves.includes(reqId);
    })
    .map((a) => ({ accommodationId: a.id, label: a.label, availability: a.availability, timeCostMinutes: a.timeCostMinutes, dependsOn: a.dependsOn }))
    .sort((x, y) => availabilityRank(x.availability) - availabilityRank(y.availability));
}

function availabilityRank(a: string): number {
  return a === 'available' ? 0 : a === 'on_request' ? 1 : a === 'unknown' ? 2 : 3;
}

function classify(check: RequirementCheck): { type: BarrierType; severity: BarrierSeverity } {
  if (check.importance === 'essential') {
    return check.outcome === 'unmet' ? { type: 'activity_blocking', severity: 'critical' } : { type: 'unverified_essential', severity: 'high' };
  }
  if (check.outcome === 'unknown') return { type: 'unverified_preference', severity: 'low' };
  if (check.numeric && check.numeric.value !== null && check.numeric.value <= check.numeric.limit * 1.25) {
    return { type: 'minor_inconvenience', severity: 'low' };
  }
  return { type: 'unmet_preference', severity: 'medium' };
}

function barrierTitle(check: RequirementCheck): string {
  const req = REQUIREMENT_MAP[check.requirementId];
  if (check.numeric) {
    if (check.numeric.value === null) return `${req.label} not stated`;
    return req.numeric === 'wait' ? `Waiting time over your limit` : `Walking distance over your limit`;
  }
  if (check.outcome === 'unmet') return `${req.label} not available`;
  if (check.conditional) return `${req.label} depends on an unconfirmed accommodation`;
  return `${req.label} not confirmed`;
}

function nextActionFor(resolution: BarrierResolution, check: RequirementCheck, alternatives: BarrierAlternative[], stageName: string, journey: Journey): string {
  const req = REQUIREMENT_MAP[check.requirementId];
  const accById = new Map(journey.accommodations.map((a) => [a.id, a]));
  if (resolution === 'resolvable') {
    const alt = alternatives.find((a) => a.availability === 'available' || a.availability === 'on_request')!;
    const acc = accById.get(alt.accommodationId);
    const deps = alt.dependsOn.map((d) => accById.get(d)).filter((d): d is Accommodation => Boolean(d));
    const leadDays = Math.max(acc?.requestLeadDays ?? 0, ...deps.map((d) => d.requestLeadDays ?? 0));
    const lead =
      (deps.length ? ` This first needs: ${deps.map((d) => d.label).join(', ')}.` : '') +
      (leadDays > 0 ? ` Allow ${leadDays} days' notice.` : '');
    return alt.availability === 'on_request' ? `Request "${alt.label}".${lead}` : `Plan to use "${alt.label}".${lead}`;
  }
  if (resolution === 'conditional') {
    const alt = alternatives.find((a) => a.availability === 'unknown')!;
    return `Ask the provider to confirm whether "${alt.label}" can be provided.`;
  }
  if (resolution === 'verify') return `Ask the provider: ${req.question.replace('{stage}', stageName.toLowerCase())}`;
  return check.importance === 'essential'
    ? 'Contact the provider to discuss an alternative — no alternative is listed in the supplied data.'
    : 'Record this preference in your Access Passport so the provider knows about it.';
}

function emptyCounts(): AnalysisCounts {
  return {
    total: 0, blocking: 0, unverifiedEssential: 0, preferenceConflicts: 0, minor: 0, resolvable: 0,
    criticalFailurePoints: 0, unknownRequirements: 0, simulatedAssumptions: 0, conditionalResolutions: 0,
  };
}

export function analyzeJourney(journey: Journey, profile: UserProfile, options: AnalysisOptions = {}): AnalysisResult {
  const mode = options.mode ?? 'plan';
  const { effective, ineffective } = resolveEffective(journey, options.apply ?? [], mode, options.assumeDependencies);
  const active = activeRequirements(profile);

  const evals = journey.stages.map((stage, i) => evaluateStage(journey, stage, i, profile, effective, mode).analysis);

  // Reachability on the stage dependency DAG.
  const ancestors = stageAncestors(journey);
  const descendants = stageDescendants(journey);
  const statusById = new Map(evals.map((e) => [e.stageId, e.status]));
  const stagesOut: StageAnalysis[] = evals.map((e) => {
    const blockedBy = [...(ancestors.get(e.stageId) ?? [])].filter((a) => statusById.get(a) === 'blocking');
    return { ...e, reachable: blockedBy.length === 0, blockedByStageIds: blockedBy };
  });

  const requiredIds = new Set(journey.stages.filter((s) => s.required).map((s) => s.id));
  const barriers: Barrier[] = [];
  const counts = emptyCounts();

  for (const st of stagesOut) {
    const stage = journey.stages[st.stageIndex];
    const downstream = [...(descendants.get(st.stageId) ?? [])];
    for (const check of st.checks) {
      if (check.simulated) counts.simulatedAssumptions++;
      if (check.conditional) counts.conditionalResolutions++;
      if (check.outcome === 'unknown') counts.unknownRequirements++;
      if (check.outcome === 'satisfied') continue;
      const req = REQUIREMENT_MAP[check.requirementId];
      const { type, severity } = classify(check);
      const alternatives = alternativesFor(journey, stage, check.requirementId, profile);
      let resolution: BarrierResolution;
      if (alternatives.some((a) => a.availability === 'available' || a.availability === 'on_request')) resolution = 'resolvable';
      else if (alternatives.some((a) => a.availability === 'unknown')) resolution = 'conditional';
      else if (check.outcome === 'unknown') resolution = 'verify';
      else resolution = 'unresolved';

      const critical = type === 'activity_blocking' && (stage.required || downstream.some((d) => requiredIds.has(d)));
      const problem =
        check.note ??
        (check.outcome === 'unknown'
          ? `The supplied information does not say whether ${req.phrase} is available here.`
          : `${req.label} is not available at this stage.`);

      barriers.push({
        id: `${st.stageId}:${check.requirementId}`,
        stageId: st.stageId,
        stageName: st.stageName,
        stageIndex: st.stageIndex,
        requirementId: check.requirementId,
        importance: check.importance,
        type,
        severity,
        title: barrierTitle(check),
        problem,
        whyItMatters: req.whyItMatters,
        evidence: check.baseStatus,
        source: check.source ?? (check.baseStatus === 'unknown' ? 'Not stated in the supplied information' : 'Supplied scenario data'),
        alternatives,
        resolution,
        nextAction: nextActionFor(resolution, check, alternatives, st.stageName, journey),
        criticalFailurePoint: critical,
        downstreamStageIds: downstream,
      });
    }
  }

  barriers.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.stageIndex - b.stageIndex);

  for (const b of barriers) {
    counts.total++;
    if (b.type === 'activity_blocking') counts.blocking++;
    if (b.type === 'unverified_essential') counts.unverifiedEssential++;
    if (b.type === 'unmet_preference' || b.type === 'minor_inconvenience') counts.preferenceConflicts++;
    if (b.type === 'minor_inconvenience') counts.minor++;
    if (b.resolution === 'resolvable') counts.resolvable++;
    if (b.criticalFailurePoint) counts.criticalFailurePoints++;
  }

  const weights = stagesOut.reduce<WeightTotals>(
    (w, s) => ({ satisfied: w.satisfied + s.weights.satisfied, known: w.known + s.weights.known, total: w.total + s.weights.total }),
    { satisfied: 0, known: 0, total: 0 },
  );

  const completable = !stagesOut.some(
    (s) => s.status === 'blocking' && (s.required || [...(descendants.get(s.stageId) ?? [])].some((d) => requiredIds.has(d))),
  );

  let emptyReason: AnalysisResult['emptyReason'];
  if (journey.stages.length === 0) emptyReason = 'no_stages';
  else if (active.length === 0) emptyReason = 'no_requirements';
  else if (weights.total === 0) emptyReason = 'no_applicable';

  return {
    journeyId: journey.id,
    profileId: profile.id,
    mode,
    status: worstStatus(stagesOut.map((s) => s.status)),
    stages: stagesOut,
    barriers,
    weights,
    compatibility: percent(weights.satisfied, weights.known),
    evidenceCoverage: percent(weights.known, weights.total),
    counts,
    activeRequirementCount: active.length,
    addedMinutes: effective.reduce((sum, a) => sum + a.timeCostMinutes, 0),
    appliedAccommodationIds: effective.map((a) => a.id),
    ineffectiveAccommodations: ineffective,
    completable,
    emptyReason,
  };
}

/** Accommodations relevant to a profile: they resolve at least one applicable, not-yet-confirmed requirement. */
export function relevantAccommodations(journey: Journey, profile: UserProfile): Accommodation[] {
  const relevant = new Set<string>();
  const byId = new Map(journey.accommodations.map((a) => [a.id, a]));
  const active = new Set(activeRequirements(profile).map((r) => r.id));
  for (const stage of journey.stages) {
    for (const reqId of active) {
      if (!isApplicable(stage, reqId)) continue;
      const attr = stage.attributes.find((a) => a.requirementId === reqId);
      const req = REQUIREMENT_MAP[reqId];
      if (!req.numeric && attr?.status === 'confirmed') continue;
      for (const alt of alternativesFor(journey, stage, reqId, profile)) relevant.add(alt.accommodationId);
    }
  }
  // Dependency closure.
  const stack = [...relevant];
  while (stack.length) {
    const a = byId.get(stack.pop()!);
    for (const d of a?.dependsOn ?? []) {
      if (!relevant.has(d)) {
        relevant.add(d);
        stack.push(d);
      }
    }
  }
  return journey.accommodations.filter((a) => relevant.has(a.id));
}

/** Add dependencies (transitively) of the given accommodation ids. */
export function withDependencies(journey: Journey, ids: string[]): string[] {
  const byId = new Map(journey.accommodations.map((a) => [a.id, a]));
  const out = new Set(ids);
  const stack = [...ids];
  while (stack.length) {
    for (const d of byId.get(stack.pop()!)?.dependsOn ?? []) {
      if (!out.has(d)) {
        out.add(d);
        stack.push(d);
      }
    }
  }
  return journey.accommodations.filter((a) => out.has(a.id)).map((a) => a.id);
}

/** Remove the given ids and every accommodation that (transitively) depends on them. */
export function withoutDependents(journey: Journey, selected: string[], removeIds: string[]): string[] {
  const remove = new Set(removeIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const a of journey.accommodations) {
      if (selected.includes(a.id) && !remove.has(a.id) && a.dependsOn.some((d) => remove.has(d))) {
        remove.add(a.id);
        changed = true;
      }
    }
  }
  return selected.filter((id) => !remove.has(id));
}
