import { analyzeJourney } from '../accessibilityEngine';
import { buildJourneyGraph, compareLex, costOf, optimizeJourney } from '../journeyOptimizer';
import { minimumAccommodations } from '../minimumAccommodation';
import { DEFAULT_PROFILE, REQUIREMENTS, SYNTHETIC_PROFILES } from '../requirements';
import { DEMO_SCENARIOS } from '../scenarios';
import { extractFromText } from '../textIntelligence';
import type { Accommodation, Journey, LexCost, RequirementId, StageKind, UserProfile } from '../types';
import { INDEPENDENT_EXTRACTION_CASES } from './independentCases';
import { CLASSIFICATION_CASES, EXTRACTION_CASES, HELDOUT_EXTRACTION_CASES, miniAcc, miniJourney, miniProfile, miniStage } from './cases';
import type { ExtractionCase } from './cases';

/**
 * Benchmark runner. Every number it reports is measured by executing the
 * engine — nothing is hard-coded. It runs in Node (Vitest) and in the browser
 * (Help & Methodology → Evaluation).
 */

export interface CaseOutcome {
  id: string;
  description: string;
  passed: boolean;
  detail: string;
}

export interface BenchmarkReport {
  generatedAt: string;
  durationMs: number;
  classification: { passed: number; total: number; cases: CaseOutcome[] };
  criticalFailure: { passed: number; total: number };
  unknownHandling: { passed: number; total: number; detail: string };
  extraction: ExtractionScore;
  extractionHeldOut: ExtractionScore;
  /** Written before the v2 rules by the same developer; not blind. */
  extractionIndependent: ExtractionScore;
  optimizer: {
    scenarioPairs: number;
    randomScenarios: number;
    dpOptimal: number;
    dpTotal: number;
    minimumOptimal: number;
    minimumTotal: number;
    neverUnavailable: boolean;
    dependenciesSatisfied: boolean;
    requirementsUnchanged: boolean;
    failures: string[];
  };
}

export interface ExtractionScore {
  cases: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
  misses: { id: string; missed: string[]; extra: string[] }[];
}

export function scoreExtraction(list: ExtractionCase[]): ExtractionScore {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const misses: ExtractionScore['misses'] = [];
  for (const c of list) {
    const r = extractFromText(c.text);
    const predicted = new Set(r.findings.map((f) => `${f.requirementId}:${f.kind === 'accommodation' ? 'alternative' : f.status}`));
    const expected = new Set(c.expected.map((e) => `${e.req}:${e.status}`));
    const missed = [...expected].filter((e) => !predicted.has(e));
    const extra = [...predicted].filter((p) => !expected.has(p));
    tp += [...expected].filter((e) => predicted.has(e)).length;
    fp += extra.length;
    fn += missed.length;
    if (missed.length || extra.length) misses.push({ id: c.id, missed, extra });
  }
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { cases: list.length, truePositives: tp, falsePositives: fp, falseNegatives: fn, precision, recall, f1, misses };
}

// Deterministic PRNG (mulberry32) so the random benchmark is reproducible.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: StageKind[] = ['travel', 'entry', 'registration', 'waiting', 'activity', 'navigation', 'social', 'exit'];
const NON_NUMERIC = REQUIREMENTS.filter((r) => !r.numeric).map((r) => r.id);

