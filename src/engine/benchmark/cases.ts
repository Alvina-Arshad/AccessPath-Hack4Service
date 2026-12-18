import type { Accommodation, AccessibilityAttribute, Journey, JourneyStage, RequirementId, StageKind, StageStatus, UserProfile } from '../types';

/**
 * Synthetic benchmark dataset with expected outcomes.
 *
 * Honest caveat: these cases were written by the same team that wrote the
 * rules. They test that the engine behaves as specified on known situations;
 * they are not an independent measure of real-world accuracy.
 */

type A = [RequirementId, AccessibilityAttribute['status']];

export function miniStage(id: string, kind: StageKind, attrs: A[], extra: Partial<JourneyStage> = {}): JourneyStage {
  return {
    id,
    name: extra.name ?? id,
    kind,
    description: '',
    waitMinutes: null,
    walkMeters: null,
    required: true,
    dependsOn: [],
    attributes: attrs.map(([requirementId, status]) => ({ requirementId, status, note: undefined, source: 'Benchmark' })),
    ...extra,
  };
}

export function miniJourney(stages: JourneyStage[], accommodations: Accommodation[] = []): Journey {
  const linked = stages.map((s, i) => ({ ...s, dependsOn: s.dependsOn.length || i === 0 ? s.dependsOn : [stages[i - 1].id] }));
  return {
    schemaVersion: 1,
    id: 'bench',
    title: 'Benchmark journey',
    activityType: 'custom',
    organization: 'Benchmark (synthetic)',
    location: '',
    description: '',
    isDemo: true,
    dataNotice: 'Synthetic benchmark data.',
    origin: 'builtin',
    stages: linked,
    accommodations,
  };
}

export function miniAcc(id: string, stageIds: string[], resolves: RequirementId[], availability: Accommodation['availability'], extra: Partial<Accommodation> = {}): Accommodation {
  return {
    id,
    label: id,
    description: '',
    stageIds,
    resolves,
    availability,
    timeCostMinutes: 0,
    effort: 'low',
    costUnits: 1,
    dependsOn: [],
    source: 'Benchmark',
    ...extra,
  };
}

export function miniProfile(prefs: Partial<Record<RequirementId, 'essential' | 'preferred'>>, limits: Partial<UserProfile['limits']> = {}): UserProfile {
  return {
    id: 'bench-profile',
    name: 'Benchmark profile',
    presetId: 'custom',
    preferences: prefs,
    limits: { maxWaitMinutes: null, maxWalkMeters: null, ...limits },
  };
}

export interface ClassificationCase {
  id: string;
  description: string;
  journey: Journey;
  profile: UserProfile;
  apply?: string[];
  mode?: 'plan' | 'simulation';
  expected: {
    status: StageStatus;
    blocking: number;
    unverifiedEssential: number;
    criticalFailurePoints: number;
    completable: boolean;
    compatibility?: number | null;
    simulatedAssumptions?: number;
    minor?: number;
  };
}

const E = 'essential' as const;
const P = 'preferred' as const;

