import { analyzeJourney, evaluateStage, firstStageIndex, relevantAccommodations } from './accessibilityEngine';
import { describeOptimization } from './explanationEngine';
import type {
  Accommodation,
  AlternativePath,
  Journey,
  JourneyGraph,
  LexCost,
  OptimizationResult,
  PathwayOption,
  UserProfile,
} from './types';

/**
 * Graph-based journey optimizer.
 *
 * The journey is modeled as a layered directed acyclic graph: one layer per
 * stage, one node per pathway option at that stage (the standard pathway plus
 * every combination of candidate accommodations introduced at that stage).
 * Edges connect every option of a stage to every option of the next stage.
 *
 * Dynamic programming walks the layers. The DP state carries the set of
 * "global" accommodations selected so far (accommodations that span several
 * stages, are prerequisites, or have prerequisites), so cross-stage effects and
 * dependency constraints are respected exactly. Paths whose dependencies are
 * not satisfied at the end are discarded.
 *
 * Each path is ranked lexicographically:
 *   1. unresolved essential requirements (fewest first)
 *   2. unverified essential requirements
 *   3. unmet preferred requirements
 *   4. additional modeled minutes
 *   5. number of accommodations (effort)
 *
 * Unavailable accommodations are never candidates. Accommodations of unknown
 * availability may appear, but only as conditional resolutions. The user's
 * requirements are never modified.
 */

const MAX_LOCAL_FULL_ENUMERATION = 6;
const K_BEST = 6;
const STATE_LIMIT = 200_000;

export function compareLex(a: LexCost, b: LexCost): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function addLex(a: LexCost, b: LexCost): LexCost {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4]];
}

function subsets<T>(items: T[], maxSize: number): T[][] {
  const out: T[][] = [[]];
  for (const item of items) {
    const len = out.length;
    for (let i = 0; i < len; i++) {
      if (out[i].length < maxSize) out.push([...out[i], item]);
    }
  }
  return out;
}

export interface GraphBuild {
  graph: JourneyGraph;
  candidates: Accommodation[];
  introLayer: Map<string, number>;
  excluded: { accommodationId: string; reason: string }[];
}

export function buildJourneyGraph(journey: Journey, profile: UserProfile): GraphBuild {
  const relevant = relevantAccommodations(journey, profile);
  const excluded = relevant
    .filter((a) => a.availability === 'unavailable')
    .map((a) => ({ accommodationId: a.id, reason: `${a.label} is unavailable in the supplied data, so it is never selected.` }));
  const unavailableIds = new Set(excluded.map((e) => e.accommodationId));
  // A candidate whose prerequisite is unavailable can never be effective.
  const candidates = relevant.filter((a) => !unavailableIds.has(a.id) && a.dependsOn.every((d) => !unavailableIds.has(d)));
  for (const a of relevant) {
    if (!unavailableIds.has(a.id) && !candidates.includes(a)) {
      excluded.push({ accommodationId: a.id, reason: `${a.label} depends on an unavailable accommodation.` });
    }
  }

  const introLayer = new Map<string, number>();
  for (const a of candidates) introLayer.set(a.id, Math.max(0, firstStageIndex(journey, a)));

  const layers: PathwayOption[][] = journey.stages.map((stage, i) => {
    const local = candidates.filter((a) => introLayer.get(a.id) === i);
    const maxSize = local.length <= MAX_LOCAL_FULL_ENUMERATION ? local.length : 2;
    return subsets(local, maxSize).map((combo) => ({
      id: combo.length ? `${stage.id}:alt:${combo.map((c) => c.id).join('+')}` : `${stage.id}:standard`,
      stageId: stage.id,
      stageIndex: i,
      accommodationIds: combo.map((c) => c.id),
      label: combo.length ? combo.map((c) => c.label).join(' + ') : 'Standard pathway',
    }));
  });

  let edgeCount = 0;
  for (let i = 0; i + 1 < layers.length; i++) edgeCount += layers[i].length * layers[i + 1].length;
  if (layers.length) edgeCount += layers[0].length + layers[layers.length - 1].length; // source and sink edges

  return { graph: { layers, edgeCount }, candidates, introLayer, excluded };
}

interface PartialPath {
  cost: LexCost;
  selected: string[];
  pathway: PathwayOption[];
}

