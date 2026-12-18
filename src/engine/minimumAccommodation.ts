import { analyzeJourney, evaluateStage, relevantAccommodations } from './accessibilityEngine';
import { describeMinimum } from './explanationEngine';
import { REQUIREMENT_MAP } from './requirements';
import type {
  Accommodation,
  CombinationSummary,
  Journey,
  MinimumAccommodationResult,
  OptimizationStrategy,
  UserProfile,
} from './types';

/**
 * Minimum accommodation optimizer.
 *
 * Finds the combination of accommodations that resolves essential conflicts
 * for one or more profiles, under a chosen strategy:
 *   - min_interventions: fewest accommodations
 *   - min_cost:          lowest modeled implementation cost (relative units)
 *   - min_time:          least modeled additional time for the person
 *   - max_inclusion:     most profiles without blocking barriers, then most preferences met
 *
 * Constraints: dependency closure (a selected accommodation's prerequisites are
 * selected too), availability (unavailable accommodations are excluded unless
 * organization planning explicitly allows new improvements) and the essential
 * requirements of every profile (never removed or relaxed).
 *
 * Every strategy first minimizes unmet essential requirements, then unverified
 * essential requirements (max_inclusion first maximizes included profiles), so
 * cheaper sets never win by leaving people blocked.
 *
 * Method: exact enumeration of every dependency-consistent subset of candidates
 * (≤ 16 candidates, ≤ 65,536 subsets) using precomputed per-stage outcome tables;
 * otherwise a greedy approximation, clearly labeled as such.
 */

export interface MinimumOptions {
  strategy: OptimizationStrategy;
  /** 'plan' for individuals (real availability); 'simulation' for organization planning. */
  mode?: 'plan' | 'simulation';
  /** Organization planning only: allow improvements not currently offered. */
  allowUnavailable?: boolean;
  maxExactCandidates?: number;
}

const STRATEGIES: OptimizationStrategy[] = ['min_interventions', 'min_cost', 'min_time', 'max_inclusion'];

interface Totals {
  ue: number;
  uk: number;
  up: number;
  sat: number;
  known: number;
  cond: number;
  noBlock: number;
  full: number;
  n: number;
  cost: number;
  time: number;
}