export const CLASSIFICATION_CASES: ClassificationCase[] = [
  {
    id: 'C01',
    description: 'All essential and preferred requirements confirmed',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'confirmed']]), miniStage('b', 'waiting', [['quiet_environment', 'confirmed']])]),
    profile: miniProfile({ step_free_access: E, quiet_environment: P }),
    expected: { status: 'compatible', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: 100 },
  },
  {
    id: 'C02',
    description: 'Essential requirement unavailable at a required stage',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']]), miniStage('b', 'activity', [])]),
    profile: miniProfile({ step_free_access: E }),
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 1, completable: false, compatibility: 0 },
  },
  {
    id: 'C03',
    description: 'Only a preferred requirement unmet',
    journey: miniJourney([miniStage('a', 'waiting', [['quiet_environment', 'unavailable'], ['seating', 'confirmed']])]),
    profile: miniProfile({ quiet_environment: P, seating: E }),
    expected: { status: 'accommodation', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: (5 / 7) * 100 },
  },
  {
    id: 'C04',
    description: 'Essential requirement not stated anywhere',
    journey: miniJourney([miniStage('a', 'waiting', [['seating', 'confirmed']])]),
    profile: miniProfile({ seating: P, written_announcements: E }),
    expected: { status: 'verification', blocking: 0, unverifiedEssential: 1, criticalFailurePoints: 0, completable: true, compatibility: 100 },
  },
  {
    id: 'C05',
    description: 'Empty profile — no requirements selected',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']])]),
    profile: miniProfile({}),
    expected: { status: 'compatible', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: null },
  },
  {
    id: 'C06',
    description: 'Requirements selected but none applies to the stages',
    journey: miniJourney([miniStage('a', 'travel', [])]),
    profile: miniProfile({ accessible_desk: E, captioned_instructions: P }),
    expected: { status: 'compatible', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: null },
  },
  {
    id: 'C07',
    description: 'High aggregate score does not hide one essential blocker',
    journey: miniJourney([
      miniStage('a', 'activity', [['plain_language', 'confirmed'], ['step_by_step', 'confirmed'], ['quiet_environment', 'confirmed'], ['advance_information', 'confirmed'], ['large_print', 'confirmed'], ['captioned_instructions', 'confirmed'], ['processing_time', 'confirmed']]),
      miniStage('b', 'exit', [['step_free_access', 'unavailable']]),
    ]),
    profile: miniProfile({ plain_language: E, step_by_step: E, quiet_environment: E, advance_information: E, large_print: E, captioned_instructions: E, processing_time: E, step_free_access: E }),
    // Plain language also applies at the exit stage, where it is not stated → 1 unverified.
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 1, criticalFailurePoints: 1, completable: false, compatibility: 87.5 },
  },
  {
    id: 'C08',
    description: 'Blocker at an optional final stage is not a critical failure point',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'confirmed']]), miniStage('b', 'social', [['seating', 'unavailable']], { required: false })]),
    profile: miniProfile({ step_free_access: E, seating: E }),
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true },
  },
  {
    id: 'C09',
    description: 'Blocker at an optional stage that a required stage depends on is critical',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']], { required: false }), miniStage('b', 'activity', [['plain_language', 'confirmed']])]),
    profile: miniProfile({ step_free_access: E, plain_language: P }),
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 1, completable: false },
  },
  {
    id: 'C10',
    description: 'Unavailable accommodation cannot be part of a plan',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']])], [miniAcc('ramp', ['a'], ['step_free_access'], 'unavailable')]),
    profile: miniProfile({ step_free_access: E }),
    apply: ['ramp'],
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 1, completable: false },
  },
  {
    id: 'C11',
    description: 'Confirmed accommodation resolves the blocker',
    journey: miniJourney([miniStage('a', 'entry', [['step_free_access', 'unavailable']])], [miniAcc('side', ['a'], ['step_free_access'], 'available')]),
    profile: miniProfile({ step_free_access: E }),
    apply: ['side'],
    expected: { status: 'accommodation', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: 100 },
  },
  {
    id: 'C12',
    description: 'Accommodation with unknown availability is only conditional',
    journey: miniJourney([miniStage('a', 'waiting', [['written_announcements', 'unavailable']])], [miniAcc('screens', ['a'], ['written_announcements'], 'unknown')]),
    profile: miniProfile({ written_announcements: E }),
    apply: ['screens'],
    expected: { status: 'verification', blocking: 0, unverifiedEssential: 1, criticalFailurePoints: 0, completable: true, compatibility: null },
  },
  {
    id: 'C13',
    description: 'Accommodation whose prerequisite is missing has no effect',
    journey: miniJourney(
      [miniStage('a', 'waiting', [['quiet_environment', 'unavailable']])],
      [miniAcc('form', [], [], 'available'), miniAcc('room', ['a'], ['quiet_environment'], 'on_request', { dependsOn: ['form'] })],
    ),
    profile: miniProfile({ quiet_environment: E }),
    apply: ['room'],
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 1, completable: false },
  },
  {
    id: 'C14',
    description: 'Simulation assumes an unverified accommodation and labels it',
    journey: miniJourney([miniStage('a', 'waiting', [['written_announcements', 'unavailable']])], [miniAcc('screens', ['a'], ['written_announcements'], 'unknown')]),
    profile: miniProfile({ written_announcements: E }),
    apply: ['screens'],
    mode: 'simulation',
    expected: { status: 'accommodation', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: 100, simulatedAssumptions: 1 },
  },
  {
    id: 'C15',
    description: 'Waiting time slightly over a preferred limit is a minor inconvenience',
    journey: miniJourney([miniStage('a', 'waiting', [], { waitMinutes: 24 })]),
    profile: miniProfile({ limit_wait: P }, { maxWaitMinutes: 20 }),
    expected: { status: 'accommodation', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: 0, minor: 1 },
  },
  {
    id: 'C16',
    description: 'Unknown walking distance with an essential limit needs verification',
    journey: miniJourney([miniStage('a', 'travel', [])]),
    profile: miniProfile({ limit_walk: E }, { maxWalkMeters: 300 }),
    expected: { status: 'verification', blocking: 0, unverifiedEssential: 1, criticalFailurePoints: 0, completable: true, compatibility: null },
  },
  {
    id: 'C17',
    description: 'A longer step-free route can create a new walking conflict',
    journey: miniJourney(
      [miniStage('a', 'entry', [['step_free_access', 'unavailable']], { walkMeters: 100 })],
      [miniAcc('side', ['a'], ['step_free_access'], 'available', { effects: { walkMetersDelta: 250 } })],
    ),
    profile: miniProfile({ step_free_access: E, limit_walk: E }, { maxWalkMeters: 200 }),
    apply: ['side'],
    expected: { status: 'blocking', blocking: 1, unverifiedEssential: 0, criticalFailurePoints: 1, completable: false },
  },
  {
    id: 'C18',
    description: '"Not applicable" stage data excludes a requirement',
    journey: miniJourney([miniStage('a', 'activity', [['written_announcements', 'not_applicable'], ['plain_language', 'confirmed']])]),
    profile: miniProfile({ written_announcements: E, plain_language: P }),
    expected: { status: 'compatible', blocking: 0, unverifiedEssential: 0, criticalFailurePoints: 0, completable: true, compatibility: 100 },
  },
  {
    id: 'C19',
    description: 'Multiple simultaneous requirements across categories',
    journey: miniJourney([
      miniStage('a', 'registration', [['avoid_standing', 'unavailable'], ['written_announcements', 'confirmed'], ['plain_language', 'confirmed']]),
      miniStage('b', 'waiting', [['quiet_environment', 'unavailable'], ['written_announcements', 'unavailable']]),
    ]),
    profile: miniProfile({ avoid_standing: E, written_announcements: E, plain_language: P, quiet_environment: P }),
    // Standing also applies while waiting, where it is not stated → 1 unverified.
    expected: { status: 'blocking', blocking: 2, unverifiedEssential: 1, criticalFailurePoints: 2, completable: false },
  },
  {
    id: 'C20',
    description: 'No stage information at all is never reported as accessible',
    journey: miniJourney([miniStage('a', 'travel', []), miniStage('b', 'entry', []), miniStage('c', 'exit', [])]),
    profile: miniProfile({ step_free_access: E, clear_navigation: P }),
    expected: { status: 'verification', blocking: 0, unverifiedEssential: 3, criticalFailurePoints: 0, completable: true, compatibility: null },
  },
];

