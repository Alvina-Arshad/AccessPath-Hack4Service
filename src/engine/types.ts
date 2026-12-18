/**
 * AccessPath — core data model.
 *
 * Everything in the engine is deterministic and rule-based. Nothing here is
 * machine learning: results are fully traceable to the supplied scenario data
 * and the requirements a person selected.
 */

export type Importance = 'essential' | 'preferred' | 'not_required';
export type ActiveImportance = Exclude<Importance, 'not_required'>;

export type RequirementCategory = 'mobility' | 'sensory' | 'communication' | 'cognitive' | 'visual' | 'limits';

export type StageKind = 'travel' | 'entry' | 'registration' | 'waiting' | 'activity' | 'navigation' | 'social' | 'exit';

export const REQUIREMENT_IDS = [
  // Mobility
  'step_free_access',
  'accessible_restroom',
  'seating',
  'reduced_walking',
  'accessible_desk',
  'avoid_standing',
  // Sensory
  'quiet_environment',
  'reduced_visual_stimulation',
  'predictable_lighting',
  'reduced_crowds',
  // Communication
  'written_announcements',
  'captioned_instructions',
  'plain_language',
  'visual_guidance',
  'text_communication',
  // Cognitive and executive support
  'predictable_schedule',
  'step_by_step',
  'processing_time',
  'advance_information',
  'clear_navigation',
  // Visual accessibility
  'high_contrast_signage',
  'screen_reader_documents',
  'large_print',
  // Numeric limits (evaluated against stage waiting time / walking distance)
  'limit_wait',
  'limit_walk',
] as const;

export type RequirementId = (typeof REQUIREMENT_IDS)[number];

export interface AccessibilityRequirement {
  id: RequirementId;
  label: string;
  shortLabel: string;
  category: RequirementCategory;
  /** What the requirement means, in plain language. */
  description: string;
  /** Generic, non-medical explanation of the consequence when unmet. */
  whyItMatters: string;
  /** Stage kinds where this requirement is relevant by default. */
  appliesTo: StageKind[];
  /** Noun phrase used in generated sentences, e.g. "step-free access". */
  phrase: string;
  /** Question template for a service provider. `{stage}` is replaced. */
  question: string;
  /** Numeric limit requirements are evaluated against stage values. */
  numeric?: 'wait' | 'walk';
}

/**
 * Evidence status for a requirement at a stage.
 * - confirmed:   the supplied data states the requirement is met
 * - unavailable: the supplied data states it is not met
 * - unknown:     not stated / not verified (never treated as accessible)
 * - assumed:     assumed available for simulation only (hypothetical)
 */
export type EvidenceStatus = 'confirmed' | 'unavailable' | 'unknown' | 'assumed';

export interface AccessibilityAttribute {
  requirementId: RequirementId;
  status: EvidenceStatus | 'not_applicable';
  /** Short factual description, e.g. "Main entrance requires 9 steps". */
  note?: string;
  /** Where the information came from. */
  source?: string;
}

export interface UserPreference {
  requirementId: RequirementId;
  importance: Importance;
}

export interface ProfileLimits {
  /** Maximum acceptable waiting time per stage, in minutes. */
  maxWaitMinutes: number | null;
  /** Maximum acceptable walking distance per stage, in metres. */
  maxWalkMeters: number | null;
}

export interface UserProfile {
  id: string;
  name: string;
  presetId: string;
  preferences: Partial<Record<RequirementId, Importance>>;
  limits: ProfileLimits;
  /** Optional, user-chosen. Never a diagnosis. */
  displayName?: string;
  updatedAt?: string;
}

export interface JourneyStage {
  id: string;
  name: string;
  kind: StageKind;
  description: string;
  /** Expected waiting time at this stage in minutes; null = unknown. */
  waitMinutes: number | null;
  /** Walking distance within this stage in metres; null = unknown. */
  walkMeters: number | null;
  /** Completing this stage is necessary to complete the activity. */
  required: boolean;
  /** Stage ids that must be completed before this stage can be reached. */
  dependsOn: string[];
  attributes: AccessibilityAttribute[];
}

export type AccommodationAvailability = 'available' | 'on_request' | 'unknown' | 'unavailable';
export type Effort = 'low' | 'medium' | 'high';

export interface AccommodationEffects {
  /** Replaces the waiting time at affected stages (e.g. scheduled slots). */
  waitMinutes?: number;
  /** Added to (or, if negative, removed from) walking distance at affected stages. */
  walkMetersDelta?: number;
}