export function randomScenario(seed: number): { journey: Journey; profile: UserProfile } {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const stageCount = 2 + Math.floor(r() * 4);
  const stages = Array.from({ length: stageCount }, (_, i) => {
    const kind = pick(KINDS);
    const attrs: [RequirementId, 'confirmed' | 'unavailable' | 'unknown'][] = [];
    const n = 2 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const req = pick(NON_NUMERIC);
      if (attrs.some((a) => a[0] === req)) continue;
      attrs.push([req, pick(['confirmed', 'unavailable', 'unavailable', 'unknown'] as const)]);
    }
    return miniStage(`s${i}`, kind, attrs, { waitMinutes: r() < 0.5 ? Math.floor(r() * 50) : null, walkMeters: r() < 0.5 ? Math.floor(r() * 500) : null, required: r() < 0.85 });
  });
  const accCount = 2 + Math.floor(r() * 7);
  const accs: Accommodation[] = [];
  for (let k = 0; k < accCount; k++) {
    const stageIds = [...new Set([pick(stages).id, ...(r() < 0.25 ? [pick(stages).id] : [])])];
    const resolves = [...new Set(Array.from({ length: 1 + Math.floor(r() * 3) }, () => pick(NON_NUMERIC)))];
    const deps = k > 0 && r() < 0.25 ? [accs[Math.floor(r() * accs.length)].id] : [];
    accs.push(
      miniAcc(`a${k}`, stageIds, resolves, pick(['available', 'on_request', 'unknown', 'unavailable'] as const), {
        timeCostMinutes: Math.floor(r() * 40) - 10,
        costUnits: 1 + Math.floor(r() * 6),
        dependsOn: deps,
        effects: r() < 0.2 ? { waitMinutes: Math.floor(r() * 20) } : r() < 0.15 ? { walkMetersDelta: Math.floor(r() * 400) - 200 } : undefined,
      }),
    );
  }
  const prefs: Partial<Record<RequirementId, 'essential' | 'preferred'>> = {};
  const reqCount = 2 + Math.floor(r() * 5);
  for (let k = 0; k < reqCount; k++) prefs[pick(NON_NUMERIC)] = r() < 0.5 ? 'essential' : 'preferred';
  const limits: Partial<UserProfile['limits']> = {};
  if (r() < 0.4) {
    prefs.limit_wait = r() < 0.5 ? 'essential' : 'preferred';
    limits.maxWaitMinutes = 10 + Math.floor(r() * 30);
  }
  if (r() < 0.3) {
    prefs.limit_walk = r() < 0.5 ? 'essential' : 'preferred';
    limits.maxWalkMeters = 100 + Math.floor(r() * 300);
  }
  return { journey: miniJourney(stages, accs), profile: miniProfile(prefs, limits) };
}

/** All dependency-closed subsets of the given candidates. */
function closedSubsets(cands: Accommodation[]): string[][] {
  const out: string[][] = [];
  const n = cands.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const ids = cands.filter((_, i) => (mask >> i) & 1).map((a) => a.id);
    const set = new Set(ids);
    if (cands.every((a, i) => !((mask >> i) & 1) || a.dependsOn.every((d) => set.has(d)))) out.push(ids);
  }
  return out;
}

function bruteForceBest(journey: Journey, profile: UserProfile, cands: Accommodation[]): LexCost {
  let best: LexCost | null = null;
  for (const ids of closedSubsets(cands)) {
    const cost = costOf(analyzeJourney(journey, profile, { apply: ids, mode: 'plan' }));
    if (!best || compareLex(cost, best) < 0) best = cost;
  }
  return best!;
}

function bruteForceMinimum(journey: Journey, profile: UserProfile, cands: Accommodation[]): number[] {
  let best: number[] | null = null;
  for (const ids of closedSubsets(cands)) {
    const a = analyzeJourney(journey, profile, { apply: ids, mode: 'plan' });
    const c = costOf(a);
    const units = ids.reduce((s, id) => s + (journey.accommodations.find((x) => x.id === id)?.costUnits ?? 0), 0);
    const obj = [c[0], c[1], ids.length, units, c[3]];
    if (!best || compareLex(obj as LexCost, best as LexCost) < 0) best = obj;
  }
  return best!;
}

function close(a: number | null | undefined, b: number | null | undefined): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return a === b || (a == null && b == null);
  return Math.abs(a - b) < 0.05;
}

