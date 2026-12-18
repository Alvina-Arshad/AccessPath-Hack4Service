import type {
  AccessibilityRequirement,
  ActiveImportance,
  Importance,
  RequirementCategory,
  RequirementId,
  StageKind,
  UserProfile,
} from './types';

export const WEIGHTS: Record<ActiveImportance, number> = { essential: 5, preferred: 2 };

export const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  mobility: 'Mobility',
  sensory: 'Sensory',
  communication: 'Communication',
  cognitive: 'Cognitive and executive support',
  visual: 'Visual accessibility',
  limits: 'Time and distance limits',
};

export const CATEGORY_ORDER: RequirementCategory[] = ['mobility', 'sensory', 'communication', 'cognitive', 'visual', 'limits'];

export const STAGE_KIND_LABELS: Record<StageKind, string> = {
  travel: 'Travel and arrival',
  entry: 'Building entry',
  registration: 'Registration or check-in',
  waiting: 'Waiting',
  activity: 'Main activity',
  navigation: 'Moving between spaces',
  social: 'Social or break time',
  exit: 'Exit and follow-up',
};

const R = (r: AccessibilityRequirement) => r;

export const REQUIREMENTS: AccessibilityRequirement[] = [
  // Mobility ---------------------------------------------------------------
  R({
    id: 'step_free_access',
    label: 'Step-free access',
    shortLabel: 'Step-free',
    category: 'mobility',
    description: 'A route without steps, stairs or high thresholds, including entrances and exits.',
    whyItMatters: 'A single step-only section can make every later stage unreachable.',
    appliesTo: ['travel', 'entry', 'navigation', 'exit'],
    phrase: 'step-free access',
    question: 'Is there a step-free route for {stage}? If the main entrance has steps, where is the step-free entrance and is it open at the time of my visit?',
  }),
  R({
    id: 'accessible_restroom',
    label: 'Accessible restroom',
    shortLabel: 'Restroom',
    category: 'mobility',
    description: 'An accessible restroom close to where you spend time.',
    whyItMatters: 'Without a nearby accessible restroom, longer stays may not be possible.',
    appliesTo: ['waiting', 'activity', 'social'],
    phrase: 'an accessible restroom',
    question: 'Is there an accessible restroom near {stage}, and is it unlocked during my visit?',
  }),
  R({
    id: 'seating',
    label: 'Seating availability',
    shortLabel: 'Seating',
    category: 'mobility',
    description: 'Seats are available where you wait, register or take breaks.',
    whyItMatters: 'Without seating, waiting or queuing can become exhausting or impossible.',
    appliesTo: ['registration', 'waiting', 'social'],
    phrase: 'seating',
    question: 'Will seating be available during {stage}?',
  }),
  R({
    id: 'reduced_walking',
    label: 'Reduced walking distance',
    shortLabel: 'Short routes',
    category: 'mobility',
    description: 'Short routes, a nearby drop-off point and places to rest along the way.',
    whyItMatters: 'Long routes use energy needed for the main activity.',
    appliesTo: ['travel', 'navigation'],
    phrase: 'a short walking route',
    question: 'How far is the walk during {stage}, and is there a closer drop-off point or resting place?',
  }),
  R({
    id: 'accessible_desk',
    label: 'Accessible service desk',
    shortLabel: 'Service desk',
    category: 'mobility',
    description: 'A lowered counter or seated service point with space to approach.',
    whyItMatters: 'A high counter can prevent identity checks, sign-in or conversation.',
    appliesTo: ['registration'],
    phrase: 'an accessible service desk',
    question: 'Is the service desk used for {stage} lowered or seated, and can I approach it with a mobility aid?',
  }),
  R({
    id: 'avoid_standing',
    label: 'Avoid prolonged standing',
    shortLabel: 'No long standing',
    category: 'mobility',
    description: 'No need to stand for more than a few minutes, for example in queues.',
    whyItMatters: 'Long standing queues can prevent someone from reaching the next stage.',
    appliesTo: ['registration', 'waiting'],
    phrase: 'not having to stand for long periods',
    question: 'Will I need to stand in a queue during {stage}? Is a seated alternative available?',
  }),
  // Sensory ----------------------------------------------------------------
  R({
    id: 'quiet_environment',
    label: 'Quiet waiting environment',
    shortLabel: 'Quiet space',
    category: 'sensory',
    description: 'A calm, low-noise place to wait or take part.',
    whyItMatters: 'Sustained noise can make concentration or participation very difficult.',
    appliesTo: ['waiting', 'activity', 'social'],
    phrase: 'a quiet environment',
    question: 'Is there a quiet space available during {stage}?',
  }),
  R({
    id: 'reduced_visual_stimulation',
    label: 'Reduced visual stimulation',
    shortLabel: 'Calm visuals',
    category: 'sensory',
    description: 'No flashing screens, busy displays or strong visual clutter.',
    whyItMatters: 'Intense visual input can be overwhelming and reduce concentration.',
    appliesTo: ['waiting', 'activity', 'social'],
    phrase: 'reduced visual stimulation',
    question: 'Are there flashing displays, video walls or other strong visual stimuli during {stage}?',
  }),
  R({
    id: 'predictable_lighting',
    label: 'Predictable lighting',
    shortLabel: 'Lighting',
    category: 'sensory',
    description: 'Even, steady lighting without flicker or sudden changes.',
    whyItMatters: 'Flicker or sudden lighting changes can cause discomfort or make the activity hard to continue.',
    appliesTo: ['waiting', 'activity'],
    phrase: 'steady, predictable lighting',
    question: 'Is the lighting during {stage} steady, without flicker or sudden changes?',
  }),
  R({
    id: 'reduced_crowds',
    label: 'Reduced crowd exposure',
    shortLabel: 'Fewer crowds',
    category: 'sensory',
    description: 'Avoid dense crowds and busy queues where possible.',
    whyItMatters: 'Crowded spaces can be stressful and make routes or queues harder to manage.',
    appliesTo: ['entry', 'registration', 'waiting', 'social'],
    phrase: 'reduced crowd exposure',
    question: 'How crowded is {stage} usually, and is there a less busy time or route?',
  }),
  // Communication ------------------------------------------------------------
  R({
    id: 'written_announcements',
    label: 'Written alternatives to audio announcements',
    shortLabel: 'Written announcements',
    category: 'communication',
    description: 'Announcements and calls are also shown in writing, on screens or by message.',
    whyItMatters: 'If calls are audio-only, it is possible to miss your turn or important instructions.',
    appliesTo: ['registration', 'waiting', 'activity'],
    phrase: 'written alternatives to audio announcements',
    question: 'Are announcements during {stage} also shown in writing (screen, sign or text message)?',
  }),
  R({
    id: 'captioned_instructions',
    label: 'Captioned instructions',
    shortLabel: 'Captions',
    category: 'communication',
    description: 'Spoken instructions, videos or talks are captioned.',
    whyItMatters: 'Uncaptioned spoken content may not be accessible at all.',
    appliesTo: ['activity'],
    phrase: 'captioned instructions',
    question: 'Will spoken instructions or presentations during {stage} be captioned?',
  }),
  R({
    id: 'plain_language',
    label: 'Plain-language information',
    shortLabel: 'Plain language',
    category: 'communication',
    description: 'Short sentences, common words and clear structure.',
    whyItMatters: 'Complex wording can lead to missed steps or misunderstandings.',
    appliesTo: ['travel', 'registration', 'activity', 'exit'],
    phrase: 'plain-language information',
    question: 'Is a plain-language version of the information for {stage} available?',
  }),
  R({
    id: 'visual_guidance',
    label: 'Visual guidance',
    shortLabel: 'Visual guidance',
    category: 'communication',
    description: 'Maps, pictograms or photos that show the way and what to expect.',
    whyItMatters: 'Without visual guidance, finding the right place can depend on asking strangers.',
    appliesTo: ['travel', 'entry', 'navigation'],
    phrase: 'visual guidance',
    question: 'Is there a map, photo guide or pictogram signage for {stage}?',
  }),
  R({
    id: 'text_communication',
    label: 'Text-based communication',
    shortLabel: 'Text contact',
    category: 'communication',
    description: 'Contact by email, chat or text message instead of phone or intercom only.',
    whyItMatters: 'Phone-only or intercom-only contact can block access to help and information.',
    appliesTo: ['registration', 'exit'],
    phrase: 'text-based communication',
    question: 'Can I communicate by email, chat or text message during {stage} instead of by phone or intercom?',
  }),
  // Cognitive and executive support -------------------------------------------
  R({
    id: 'predictable_schedule',
    label: 'Predictable schedules',
    shortLabel: 'Predictable timing',
    category: 'cognitive',
    description: 'Clear start times and a known sequence of events.',
    whyItMatters: 'Unpredictable waiting and timing make planning energy and support harder.',
    appliesTo: ['waiting', 'activity'],
    phrase: 'a predictable schedule',
    question: 'Is there a fixed time for {stage}, or can it change on the day?',
  }),
  R({
    id: 'step_by_step',
    label: 'Step-by-step instructions',
    shortLabel: 'Step-by-step',
    category: 'cognitive',
    description: 'Instructions broken into numbered, single steps.',
    whyItMatters: 'Dense instructions increase the risk of missing a required step.',
    appliesTo: ['registration', 'activity'],
    phrase: 'step-by-step instructions',
    question: 'Are the instructions for {stage} available as a numbered list of steps?',
  }),
  R({
    id: 'processing_time',
    label: 'Additional processing time',
    shortLabel: 'Extra time',
    category: 'cognitive',
    description: 'Extra time to read, respond or complete tasks.',
    whyItMatters: 'Strict timing can prevent someone from showing what they can do.',
    appliesTo: ['activity'],
    phrase: 'additional processing time',
    question: 'Can additional time be arranged for {stage}, and how do I request it?',
  }),
  R({
    id: 'advance_information',
    label: 'Advance information',
    shortLabel: 'Advance info',
    category: 'cognitive',
    description: 'Materials, schedules and room details shared before the day.',
    whyItMatters: 'Knowing what to expect in advance reduces uncertainty and allows preparation.',
    appliesTo: ['travel', 'activity'],
    phrase: 'information in advance',
    question: 'Can I receive the details and materials for {stage} in advance?',
  }),
  R({
    id: 'clear_navigation',
    label: 'Clear navigation',
    shortLabel: 'Clear routes',
    category: 'cognitive',
    description: 'Simple, well-signed routes with consistent room numbering.',
    whyItMatters: 'Confusing routes can cause someone to arrive late or not at all.',
    appliesTo: ['travel', 'entry', 'navigation'],
    phrase: 'clear navigation',
    question: 'Is the route for {stage} clearly signed, and can you describe it to me in advance?',
  }),
  // Visual accessibility -----------------------------------------------------
  R({
    id: 'high_contrast_signage',
    label: 'High-contrast signage',
    shortLabel: 'Contrast signs',
    category: 'visual',
    description: 'Large, high-contrast signs and room numbers.',
    whyItMatters: 'Low-contrast signs can make it impossible to find the right room independently.',
    appliesTo: ['entry', 'navigation'],
    phrase: 'high-contrast signage',
    question: 'Are the signs for {stage} large and high-contrast?',
  }),
  R({
    id: 'screen_reader_documents',
    label: 'Screen-reader-compatible documents',
    shortLabel: 'Accessible documents',
    category: 'visual',
    description: 'Documents in an accessible digital format that works with assistive technology.',
    whyItMatters: 'Paper-only or image-only documents cannot be read with assistive technology.',
    appliesTo: ['activity'],
    phrase: 'screen-reader-compatible documents',
    question: 'Are the documents for {stage} available in an accessible digital format?',
  }),
  R({
    id: 'large_print',
    label: 'Large-print information',
    shortLabel: 'Large print',
    category: 'visual',
    description: 'Printed materials available in large print.',
    whyItMatters: 'Standard print size can make documents unreadable.',
    appliesTo: ['activity'],
    phrase: 'large-print information',
    question: 'Are the printed materials for {stage} available in large print?',
  }),
  // Limits -------------------------------------------------------------------
  R({
    id: 'limit_wait',
    label: 'Maximum waiting time',
    shortLabel: 'Max wait',
    category: 'limits',
    description: 'The longest you want to wait at any one stage.',
    whyItMatters: 'Long waits use energy and can make the main activity harder.',
    appliesTo: ['registration', 'waiting'],
    phrase: 'a short waiting time',
    question: 'How long should I expect to wait during {stage}? Is there a scheduled time slot?',
    numeric: 'wait',
  }),
  R({
    id: 'limit_walk',
    label: 'Maximum walking distance',
    shortLabel: 'Max walk',
    category: 'limits',
    description: 'The longest distance you want to walk within a single stage.',
    whyItMatters: 'Long distances can make arriving on time or taking part harder.',
    appliesTo: ['travel', 'entry', 'navigation', 'exit'],
    phrase: 'a short walking distance',
    question: 'What is the walking distance during {stage}, and is there a shorter route?',
    numeric: 'walk',
  }),
];