export interface Accommodation {
  id: string;
  label: string;
  description: string;
  /** Stages where the accommodation applies. Empty = journey-level prerequisite. */
  stageIds: string[];
  /** Requirements this accommodation satisfies at its stages. */
  resolves: RequirementId[];
  availability: AccommodationAvailability;
  /** Modeled additional time for the person, in minutes (negative = time saved). */
  timeCostMinutes: number;
  /** Modeled implementation effort for the service provider. */
  effort: Effort;
  /** Modeled relative implementation cost (unitless, 1–10). Not a currency. */
  costUnits: number;
  /** Other accommodations that must also be arranged. */
  dependsOn: string[];
  effects?: AccommodationEffects;
  /** Days of notice the provider asks for, if any. */
  requestLeadDays?: number;
  source: string;
}

export type ActivityType = 'examination' | 'interview' | 'appointment' | 'conference' | 'custom';
export type JourneyOrigin = 'builtin' | 'saved' | 'imported' | 'extracted';

export interface Journey {
  schemaVersion: 1;
  id: string;
  title: string;
  activityType: ActivityType;
  organization: string;
  location: string;
  description: string;
  /** True for fictional demonstration data. */
  isDemo: boolean;
  dataNotice: string;
  origin: JourneyOrigin;
  stages: JourneyStage[];
  accommodations: Accommodation[];
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Analysis results
// ---------------------------------------------------------------------------

export type CheckOutcome = 'satisfied' | 'unmet' | 'unknown';
export type CheckVia = 'stage_data' | 'accommodation' | 'simulation';

export interface RequirementCheck {
  requirementId: RequirementId;
  importance: ActiveImportance;
  weight: number;
  /** Evidence from the stage data before any accommodation. */
  baseStatus: EvidenceStatus;
  outcome: CheckOutcome;
  via: CheckVia;
  viaAccommodationIds: string[];
  /** Satisfied only if an accommodation of unknown availability is provided. */
  conditional: boolean;
  /** Relies on an accommodation assumed for simulation only. */
  simulated: boolean;
  note?: string;
  source?: string;
  numeric?: { value: number | null; limit: number; unit: 'min' | 'm' };
}

export type StageStatus = 'compatible' | 'accommodation' | 'verification' | 'blocking';

export interface WeightTotals {
  satisfied: number;
  known: number;
  total: number;
}

export interface StageAnalysis {
  stageId: string;
  stageName: string;
  stageIndex: number;
  kind: StageKind;
  required: boolean;
  status: StageStatus;
  checks: RequirementCheck[];
  weights: WeightTotals;
  /** null when no known applicable weight exists (division by zero). */
  compatibility: number | null;
  /** null when no applicable requirement exists. */
  evidenceCoverage: number | null;
  unmetEssential: number;
  unknownEssential: number;
  unmetPreferred: number;
  unknownPreferred: number;
  appliedAccommodationIds: string[];
  addedMinutes: number;
  effectiveWaitMinutes: number | null;
  effectiveWalkMeters: number | null;
  /** False when an upstream stage this one depends on is blocked. */
  reachable: boolean;
  blockedByStageIds: string[];
}

/**
 * activity_blocking:     essential requirement unmet — can stop the activity
 * unverified_essential:  essential requirement not confirmed by the supplied data
 * unmet_preference:      preferred requirement unmet
 * minor_inconvenience:   preferred numeric limit exceeded by 25% or less
 * unverified_preference: preferred requirement not confirmed by the supplied data
 */
export type BarrierType =
  | 'activity_blocking'
  | 'unverified_essential'
  | 'unmet_preference'
  | 'minor_inconvenience'
  | 'unverified_preference';
export type BarrierSeverity = 'critical' | 'high' | 'medium' | 'low';
export type BarrierResolution = 'resolvable' | 'conditional' | 'verify' | 'unresolved';

export interface BarrierAlternative {
  accommodationId: string;
  label: string;
  availability: AccommodationAvailability;
  timeCostMinutes: number;
  dependsOn: string[];
}

export interface Barrier {
  id: string;
  stageId: string;
  stageName: string;
  stageIndex: number;
  requirementId: RequirementId;
  importance: ActiveImportance;
  type: BarrierType;
  severity: BarrierSeverity;
  title: string;
  problem: string;
  whyItMatters: string;
  evidence: EvidenceStatus;
  source: string;
  alternatives: BarrierAlternative[];
  resolution: BarrierResolution;
  nextAction: string;
  /** Can prevent completion of the whole activity. */
  criticalFailurePoint: boolean;
  /** Stages that cannot be reached while this barrier is unresolved. */
  downstreamStageIds: string[];
}

export interface AnalysisCounts {
  total: number;
  blocking: number;
  unverifiedEssential: number;
  preferenceConflicts: number;
  minor: number;
  resolvable: number;
  criticalFailurePoints: number;
  unknownRequirements: number;
  simulatedAssumptions: number;
  conditionalResolutions: number;
}

export interface AnalysisOptions {
  /** Accommodation ids to apply. */
  apply?: string[];
  /**
   * plan: applied accommodations use their real availability (unknown → conditional,
   *       unavailable → ignored).
   * simulation: accommodations that are not confirmed are assumed for simulation only.
   */
  mode?: 'plan' | 'simulation';
  /** Treat dependencies of applied accommodations as satisfied (used inside the optimizer). */
  assumeDependencies?: boolean;
}

export interface AnalysisResult {
  journeyId: string;
  profileId: string;
  mode: 'plan' | 'simulation';
  status: StageStatus;
  stages: StageAnalysis[];
  barriers: Barrier[];
  weights: WeightTotals;
  compatibility: number | null;
  evidenceCoverage: number | null;
  counts: AnalysisCounts;
  activeRequirementCount: number;
  addedMinutes: number;
  appliedAccommodationIds: string[];
  ineffectiveAccommodations: { accommodationId: string; reason: string }[];
  /** False when a blocking barrier affects a required stage (directly or upstream). */
  completable: boolean;
  emptyReason?: 'no_requirements' | 'no_stages' | 'no_applicable';
}

// ---------------------------------------------------------------------------
// Optimization results
// ---------------------------------------------------------------------------

/** Lexicographic cost: [unmet essential, unverified essential, unmet preferred, minutes, interventions]. */
export type LexCost = [number, number, number, number, number];

export interface PathwayOption {
  id: string;
  stageId: string;
  stageIndex: number;
  /** Accommodations introduced at this stage. */
  accommodationIds: string[];
  label: string;
}

export interface JourneyGraph {
  layers: PathwayOption[][];
  edgeCount: number;
}

export interface AlternativePath {
  rank: number;
  accommodationIds: string[];
  cost: LexCost;
  conditional: boolean;
  analysis: AnalysisResult;
  /** One pathway option per stage. */
  pathway: PathwayOption[];
}

export interface OptimizationResult {
  method: 'dynamic-programming' | 'greedy-fallback';
  graph: { layers: number; nodes: number; edges: number };
  statesExplored: number;
  original: AnalysisResult;
  recommended: AlternativePath;
  alternatives: AlternativePath[];
  remainingBlockers: Barrier[];
  additionalMinutes: number;
  accommodationsRequired: string[];
  compatibilityBefore: number | null;
  compatibilityAfter: number | null;
  evidenceCoverageBefore: number | null;
  evidenceCoverageAfter: number | null;
  excluded: { accommodationId: string; reason: string }[];
  explanation: string[];
}

export type OptimizationStrategy = 'min_interventions' | 'min_cost' | 'min_time' | 'max_inclusion';

export interface CombinationSummary {
  accommodationIds: string[];
  interventions: number;
  costUnits: number;
  addedMinutes: number;
  unmetEssential: number;
  unknownEssential: number;
  unmetPreferred: number;
  satisfiedWeight: number;
  knownWeight: number;
  profilesFullyIncluded: number;
  profilesCount: number;
  conditional: boolean;
  remaining: { profileId: string; stageId: string; requirementId: RequirementId; outcome: CheckOutcome }[];
}

export interface MinimumAccommodationResult {
  strategy: OptimizationStrategy;
  method: 'exhaustive' | 'greedy';
  candidatesConsidered: number;
  combinationsEvaluated: number;
  baseline: CombinationSummary;
  recommended: CombinationSummary;
  alternatives: CombinationSummary[];
  strategyComparison: Record<OptimizationStrategy, CombinationSummary>;
  necessity: { accommodationId: string; reason: string }[];
  excluded: { accommodationId: string; reason: string }[];
  explanation: string[];
  essentialConflictsBefore: number;
}