function objective(t: Totals, strategy: OptimizationStrategy): number[] {
  switch (strategy) {
    case 'min_interventions':
      return [t.ue, t.uk, t.n, t.cost, t.time];
    case 'min_cost':
      return [t.ue, t.uk, t.cost, t.n, t.time];
    case 'min_time':
      return [t.ue, t.uk, t.time, t.n, t.cost];
    case 'max_inclusion':
      return [-t.noBlock, -t.full, t.ue, t.uk, t.up, t.n, t.cost];
  }
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function minimumAccommodations(journey: Journey, profiles: UserProfile[], options: MinimumOptions): MinimumAccommodationResult {
  const mode = options.mode ?? 'plan';
  const maxExact = options.maxExactCandidates ?? 16;
  const byId = new Map(journey.accommodations.map((a) => [a.id, a]));

  // 1. Candidates: relevant to at least one profile.
  const relevantIds = new Set<string>();
  for (const p of profiles) for (const a of relevantAccommodations(journey, p)) relevantIds.add(a.id);
  const excluded: { accommodationId: string; reason: string }[] = [];
  const blocked = new Set<string>();
  for (const id of relevantIds) {
    const a = byId.get(id)!;
    if (a.availability === 'unavailable' && !options.allowUnavailable) {
      blocked.add(id);
      excluded.push({ accommodationId: id, reason: `${a.label} is unavailable in the supplied data.` });
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of relevantIds) {
      if (blocked.has(id)) continue;
      const a = byId.get(id)!;
      if (a.dependsOn.some((d) => blocked.has(d) || !byId.has(d))) {
        blocked.add(id);
        excluded.push({ accommodationId: id, reason: `${a.label} depends on an accommodation that cannot be selected.` });
        changed = true;
      }
    }
  }
  const candidates: Accommodation[] = journey.accommodations.filter((a) => relevantIds.has(a.id) && !blocked.has(a.id));
  const index = new Map(candidates.map((a, i) => [a.id, i]));
  const depMask = candidates.map((a) => a.dependsOn.reduce((m, d) => m | (1 << (index.get(d) ?? 0)), 0));

  // 2. Per-stage local candidate lists and outcome tables.
  const local = journey.stages.map((s) => candidates.map((a, i) => (a.stageIds.includes(s.id) ? i : -1)).filter((i) => i >= 0));
  const canExact = candidates.length <= maxExact && local.every((l) => l.length <= 12);

  type Cell = [number, number, number, number, number, number]; // ue uk up sat known cond
  const tables: Cell[][][] = profiles.map(() => journey.stages.map(() => []));
  const cell = (pi: number, si: number, localMask: number): Cell => {
    const t = tables[pi][si];
    if (t[localMask]) return t[localMask];
    const accs = local[si].filter((_, j) => (localMask >> j) & 1).map((i) => candidates[i]);
    const ev = evaluateStage(journey, journey.stages[si], si, profiles[pi], accs, mode).analysis;
    const cond = ev.checks.filter((c) => c.conditional).length;
    const out: Cell = [ev.unmetEssential, ev.unknownEssential, ev.unmetPreferred, ev.weights.satisfied, ev.weights.known, cond];
    t[localMask] = out;
    return out;
  };

  const evalIds = (ids: number[]): Totals => {
    const set = new Set(ids);
    const t: Totals = { ue: 0, uk: 0, up: 0, sat: 0, known: 0, cond: 0, noBlock: 0, full: 0, n: ids.length, cost: 0, time: 0 };
    for (const i of ids) {
      t.cost += candidates[i].costUnits;
      t.time += candidates[i].timeCostMinutes;
    }
    for (let pi = 0; pi < profiles.length; pi++) {
      let pue = 0;
      let puk = 0;
      for (let si = 0; si < journey.stages.length; si++) {
        let lm = 0;
        local[si].forEach((ci, j) => {
          if (set.has(ci)) lm |= 1 << j;
        });
        const c = cell(pi, si, lm);
        pue += c[0];
        puk += c[1];
        t.up += c[2];
        t.sat += c[3];
        t.known += c[4];
        t.cond += c[5];
      }
      t.ue += pue;
      t.uk += puk;
      if (pue === 0) t.noBlock++;
      if (pue === 0 && puk === 0) t.full++;
    }
    return t;
  };

  const strategy = options.strategy;
  const TOP = 5;
  const top: { ids: number[]; obj: number[] }[] = [];
  const bestPer: Record<OptimizationStrategy, { ids: number[]; obj: number[] } | null> = {
    min_interventions: null, min_cost: null, min_time: null, max_inclusion: null,
  };
  let evaluatedCount = 0;

  const consider = (ids: number[], t: Totals) => {
    evaluatedCount++;
    for (const s of STRATEGIES) {
      const obj = objective(t, s);
      const cur = bestPer[s];
      if (!cur || cmp(obj, cur.obj) < 0) bestPer[s] = { ids, obj };
    }
    const obj = objective(t, strategy);
    if (top.length < TOP || cmp(obj, top[top.length - 1].obj) < 0) {
      top.push({ ids, obj });
      top.sort((a, b) => cmp(a.obj, b.obj));
      if (top.length > TOP) top.length = TOP;
    }
  };

  let method: MinimumAccommodationResult['method'] = 'exhaustive';
  if (canExact) {
    const n = candidates.length;
    const total = 1 << n;
    for (let mask = 0; mask < total; mask++) {
      let closed = true;
      const ids: number[] = [];
      for (let i = 0; i < n; i++) {
        if ((mask >> i) & 1) {
          if ((depMask[i] & ~mask) !== 0) {
            closed = false;
            break;
          }
          ids.push(i);
        }
      }
      if (!closed) continue;
      consider(ids, evalIds(ids));
    }
  } else {
    method = 'greedy';
    const closure = (i: number, into: Set<number>) => {
      if (into.has(i)) return;
      into.add(i);
      for (const d of candidates[i].dependsOn) closure(index.get(d)!, into);
    };
    for (const s of [strategy, ...STRATEGIES.filter((x) => x !== strategy)]) {
      let current = new Set<number>();
      let currentObj = objective(evalIds([]), s);
      consider([], evalIds([]));
      for (;;) {
        let best: { set: Set<number>; obj: number[] } | null = null;
        for (let i = 0; i < candidates.length; i++) {
          if (current.has(i)) continue;
          const next = new Set(current);
          closure(i, next);
          const ids = [...next].sort((a, b) => a - b);
          const t = evalIds(ids);
          consider(ids, t);
          const obj = objective(t, s);
          if (cmp(obj, currentObj) < 0 && (!best || cmp(obj, best.obj) < 0)) best = { set: next, obj };
        }
        if (!best) break;
        current = best.set;
        currentObj = best.obj;
      }
    }
  }

  const summarize = (ids: number[]): CombinationSummary => {
    const accIds = ids.map((i) => candidates[i].id);
    const t = evalIds(ids);
    const remaining: CombinationSummary['remaining'] = [];
    for (const p of profiles) {
      const a = analyzeJourney(journey, p, { apply: accIds, mode });
      for (const s of a.stages) {
        for (const c of s.checks) {
          if (c.importance === 'essential' && c.outcome !== 'satisfied') {
            remaining.push({ profileId: p.id, stageId: s.stageId, requirementId: c.requirementId, outcome: c.outcome });
          }
        }
      }
    }
    return {
      accommodationIds: accIds,
      interventions: ids.length,
      costUnits: t.cost,
      addedMinutes: t.time,
      unmetEssential: t.ue,
      unknownEssential: t.uk,
      unmetPreferred: t.up,
      satisfiedWeight: t.sat,
      knownWeight: t.known,
      profilesFullyIncluded: t.full,
      profilesCount: profiles.length,
      conditional: t.cond > 0,
      remaining,
    };
  };

  const recIds = top[0]?.ids ?? [];
  const recommended = summarize(recIds);
  const baseline = summarize([]);
  const alternatives = top.slice(1).map((x) => summarize(x.ids));
  const strategyComparison = Object.fromEntries(
    STRATEGIES.map((s) => [s, summarize(bestPer[s]?.ids ?? [])]),
  ) as Record<OptimizationStrategy, CombinationSummary>;

  // Necessity: why each selected accommodation is in the recommendation.
  const recTotals = evalIds(recIds);
  const necessity = recIds.map((i) => {
    const a = candidates[i];
    const dependents = recIds.filter((j) => candidates[j].dependsOn.includes(a.id));
    if (dependents.length > 0) {
      return { accommodationId: a.id, reason: `Prerequisite for ${dependents.map((j) => candidates[j].label).join(', ')}.` };
    }
    const without = evalIds(recIds.filter((j) => j !== i));
    if (without.ue > recTotals.ue) {
      const lost = whatIsLost(journey, profiles, recIds.map((j) => candidates[j].id), a.id, mode, 'unmet');
      const n = plural(without.ue - recTotals.ue, 'essential requirement');
      if (mode === 'plan' && a.availability === 'unknown') {
        return { accommodationId: a.id, reason: `Conditional — the only listed option for ${n}${lost}. Its availability must be confirmed.` };
      }
      return { accommodationId: a.id, reason: `Needed — without it, ${n} would be unmet${lost}.` };
    }
    if (without.uk > recTotals.uk) {
      const lost = whatIsLost(journey, profiles, recIds.map((j) => candidates[j].id), a.id, mode, 'unknown');
      return { accommodationId: a.id, reason: `Confirms ${plural(without.uk - recTotals.uk, 'essential requirement')} that would otherwise be unverified${lost}.` };
    }
    if (without.up > recTotals.up) return { accommodationId: a.id, reason: `Meets ${plural(without.up - recTotals.up, 'additional preference')}.` };
    if (without.time > recTotals.time) return { accommodationId: a.id, reason: `Saves ${without.time - recTotals.time} minutes of modeled time.` };
    return { accommodationId: a.id, reason: 'Selected by the strategy tie-break.' };
  });

  const result: MinimumAccommodationResult = {
    strategy,
    method,
    candidatesConsidered: candidates.length,
    combinationsEvaluated: evaluatedCount,
    baseline,
    recommended,
    alternatives,
    strategyComparison,
    necessity,
    excluded,
    explanation: [],
    essentialConflictsBefore: baseline.unmetEssential + baseline.unknownEssential,
  };
  result.explanation = describeMinimum(journey, result, profiles);
  return result;
}

function plural(n: number, one: string): string {
  return `${n} ${n === 1 ? one : `${one}s`}`;
}

function whatIsLost(
  journey: Journey,
  profiles: UserProfile[],
  selected: string[],
  removeId: string,
  mode: 'plan' | 'simulation',
  kind: 'unmet' | 'unknown',
): string {
  const remaining = selected.filter((id) => id !== removeId);
  const examples: string[] = [];
  for (const p of profiles) {
    const withAll = analyzeJourney(journey, p, { apply: selected, mode });
    const without = analyzeJourney(journey, p, { apply: remaining, mode });
    for (const s of without.stages) {
      for (const c of s.checks) {
        if (c.importance !== 'essential') continue;
        const before = withAll.stages.find((x) => x.stageId === s.stageId)?.checks.find((x) => x.requirementId === c.requirementId);
        const worse = kind === 'unmet' ? c.outcome === 'unmet' && before?.outcome !== 'unmet' : c.outcome === 'unknown' && before?.outcome === 'satisfied';
        if (worse) examples.push(`${REQUIREMENT_MAP[c.requirementId].shortLabel.toLowerCase()} at "${s.stageName}"`);
      }
    }
  }
  const uniq = [...new Set(examples)].slice(0, 3);
  return uniq.length ? ` (${uniq.join('; ')})` : '';
}