export function optimizeJourney(journey: Journey, profile: UserProfile): OptimizationResult {
  const original = analyzeJourney(journey, profile);
  const { graph, candidates, excluded } = buildJourneyGraph(journey, profile);
  const accById = new Map(journey.accommodations.map((a) => [a.id, a]));

  // Global accommodations: multi-stage, prerequisites, or with prerequisites.
  const dependedOn = new Set(candidates.flatMap((a) => a.dependsOn));
  const globalIds = new Set(
    candidates.filter((a) => a.stageIds.length !== 1 || a.dependsOn.length > 0 || dependedOn.has(a.id)).map((a) => a.id),
  );

  const stageCache = new Map<string, [number, number, number]>();
  const stageCost = (stageIndex: number, covering: Accommodation[]): [number, number, number] => {
    const key = `${stageIndex}|${covering.map((a) => a.id).sort().join(',')}`;
    const hit = stageCache.get(key);
    if (hit) return hit;
    const ev = evaluateStage(journey, journey.stages[stageIndex], stageIndex, profile, covering, 'plan').analysis;
    const res: [number, number, number] = [ev.unmetEssential, ev.unknownEssential, ev.unmetPreferred];
    stageCache.set(key, res);
    return res;
  };

  let method: OptimizationResult['method'] = 'dynamic-programming';
  let statesExplored = 0;
  let frontier = new Map<string, PartialPath[]>([['', [{ cost: [0, 0, 0, 0, 0], selected: [], pathway: [] }]]]);

  for (let layer = 0; layer < graph.layers.length; layer++) {
    const options = graph.layers[layer];
    const stage = journey.stages[layer];
    const next = new Map<string, PartialPath[]>();
    const work = frontier.size * options.length;
    const greedy = method === 'greedy-fallback' || statesExplored + work > STATE_LIMIT;
    if (greedy) method = 'greedy-fallback';

    for (const partials of frontier.values()) {
      for (const p of partials) {
        let bestForGreedy: PartialPath | null = null;
        for (const opt of options) {
          const selected = [...p.selected, ...opt.accommodationIds];
          const covering = selected.map((id) => accById.get(id)!).filter((a) => a.stageIds.includes(stage.id));
          const [ue, uk, up] = stageCost(layer, covering);
          const minutes = opt.accommodationIds.reduce((s, id) => s + (accById.get(id)?.timeCostMinutes ?? 0), 0);
          const cost = addLex(p.cost, [ue, uk, up, minutes, opt.accommodationIds.length]);
          const candidate: PartialPath = { cost, selected, pathway: [...p.pathway, opt] };
          statesExplored++;
          if (greedy) {
            if (!bestForGreedy || compareLex(cost, bestForGreedy.cost) < 0) bestForGreedy = candidate;
            continue;
          }
          const key = selected.filter((id) => globalIds.has(id)).sort().join(',');
          const list = next.get(key) ?? [];
          list.push(candidate);
          list.sort((a, b) => compareLex(a.cost, b.cost));
          if (list.length > K_BEST) list.length = K_BEST;
          next.set(key, list);
        }
        if (greedy && bestForGreedy) {
          const key = bestForGreedy.selected.join(',');
          next.set(key, [bestForGreedy]);
        }
      }
    }
    frontier = next;
  }

  // Collect complete paths whose dependencies are satisfied.
  let complete: PartialPath[] = [];
  for (const partials of frontier.values()) {
    for (const p of partials) {
      const sel = new Set(p.selected);
      if (p.selected.every((id) => accById.get(id)!.dependsOn.every((d) => sel.has(d)))) complete.push(p);
    }
  }
  if (method === 'greedy-fallback') {
    // Repair dependencies greedily by adding missing prerequisites.
    complete = [...frontier.values()].flat().map((p) => {
      const sel = new Set(p.selected);
      for (const id of p.selected) for (const d of accById.get(id)!.dependsOn) sel.add(d);
      return { ...p, selected: [...sel] };
    });
  }

  // Exact re-evaluation of each distinct selection with the full engine.
  const seen = new Set<string>();
  const evaluated: AlternativePath[] = [];
  const sorted = complete.sort((a, b) => compareLex(a.cost, b.cost));
  for (const p of sorted) {
    const key = [...p.selected].sort().join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const analysis = analyzeJourney(journey, profile, { apply: p.selected, mode: 'plan' });
    const cost = costOf(analysis);
    evaluated.push({
      rank: 0,
      accommodationIds: analysis.appliedAccommodationIds,
      cost,
      conditional: analysis.counts.conditionalResolutions > 0,
      analysis,
      pathway: padPathway(journey, p.pathway),
    });
    if (evaluated.length >= K_BEST) break;
  }
  const standard: AlternativePath = {
    rank: 0,
    accommodationIds: [],
    cost: costOf(original),
    conditional: false,
    analysis: original,
    pathway: journey.stages.map((s, i) => ({ id: `${s.id}:standard`, stageId: s.id, stageIndex: i, accommodationIds: [], label: 'Standard pathway' })),
  };
  if (evaluated.length === 0) evaluated.push(standard);
  evaluated.sort((a, b) => compareLex(a.cost, b.cost));
  evaluated.forEach((e, i) => (e.rank = i + 1));

  const recommended = evaluated[0];
  const alternatives = evaluated.slice(1);
  const remainingBlockers = recommended.analysis.barriers.filter((b) => b.type === 'activity_blocking' || b.type === 'unverified_essential');

  const result: OptimizationResult = {
    method,
    graph: { layers: graph.layers.length, nodes: graph.layers.reduce((s, l) => s + l.length, 0), edges: graph.edgeCount },
    statesExplored,
    original,
    recommended,
    alternatives,
    remainingBlockers,
    additionalMinutes: recommended.analysis.addedMinutes,
    accommodationsRequired: recommended.accommodationIds,
    compatibilityBefore: original.compatibility,
    compatibilityAfter: recommended.analysis.compatibility,
    evidenceCoverageBefore: original.evidenceCoverage,
    evidenceCoverageAfter: recommended.analysis.evidenceCoverage,
    excluded,
    explanation: [],
  };
  result.explanation = describeOptimization(journey, result, standard);
  return result;
}

export function costOf(analysis: { stages: { unmetEssential: number; unknownEssential: number; unmetPreferred: number }[]; addedMinutes: number; appliedAccommodationIds: string[] }): LexCost {
  let ue = 0;
  let uk = 0;
  let up = 0;
  for (const s of analysis.stages) {
    ue += s.unmetEssential;
    uk += s.unknownEssential;
    up += s.unmetPreferred;
  }
  return [ue, uk, up, analysis.addedMinutes, analysis.appliedAccommodationIds.length];
}

function padPathway(journey: Journey, pathway: PathwayOption[]): PathwayOption[] {
  return journey.stages.map(
    (s, i) => pathway.find((p) => p.stageIndex === i) ?? { id: `${s.id}:standard`, stageId: s.id, stageIndex: i, accommodationIds: [], label: 'Standard pathway' },
  );
}