export function runBenchmark(options: { randomScenarios?: number } = {}): BenchmarkReport {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  // 1. Classification and critical failure detection.
  const cases: CaseOutcome[] = CLASSIFICATION_CASES.map((c) => {
    const a = analyzeJourney(c.journey, c.profile, { apply: c.apply, mode: c.mode });
    const got = {
      status: a.status,
      blocking: a.counts.blocking,
      unverifiedEssential: a.counts.unverifiedEssential,
      criticalFailurePoints: a.counts.criticalFailurePoints,
      completable: a.completable,
      compatibility: a.compatibility,
      simulatedAssumptions: a.counts.simulatedAssumptions,
      minor: a.counts.minor,
    };
    const mismatches: string[] = [];
    for (const [k, v] of Object.entries(c.expected)) {
      const g = got[k as keyof typeof got];
      const ok = typeof v === 'number' || v === null ? close(g as number | null, v as number | null) : g === v;
      if (!ok) mismatches.push(`${k}: expected ${String(v)}, got ${typeof g === 'number' ? Math.round(g * 10) / 10 : String(g)}`);
    }
    return { id: c.id, description: c.description, passed: mismatches.length === 0, detail: mismatches.join('; ') || 'as expected' };
  });
  const cfCases = CLASSIFICATION_CASES.filter((c) => c.expected.blocking > 0);
  const cfPassed = cfCases.filter((c) => {
    const a = analyzeJourney(c.journey, c.profile, { apply: c.apply, mode: c.mode });
    return a.counts.criticalFailurePoints === c.expected.criticalFailurePoints && a.completable === c.expected.completable;
  }).length;

  // 2. Unknown handling: a journey with no stage information must never be "compatible".
  let unknownPassed = 0;
  let unknownTotal = 0;
  for (const profile of [DEFAULT_PROFILE, ...SYNTHETIC_PROFILES]) {
    for (const j of DEMO_SCENARIOS) {
      unknownTotal++;
      const blank: Journey = { ...j, stages: j.stages.map((s) => ({ ...s, attributes: [], waitMinutes: null, walkMeters: null })), accommodations: [] };
      const a = analyzeJourney(blank, profile);
      const hasEssential = Object.values(profile.preferences).includes('essential');
      const ok = a.compatibility === null && (hasEssential ? a.status === 'verification' : a.status !== 'blocking') && a.counts.blocking === 0;
      if (ok) unknownPassed++;
    }
  }

  // 3. Text extraction: precision / recall over (requirement, status) pairs.
  const extraction = scoreExtraction(EXTRACTION_CASES);
  const extractionHeldOut = scoreExtraction(HELDOUT_EXTRACTION_CASES);
  const extractionIndependent = scoreExtraction(INDEPENDENT_EXTRACTION_CASES);

  // 4. Optimizer correctness against brute force.
  const failures: string[] = [];
  let dpOptimal = 0;
  let dpTotal = 0;
  let minOptimal = 0;
  let minTotal = 0;
  let neverUnavailable = true;
  let dependenciesSatisfied = true;
  let requirementsUnchanged = true;
  const pairs: { journey: Journey; profile: UserProfile; label: string }[] = [];
  for (const j of DEMO_SCENARIOS) for (const p of [DEFAULT_PROFILE, ...SYNTHETIC_PROFILES]) pairs.push({ journey: j, profile: p, label: `${j.id}/${p.id}` });
  const randomCount = options.randomScenarios ?? 150;
  for (let seed = 1; seed <= randomCount; seed++) {
    const { journey, profile } = randomScenario(seed);
    pairs.push({ journey, profile, label: `random#${seed}` });
  }
  for (const { journey, profile, label } of pairs) {
    const before = JSON.stringify(profile);
    const { candidates } = buildJourneyGraph(journey, profile);
    if (candidates.length > 12) continue; // brute force would be too slow; skipped, not counted
    const opt = optimizeJourney(journey, profile);
    const best = bruteForceBest(journey, profile, candidates);
    dpTotal++;
    if (compareLex(opt.recommended.cost, best) === 0) dpOptimal++;
    else failures.push(`DP ${label}: got [${opt.recommended.cost}] vs optimum [${best}]`);
    const accById = new Map(journey.accommodations.map((a) => [a.id, a]));
    if (opt.recommended.accommodationIds.some((id) => accById.get(id)?.availability === 'unavailable')) neverUnavailable = false;
    const sel = new Set(opt.recommended.accommodationIds);
    if (opt.recommended.accommodationIds.some((id) => accById.get(id)!.dependsOn.some((d) => !sel.has(d)))) dependenciesSatisfied = false;

    const min = minimumAccommodations(journey, [profile], { strategy: 'min_interventions' });
    const minBest = bruteForceMinimum(journey, profile, candidates);
    const got = [min.recommended.unmetEssential, min.recommended.unknownEssential, min.recommended.interventions, min.recommended.costUnits, min.recommended.addedMinutes];
    minTotal++;
    if (compareLex(got as LexCost, minBest as LexCost) === 0) minOptimal++;
    else failures.push(`MIN ${label}: got [${got}] vs optimum [${minBest}]`);
    if (min.recommended.accommodationIds.some((id) => accById.get(id)?.availability === 'unavailable')) neverUnavailable = false;
    if (JSON.stringify(profile) !== before) requirementsUnchanged = false;
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    generatedAt: new Date().toISOString(),
    durationMs: Math.round(t1 - t0),
    classification: { passed: cases.filter((c) => c.passed).length, total: cases.length, cases },
    criticalFailure: { passed: cfPassed, total: cfCases.length },
    unknownHandling: { passed: unknownPassed, total: unknownTotal, detail: 'Each demo journey with all stage information removed, for every preset and synthetic profile.' },
    extraction,
    extractionHeldOut,
    extractionIndependent,
    optimizer: {
      scenarioPairs: DEMO_SCENARIOS.length * (SYNTHETIC_PROFILES.length + 1),
      randomScenarios: randomCount,
      dpOptimal,
      dpTotal,
      minimumOptimal: minOptimal,
      minimumTotal: minTotal,
      neverUnavailable,
      dependenciesSatisfied,
      requirementsUnchanged,
      failures: failures.slice(0, 20),
    },
  };
}