export interface ExtractionCase {
  id: string;
  text: string;
  /** alternative = an accommodation finding (something that can be used or requested). */
  expected: { req: RequirementId; status: 'confirmed' | 'unavailable' | 'alternative' | 'unknown' }[];
}

export const EXTRACTION_CASES: ExtractionCase[] = [
  { id: 'T01', text: 'The main entrance has 12 steps.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'T02', text: 'The building has step-free access throughout.', expected: [{ req: 'step_free_access', status: 'confirmed' }] },
  { id: 'T03', text: 'There is no lift in the building.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'T04', text: 'The main entrance has stairs, but a step-free side entrance is available.', expected: [{ req: 'step_free_access', status: 'unavailable' }, { req: 'step_free_access', status: 'alternative' }] },
  { id: 'T05', text: 'Your name will be called out when it is your turn.', expected: [{ req: 'written_announcements', status: 'unavailable' }] },
  { id: 'T06', text: 'Ticket numbers are shown on display screens.', expected: [{ req: 'written_announcements', status: 'confirmed' }] },
  { id: 'T07', text: 'Exam papers are provided on paper only.', expected: [{ req: 'screen_reader_documents', status: 'unavailable' }] },
  { id: 'T08', text: 'Large-print papers are available on request.', expected: [{ req: 'large_print', status: 'alternative' }] },
  { id: 'T09', text: 'Please wait in the lobby, which is next to a busy café.', expected: [{ req: 'quiet_environment', status: 'unavailable' }] },
  { id: 'T10', text: 'A quiet room is available for anyone who needs a break.', expected: [{ req: 'quiet_environment', status: 'confirmed' }] },
  { id: 'T11', text: 'Please contact us by phone only.', expected: [{ req: 'text_communication', status: 'unavailable' }] },
  { id: 'T12', text: 'Questions can be sent to office@example.org.', expected: [{ req: 'text_communication', status: 'confirmed' }] },
  { id: 'T13', text: 'If you need extra time, please let us know two weeks in advance.', expected: [{ req: 'processing_time', status: 'alternative' }] },
  { id: 'T14', text: 'Candidates queue in the corridor before the identity check.', expected: [{ req: 'avoid_standing', status: 'unavailable' }] },
  { id: 'T15', text: 'There is no seating in the registration area.', expected: [{ req: 'seating', status: 'unavailable' }] },
  { id: 'T16', text: 'The keynote will not be captioned.', expected: [{ req: 'captioned_instructions', status: 'unavailable' }] },
  { id: 'T17', text: 'Live captions are provided for all talks.', expected: [{ req: 'captioned_instructions', status: 'confirmed' }] },
  { id: 'T18', text: 'Waiting times may vary depending on demand.', expected: [{ req: 'predictable_schedule', status: 'unavailable' }] },
  { id: 'T19', text: 'The interview takes place from 10:00 to 10:45.', expected: [{ req: 'predictable_schedule', status: 'confirmed' }] },
  { id: 'T20', text: 'The venue is not signposted from the station.', expected: [{ req: 'clear_navigation', status: 'unavailable' }] },
  { id: 'T21', text: 'The stage show includes flashing lights and a video wall.', expected: [{ req: 'reduced_visual_stimulation', status: 'unavailable' }] },
  { id: 'T22', text: 'Accessible toilets are located on every floor.', expected: [{ req: 'accessible_restroom', status: 'confirmed' }] },
  { id: 'T23', text: 'The slides will be shared with participants in advance.', expected: [{ req: 'advance_information', status: 'confirmed' }] },
  { id: 'T24', text: 'Please bring a pen and your student card.', expected: [] },
  { id: 'T25', text: 'The service desk has a lowered section for wheelchair users.', expected: [{ req: 'accessible_desk', status: 'confirmed' }] },
  { id: 'T26', text: 'The ticket machine has a touchscreen mounted at standing height.', expected: [{ req: 'accessible_desk', status: 'unavailable' }] },
  { id: 'T27', text: 'Unfortunately the lift is out of service this week.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'T28', text: 'A map of the campus is attached to this email.', expected: [{ req: 'visual_guidance', status: 'confirmed' }, { req: 'text_communication', status: 'confirmed' }] },
  { id: 'T29', text: 'All instructions will be given verbally at the start.', expected: [{ req: 'step_by_step', status: 'unavailable' }] },
  { id: 'T30', text: 'The waiting area is quiet and has comfortable chairs.', expected: [{ req: 'quiet_environment', status: 'confirmed' }, { req: 'seating', status: 'confirmed' }] },
];

/**
 * Held-out extraction cases.
 *
 * Written on 2026-12-18 after the extraction rules were frozen, and never used
 * to tune them. Phrasing deliberately differs from the development set above.
 * Results on this set are the more honest indicator of how the rules generalize.
 */
export const HELDOUT_EXTRACTION_CASES: ExtractionCase[] = [
  { id: 'H01', text: 'Access to the hall is via a short flight of stairs.', expected: [{ req: 'step_free_access', status: 'unavailable' }] },
  { id: 'H02', text: 'The seminar room is on the third floor and can be reached by lift.', expected: [{ req: 'step_free_access', status: 'confirmed' }] },
  { id: 'H03', text: 'Wheelchair users should use the entrance on Mill Street, which has a ramp.', expected: [{ req: 'step_free_access', status: 'alternative' }] },
  { id: 'H04', text: 'Your number will appear on the screen above the counter.', expected: [{ req: 'written_announcements', status: 'confirmed' }] },
  { id: 'H05', text: 'Staff will call candidates into the room one by one.', expected: [{ req: 'written_announcements', status: 'unavailable' }] },
  { id: 'H06', text: 'Interpreters for British Sign Language can be booked if requested in advance.', expected: [{ req: 'captioned_instructions', status: 'alternative' }] },
  { id: 'H07', text: 'Please note that the venue can get very crowded during the lunch break.', expected: [{ req: 'reduced_crowds', status: 'unavailable' }] },
  { id: 'H08', text: 'There are plenty of benches along the route.', expected: [{ req: 'seating', status: 'confirmed' }] },
  { id: 'H09', text: 'The test must be completed within 60 minutes.', expected: [{ req: 'processing_time', status: 'unavailable' }] },
  { id: 'H10', text: 'Application forms are available as accessible Word documents on our website.', expected: [{ req: 'screen_reader_documents', status: 'confirmed' }] },
  { id: 'H11', text: 'You can reach us by email or through the online chat.', expected: [{ req: 'text_communication', status: 'confirmed' }] },
  { id: 'H12', text: 'Results are only available by telephone.', expected: [{ req: 'text_communication', status: 'unavailable' }] },
  { id: 'H13', text: 'Doors open at 8:45 and the exam starts at 9:00 sharp.', expected: [{ req: 'predictable_schedule', status: 'confirmed' }] },
  { id: 'H14', text: 'Signs to the conference rooms are clearly marked in yellow and black.', expected: [{ req: 'clear_navigation', status: 'confirmed' }, { req: 'high_contrast_signage', status: 'confirmed' }] },
  { id: 'H15', text: 'A map showing the accessible route is enclosed.', expected: [{ req: 'visual_guidance', status: 'confirmed' }] },
  { id: 'H16', text: 'The lecture theatre has fixed tiered seating with steps between rows.', expected: [{ req: 'step_free_access', status: 'unavailable' }, { req: 'seating', status: 'confirmed' }] },
  { id: 'H17', text: 'We are unable to provide a quiet room on the day.', expected: [{ req: 'quiet_environment', status: 'unavailable' }] },
  { id: 'H18', text: 'Questions will not be shared before the interview.', expected: [{ req: 'advance_information', status: 'unavailable' }] },
  { id: 'H19', text: 'Large print and Braille versions of the programme are available.', expected: [{ req: 'large_print', status: 'confirmed' }] },
  { id: 'H20', text: 'Parking is available directly outside the main entrance.', expected: [{ req: 'reduced_walking', status: 'confirmed' }] },
];