export const REQUIREMENT_MAP: Record<RequirementId, AccessibilityRequirement> = Object.fromEntries(
  REQUIREMENTS.map((r) => [r.id, r]),
) as Record<RequirementId, AccessibilityRequirement>;

export function getRequirement(id: RequirementId): AccessibilityRequirement {
  return REQUIREMENT_MAP[id];
}

export function requirementsByCategory(category: RequirementCategory): AccessibilityRequirement[] {
  return REQUIREMENTS.filter((r) => r.category === category);
}

/** Active requirements of a profile, excluding numeric limits without a value. */
export function activeRequirements(profile: UserProfile): { id: RequirementId; importance: ActiveImportance }[] {
  const out: { id: RequirementId; importance: ActiveImportance }[] = [];
  for (const r of REQUIREMENTS) {
    const imp = profile.preferences[r.id];
    if (!imp || imp === 'not_required') continue;
    if (r.numeric === 'wait' && profile.limits.maxWaitMinutes == null) continue;
    if (r.numeric === 'walk' && profile.limits.maxWalkMeters == null) continue;
    out.push({ id: r.id, importance: imp });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Presets — fictional, preference-based. No diagnosis or condition labels.
// ---------------------------------------------------------------------------

export interface ProfilePreset {
  id: string;
  name: string;
  summary: string;
  preferences: Partial<Record<RequirementId, Importance>>;
  limits: { maxWaitMinutes: number | null; maxWalkMeters: number | null };
}

export const PROFILE_PRESETS: ProfilePreset[] = [
  {
    id: 'combined',
    name: 'Combined accessibility requirements',
    summary: 'Step-free access, no long standing and written announcements are essential; quiet spaces and plain language are preferred.',
    preferences: {
      step_free_access: 'essential',
      avoid_standing: 'essential',
      written_announcements: 'essential',
      quiet_environment: 'preferred',
      reduced_crowds: 'preferred',
      plain_language: 'preferred',
      step_by_step: 'preferred',
      screen_reader_documents: 'preferred',
      limit_wait: 'preferred',
    },
    limits: { maxWaitMinutes: 20, maxWalkMeters: null },
  },
  {
    id: 'step_free',
    name: 'Step-free access requirements',
    summary: 'Step-free routes, an accessible desk and restroom are essential; short routes are preferred.',
    preferences: {
      step_free_access: 'essential',
      accessible_desk: 'essential',
      accessible_restroom: 'essential',
      reduced_walking: 'preferred',
      seating: 'preferred',
      limit_walk: 'preferred',
    },
    limits: { maxWaitMinutes: null, maxWalkMeters: 300 },
  },
  {
    id: 'sensory',
    name: 'Sensory-friendly experience',
    summary: 'Quiet spaces and fewer crowds are essential; calm visuals, steady lighting and predictable timing are preferred.',
    preferences: {
      quiet_environment: 'essential',
      reduced_crowds: 'essential',
      reduced_visual_stimulation: 'preferred',
      predictable_lighting: 'preferred',
      predictable_schedule: 'preferred',
      advance_information: 'preferred',
      limit_wait: 'preferred',
    },
    limits: { maxWaitMinutes: 15, maxWalkMeters: null },
  },
  {
    id: 'written',
    name: 'Written communication requirements',
    summary: 'Written announcements and text-based contact are essential; captions, visual guidance and plain language are preferred.',
    preferences: {
      written_announcements: 'essential',
      text_communication: 'essential',
      captioned_instructions: 'preferred',
      visual_guidance: 'preferred',
      plain_language: 'preferred',
    },
    limits: { maxWaitMinutes: null, maxWalkMeters: null },
  },
  {
    id: 'custom',
    name: 'Custom profile',
    summary: 'Start from an empty profile and choose your own requirements.',
    preferences: {},
    limits: { maxWaitMinutes: null, maxWalkMeters: null },
  },
];

export function profileFromPreset(presetId: string, id = 'my-profile'): UserProfile {
  const preset = PROFILE_PRESETS.find((p) => p.id === presetId) ?? PROFILE_PRESETS[0];
  return {
    id,
    name: preset.name,
    presetId: preset.id,
    preferences: { ...preset.preferences },
    limits: { ...preset.limits },
  };
}

export const DEFAULT_PROFILE: UserProfile = profileFromPreset('combined');

/**
 * Synthetic, modeled profiles used only by the Organization simulation.
 * They are not real people and contain no personal data.
 */
export const SYNTHETIC_PROFILES: UserProfile[] = [
  { ...profileFromPreset('combined', 'syn-combined'), name: 'Modeled profile A — combined requirements' },
  { ...profileFromPreset('step_free', 'syn-step-free'), name: 'Modeled profile B — step-free access' },
  { ...profileFromPreset('sensory', 'syn-sensory'), name: 'Modeled profile C — sensory-friendly' },
  { ...profileFromPreset('written', 'syn-written'), name: 'Modeled profile D — written communication' },
  {
    id: 'syn-cognitive',
    name: 'Modeled profile E — structured information',
    presetId: 'custom',
    preferences: {
      plain_language: 'essential',
      step_by_step: 'essential',
      processing_time: 'preferred',
      advance_information: 'preferred',
      predictable_schedule: 'preferred',
      clear_navigation: 'preferred',
    },
    limits: { maxWaitMinutes: null, maxWalkMeters: null },
  },
  {
    id: 'syn-visual',
    name: 'Modeled profile F — visual access',
    presetId: 'custom',
    preferences: {
      screen_reader_documents: 'essential',
      clear_navigation: 'essential',
      high_contrast_signage: 'preferred',
      large_print: 'preferred',
      text_communication: 'preferred',
    },
    limits: { maxWaitMinutes: null, maxWalkMeters: null },
  },
  {
    id: 'syn-standing',
    name: 'Modeled profile G — limited standing',
    presetId: 'custom',
    preferences: {
      avoid_standing: 'essential',
      seating: 'essential',
      accessible_restroom: 'preferred',
      limit_wait: 'preferred',
      limit_walk: 'preferred',
    },
    limits: { maxWaitMinutes: 15, maxWalkMeters: 400 },
  },
];

export const IMPORTANCE_LABELS: Record<Importance, string> = {
  essential: 'Essential',
  preferred: 'Preferred',
  not_required: 'Not required',
};
