import { REQUIREMENT_MAP, activeRequirements } from './requirements';
import type {
  AlternativePath,
  AnalysisResult,
  Barrier,
  BarrierResolution,
  BarrierSeverity,
  BarrierType,
  EvidenceStatus,
  Journey,
  LexCost,
  MinimumAccommodationResult,
  OptimizationResult,
  OptimizationStrategy,
  RequirementCheck,
  RequirementId,
  StageStatus,
  UserProfile,
} from './types';

/**
 * Explanation engine: turns structured results into plain-language text.
 * Every sentence is derived from engine output — nothing is free-form generated.
 */

export const STATUS_LABELS: Record<StageStatus, string> = {
  compatible: 'Compatible with supplied information',
  accommodation: 'Accommodation needed',
  verification: 'Verification required',
  blocking: 'Blocking barrier',
};

export const STATUS_SHORT: Record<StageStatus, string> = {
  compatible: 'Compatible',
  accommodation: 'Accommodation needed',
  verification: 'Verify',
  blocking: 'Blocking',
};

export const STATUS_DESCRIPTIONS: Record<StageStatus, string> = {
  compatible: 'All selected requirements that apply here are met according to the supplied information.',
  accommodation: 'Essential requirements are met, but only with an accommodation, or a preference is not met.',
  verification: 'At least one essential requirement is not confirmed by the supplied information.',
  blocking: 'At least one essential requirement is not met. This can stop the activity.',
};

export const SEVERITY_LABELS: Record<BarrierSeverity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const BARRIER_TYPE_LABELS: Record<BarrierType, string> = {
  activity_blocking: 'Activity-blocking barrier',
  unverified_essential: 'Unverified essential requirement',
  unmet_preference: 'Unmet preference',
  minor_inconvenience: 'Minor inconvenience',
  unverified_preference: 'Unverified preference',
};

export const RESOLUTION_LABELS: Record<BarrierResolution, string> = {
  resolvable: 'Resolvable — confirmed alternative',
  conditional: 'Conditional — alternative unconfirmed',
  verify: 'Needs confirmation',
  unresolved: 'No alternative in supplied data',
};

export const RESOLUTION_SHORT: Record<BarrierResolution, string> = {
  resolvable: 'Resolvable',
  conditional: 'Conditional',
  verify: 'Needs confirmation',
  unresolved: 'No alternative',
};

export const EVIDENCE_LABELS: Record<EvidenceStatus, string> = {
  confirmed: 'Confirmed in supplied data',
  unavailable: 'Unavailable in supplied data',
  unknown: 'Unknown or unverified',
  assumed: 'Assumed for simulation only',
};

export const AVAILABILITY_LABELS: Record<string, string> = {
  available: 'Available',
  on_request: 'On request',
  unknown: 'Availability unknown',
  unavailable: 'Unavailable',
};

export const STRATEGY_LABELS: Record<OptimizationStrategy, string> = {
  min_interventions: 'Fewest interventions',
  min_cost: 'Lowest modeled cost',
  min_time: 'Least additional time',
  max_inclusion: 'Maximum modeled inclusion',
};

export const STRATEGY_DESCRIPTIONS: Record<OptimizationStrategy, string> = {
  min_interventions: 'Resolve as many essential conflicts as possible with the smallest number of accommodations.',
  min_cost: 'Resolve essential conflicts at the lowest modeled implementation cost (relative units, not currency).',
  min_time: 'Resolve essential conflicts while adding the least modeled time for the person.',
  max_inclusion: 'Resolve essential conflicts, then meet as many preferences as possible across profiles.',
};

export function formatPercent(value: number | null): string {
  return value === null ? 'n/a' : `${Math.round(value)}%`;
}

