import { analyzeJourney, withDependencies } from './accessibilityEngine';
import type { Accommodation, AnalysisResult, Effort, Journey, UserProfile } from './types';

/**
 * Organization simulation: how service improvements change outcomes across
 * predefined synthetic profiles. No real user data is involved.
 *
 * Enabled improvements are applied in simulation mode — they are hypothetical
 * changes to the service, not verified facts.
 */

export type Priority = 'High' | 'Medium' | 'Low' | 'No modeled impact';

export interface ProfileOutcome {
  profile: UserProfile;
  before: AnalysisResult;
  after: AnalysisResult;
}

export interface ImprovementImpact {
  accommodation: Accommodation;
  enabled: boolean;
  /** Synthetic profiles with at least one requirement newly met. */
  profilesAffected: number;
  essentialResolved: number;
  preferredResolved: number;
  /** Profiles whose blocking barriers all disappear. */
  profilesUnblocked: number;
  /** (5 × essential + 2 × preferred) per modeled cost unit. */
  score: number;
  priority: Priority;
  effort: Effort;
  costUnits: number;
}

export interface OrganizationSummary {
  outcomes: ProfileOutcome[];
  impacts: ImprovementImpact[];
  profilesAffectedBefore: number;
  profilesBlockedBefore: number;
  profilesBlockedAfter: number;
  blockingBefore: number;
  blockingAfter: number;
  profilesCompletableAfter: number;
  potentialImprovements: number;
  enabledIds: string[];
}

function essentialSatisfied(a: AnalysisResult): Set<string> {
  const out = new Set<string>();
  for (const s of a.stages) for (const c of s.checks) if (c.outcome === 'satisfied') out.add(`${c.importance}|${s.stageId}|${c.requirementId}`);
  return out;
}

function diff(before: AnalysisResult, after: AnalysisResult): { essential: number; preferred: number } {
  const b = essentialSatisfied(before);
  const a = essentialSatisfied(after);
  let essential = 0;
  let preferred = 0;
  for (const key of a) {
    if (b.has(key)) continue;
    if (key.startsWith('essential|')) essential++;
    else preferred++;
  }
  return { essential, preferred };
}

export function analyzeOrganization(journey: Journey, profiles: UserProfile[], enabled: string[]): OrganizationSummary {
  const enabledIds = withDependencies(journey, enabled);
  const outcomes: ProfileOutcome[] = profiles.map((profile) => ({
    profile,
    before: analyzeJourney(journey, profile),
    after: analyzeJourney(journey, profile, { apply: enabledIds, mode: 'simulation' }),
  }));

  const impacts: ImprovementImpact[] = journey.accommodations
    // Journey-level prerequisites (no stage) are not ranked alone; they are added automatically when needed.
    .filter((a) => a.stageIds.length > 0)
    .map((acc) => {
      const isEnabled = enabledIds.includes(acc.id);
      // Marginal effect: adding it (if off) or removing it (if on).
      const withIt = withDependencies(journey, [...enabledIds, acc.id]);
      const withoutIt = enabledIds.filter((id) => id !== acc.id && !journey.accommodations.find((x) => x.id === id)?.dependsOn.includes(acc.id));
      let essentialResolved = 0;
      let preferredResolved = 0;
      let profilesAffected = 0;
      let profilesUnblocked = 0;
      for (const p of profiles) {
        const lo = analyzeJourney(journey, p, { apply: withoutIt, mode: 'simulation' });
        const hi = analyzeJourney(journey, p, { apply: withIt, mode: 'simulation' });
        const d = diff(lo, hi);
        essentialResolved += d.essential;
        preferredResolved += d.preferred;
        if (d.essential + d.preferred > 0) profilesAffected++;
        if (lo.counts.blocking > 0 && hi.counts.blocking === 0) profilesUnblocked++;
      }
      const value = 5 * essentialResolved + 2 * preferredResolved;
      const score = value / Math.max(1, acc.costUnits);
      let priority: Priority = 'No modeled impact';
      if (profilesUnblocked >= 1 || (essentialResolved > 0 && profilesAffected >= 2)) priority = 'High';
      else if (essentialResolved > 0 || preferredResolved >= 3) priority = 'Medium';
      else if (preferredResolved > 0) priority = 'Low';
      return {
        accommodation: acc,
        enabled: isEnabled,
        profilesAffected,
        essentialResolved,
        preferredResolved,
        profilesUnblocked,
        score,
        priority,
        effort: acc.effort,
        costUnits: acc.costUnits,
      };
    });

  const prRank: Record<Priority, number> = { High: 0, Medium: 1, Low: 2, 'No modeled impact': 3 };
  impacts.sort((a, b) => prRank[a.priority] - prRank[b.priority] || b.score - a.score || a.costUnits - b.costUnits);

  return {
    outcomes,
    impacts,
    profilesAffectedBefore: outcomes.filter((o) => o.before.counts.total > 0).length,
    profilesBlockedBefore: outcomes.filter((o) => o.before.counts.blocking > 0).length,
    profilesBlockedAfter: outcomes.filter((o) => o.after.counts.blocking > 0).length,
    blockingBefore: outcomes.reduce((s, o) => s + o.before.counts.blocking, 0),
    blockingAfter: outcomes.reduce((s, o) => s + o.after.counts.blocking, 0),
    profilesCompletableAfter: outcomes.filter((o) => o.after.completable).length,
    potentialImprovements: impacts.filter((i) => i.priority !== 'No modeled impact' && !i.enabled).length,
    enabledIds,
  };
}