export function formatMinutes(min: number): string {
  if (min === 0) return 'No added time';
  if (min > 0) return `+${min} min`;
  return `−${Math.abs(min)} min`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function checkSentence(check: RequirementCheck, accLabels: Map<string, string>): string {
  const req = REQUIREMENT_MAP[check.requirementId];
  const via = check.viaAccommodationIds.map((id) => accLabels.get(id) ?? id);
  if (check.numeric) return check.note ?? '';
  if (check.outcome === 'satisfied') {
    if (check.via === 'stage_data') return check.note ?? `${req.label} is confirmed in the supplied information.`;
    if (check.simulated) return `${req.label} is met only under the simulation assumption that ${listJoin(via)} is provided.`;
    return `${req.label} is met through ${listJoin(via)}.`;
  }
  if (check.outcome === 'unknown') {
    if (check.conditional) return `${req.label} would be met by ${listJoin(via)}, but its availability is not confirmed.`;
    return check.note ?? `The supplied information does not say whether ${req.phrase} is available.`;
  }
  return check.note ?? `${req.label} is not available.`;
}

const LEX_REASONS = [
  (d: number) => `it leaves ${plural(d, 'fewer unresolved essential requirement', 'fewer unresolved essential requirements')}`,
  (d: number) => `it leaves ${plural(d, 'fewer unverified essential requirement', 'fewer unverified essential requirements')}`,
  (d: number) => `it meets ${plural(d, 'more preference', 'more preferences')}`,
  (d: number) => `it needs ${d} fewer minutes of modeled time`,
  (d: number) => `it needs ${plural(d, 'fewer accommodation', 'fewer accommodations')}`,
];

export function lexReason(better: LexCost, worse: LexCost): string | null {
  for (let i = 0; i < better.length; i++) {
    if (better[i] !== worse[i]) return LEX_REASONS[i](worse[i] - better[i]);
  }
  return null;
}

export function describeOptimization(journey: Journey, result: OptimizationResult, standard: AlternativePath): string[] {
  const labels = new Map(journey.accommodations.map((a) => [a.id, a.label]));
  const o = result.original;
  const rec = result.recommended;
  const r = rec.analysis;
  const lines: string[] = [];

  if (r.appliedAccommodationIds.length === 0) {
    lines.push('No accommodation in the supplied data improves this journey for the selected requirements, so the standard pathway is shown.');
  } else {
    const parts = [`The recommended pathway reduces blocking barriers from ${o.counts.blocking} to ${r.counts.blocking}`];
    if (r.counts.unverifiedEssential > 0) parts.push(`and leaves ${plural(r.counts.unverifiedEssential, 'essential requirement')} that still need verification`);
    lines.push(`${parts.join(' ')}.`);
    lines.push(
      `It uses ${plural(r.appliedAccommodationIds.length, 'accommodation')}: ${r.appliedAccommodationIds.map((id) => labels.get(id)).join('; ')}. Modeled time change: ${formatMinutes(r.addedMinutes)}.`,
    );
    const reasonVsStandard = lexReason(rec.cost, standard.cost);
    if (reasonVsStandard) lines.push(`Compared with the standard journey, ${reasonVsStandard}.`);
  }

  const next = result.alternatives[0];
  if (next) {
    const reason = lexReason(rec.cost, next.cost);
    const extra = next.accommodationIds.filter((id) => !rec.accommodationIds.includes(id)).map((id) => labels.get(id));
    const missing = rec.accommodationIds.filter((id) => !next.accommodationIds.includes(id)).map((id) => labels.get(id));
    const diff = [missing.length ? `without ${missing.join(', ')}` : '', extra.length ? `with ${extra.join(', ')}` : ''].filter(Boolean).join(' and ');
    if (reason) lines.push(`It was preferred over the next alternative (${diff || 'a different combination'}) because ${reason}.`);
    else lines.push('Other alternatives score equally on every criterion; the recommendation is the first found.');
  }

  const conditionalAccs = new Set<string>();
  for (const s of r.stages) for (const c of s.checks) if (c.conditional) c.viaAccommodationIds.forEach((id) => conditionalAccs.add(id));
  for (const id of conditionalAccs) {
    lines.push(`"${labels.get(id)}" has unknown availability, so the requirements it covers stay conditional until the provider confirms it.`);
  }
  for (const e of result.excluded) lines.push(`Not selected: ${e.reason}`);
  for (const b of r.barriers.filter((x) => x.type === 'activity_blocking')) {
    lines.push(`Still unresolved: ${lower(b.title)} during "${b.stageName}". The supplied data lists no confirmed or conditional alternative.`);
  }
  lines.push(
    `Method: ${result.method === 'dynamic-programming' ? 'dynamic programming' : 'greedy fallback'} over ${result.graph.layers} stages, ${result.graph.nodes} pathway options and ${result.graph.edges} edges (${result.statesExplored} partial paths evaluated).`,
  );
  return lines;
}

/** Narrative of the difference between two analyses (e.g. original vs simulated). */
export function impactNarrative(journey: Journey, before: AnalysisResult, after: AnalysisResult): string[] {
  const labels = new Map(journey.accommodations.map((a) => [a.id, a.label]));
  const lines: string[] = [];
  for (const sa of after.stages) {
    const sb = before.stages.find((s) => s.stageId === sa.stageId);
    if (!sb) continue;
    for (const ca of sa.checks) {
      const cb = sb.checks.find((c) => c.requirementId === ca.requirementId);
      if (!cb || cb.outcome === ca.outcome) continue;
      const req = REQUIREMENT_MAP[ca.requirementId];
      const via = listJoin(ca.viaAccommodationIds.map((id) => lower(labels.get(id) ?? id)));
      const where = `during "${sa.stageName}"`;
      if (ca.outcome === 'satisfied') {
        lines.push(
          `Providing ${via || 'the selected accommodation'} resolves the ${ca.importance} requirement for ${req.phrase} ${where}${ca.simulated ? ' (hypothetical — assumed for simulation only)' : ''}.`,
        );
      } else if (ca.outcome === 'unknown' && ca.conditional) {
        lines.push(`${capitalize(via)} could meet the ${ca.importance} requirement for ${req.phrase} ${where}, but its availability is not confirmed.`);
      } else if (ca.outcome === 'unmet' && cb.outcome === 'satisfied') {
        lines.push(`New conflict ${where}: ${ca.note ?? `${req.label} is no longer met.`}`);
      } else if (ca.outcome === 'unmet') {
        lines.push(`The ${ca.importance} requirement for ${req.phrase} ${where} is no longer met.`);
      }
    }
  }
  if (lines.length === 0 && after.appliedAccommodationIds.length > 0) {
    lines.push('The selected accommodations do not change any selected requirement in this journey.');
  }
  return lines;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function describeMinimum(journey: Journey, result: MinimumAccommodationResult, profiles: UserProfile[]): string[] {
  const labels = new Map(journey.accommodations.map((a) => [a.id, a.label]));
  const rec = result.recommended;
  const base = result.baseline;
  const lines: string[] = [];
  const scope = profiles.length === 1 ? 'the selected profile' : `${profiles.length} modeled profiles`;
  if (result.essentialConflictsBefore === 0) {
    lines.push(`There are no essential conflicts for ${scope}; the optimizer only looks at preferences.`);
  }
  if (rec.accommodationIds.length === 0) {
    lines.push(`No combination of accommodations improves the essential outcome for ${scope}.`);
  } else {
    lines.push(
      `Strategy "${STRATEGY_LABELS[result.strategy]}": ${plural(rec.interventions, 'intervention')} reduce unmet essential requirements from ${base.unmetEssential} to ${rec.unmetEssential} for ${scope}.`,
    );
  }
  if (rec.unknownEssential > 0) {
    lines.push(`${plural(rec.unknownEssential, 'essential requirement')} remain unverified — the plan is conditional until the provider confirms them.`);
  }
  for (const n of result.necessity) lines.push(`${labels.get(n.accommodationId)}: ${n.reason}`);
  for (const e of result.excluded) lines.push(`Not considered: ${e.reason}`);
  lines.push(
    `Method: ${result.method === 'exhaustive' ? 'exact search over every dependency-consistent combination' : 'greedy approximation (too many candidates for exact search)'} of ${plural(result.candidatesConsidered, 'candidate')} (${result.combinationsEvaluated} combinations evaluated).`,
  );
  return lines;
}

export interface RequestOptions {
  displayName?: string;
  barriers: Barrier[];
  includeQuestions?: boolean;
  questions?: string[];
  preferWritten?: boolean;
}

/** Editable, plain-language accommodation request, addressed generically. */
export function generateAccommodationRequest(journey: Journey, opts: RequestOptions): string {
  const labels = new Map(journey.accommodations.map((a) => [a.id, a]));
  const relevant = opts.barriers.filter((b) => b.importance === 'essential' || b.type === 'unmet_preference');
  const phrases = unique(relevant.filter((b) => b.importance === 'essential').map((b) => REQUIREMENT_MAP[b.requirementId].phrase));
  const where = [journey.organization, journey.location].filter(Boolean).join(', ');
  const lines: string[] = [];
  lines.push(`Subject: Accessibility arrangements — ${journey.title}`);
  lines.push('');
  lines.push('Hello,');
  lines.push('');
  lines.push(`I am planning to attend: ${journey.title}${where ? ` (${where})` : ''}.`);
  if (phrases.length) lines.push(`Before attending, I would like to confirm that ${listJoin(phrases)} will be available.`);
  if (relevant.length) {
    lines.push('');
    lines.push('Specifically, I would like to arrange:');
    for (const b of relevant) {
      const alt = b.alternatives.find((a) => a.availability !== 'unavailable');
      const req = REQUIREMENT_MAP[b.requirementId];
      const label = alt ? labels.get(alt.accommodationId)?.label : undefined;
      lines.push(`- ${b.stageName}: ${req.phrase}${label ? ` (for example: ${lower(label)})` : ''}.`);
    }
  }
  if (opts.includeQuestions !== false && opts.questions?.length) {
    lines.push('');
    lines.push('Could you also tell me:');
    for (const q of opts.questions) lines.push(`- ${q}`);
  }
  lines.push('');
  lines.push('If any of these cannot be arranged, please let me know which alternatives are possible.');
  if (opts.preferWritten) lines.push('Please reply in writing, for example by email.');
  lines.push('');
  lines.push('Thank you,');
  lines.push(opts.displayName?.trim() || '[Your name]');
  return lines.join('\n');
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/** Personalized questions for the provider: unknown information and unmet essentials without alternatives. */
export function providerQuestions(journey: Journey, analysis: AnalysisResult, limit = 12): string[] {
  const seen = new Set<string>();
  const out: { q: string; rank: number }[] = [];
  for (const b of analysis.barriers) {
    const needsQuestion = b.evidence === 'unknown' || b.resolution === 'unresolved' || b.resolution === 'conditional';
    if (!needsQuestion) continue;
    const req = REQUIREMENT_MAP[b.requirementId];
    const key = `${b.requirementId}:${b.stageId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let q = req.question.replace('{stage}', `"${b.stageName}"`);
    if (b.resolution === 'conditional') {
      const alt = b.alternatives.find((a) => a.availability === 'unknown');
      if (alt) q = `Can you confirm that "${alt.label}" will be available for "${b.stageName}"?`;
    }
    out.push({ q, rank: (b.importance === 'essential' ? 0 : 10) + b.stageIndex / 100 });
  }
  void journey;
  return out.sort((a, b) => a.rank - b.rank).slice(0, limit).map((x) => x.q);
}

export function profileSummary(profile: UserProfile): { essential: RequirementId[]; preferred: RequirementId[] } {
  const active = activeRequirements(profile);
  return {
    essential: active.filter((a) => a.importance === 'essential').map((a) => a.id),
    preferred: active.filter((a) => a.importance === 'preferred').map((a) => a.id),
  };
}
