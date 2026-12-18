import { REQUIREMENT_MAP, activeRequirements } from './requirements';
import type {
  Accommodation,
  AccessibilityAttribute,
  ActivityType,
  Importance,
  Journey,
  JourneyStage,
  RequirementId,
  StageKind,
  UserProfile,
} from './types';

/**
 * Real-world journey intelligence — local, rule-based text analysis.
 *
 * The text never leaves the browser. Each finding comes from a named pattern
 * rule and keeps a pointer to the exact sentence it came from, so people can
 * check and correct it. Missing information is never treated as evidence of
 * accessibility: anything not stated stays "unknown".
 *
 * This is keyword and pattern matching, not language understanding. It can miss
 * or misread statements, which is why every finding must be reviewed.
 */

export type FindingStatus = 'confirmed' | 'unavailable' | 'unknown';

export interface TextSentence {
  index: number;
  text: string;
  start: number;
  end: number;
}

export interface ExtractedFinding {
  id: string;
  requirementId: RequirementId;
  status: FindingStatus;
  stageKind: StageKind;
  sentenceIndex: number;
  matched: string;
  rule: string;
  /** attribute: describes the standard pathway. accommodation: an alternative that can be used or requested. */
  kind: 'attribute' | 'accommodation';
  accommodationLabel?: string;
  availability?: 'available' | 'on_request' | 'unknown';
  confidence: 'explicit' | 'inferred';
  include: boolean;
}

export interface ExtractedNumber {
  id: string;
  kind: 'wait' | 'walk';
  value: number;
  sentenceIndex: number;
  matched: string;
  stageKind: StageKind;
  estimated: boolean;
}

export interface ExtractedContact {
  kind: 'email' | 'phone' | 'deadline';
  value: string;
  sentenceIndex: number;
}

export interface SuggestedStage {
  kind: StageKind;
  name: string;
  mentioned: boolean;
  sentenceIndexes: number[];
  include: boolean;
}

export interface MissingInfo {
  requirementId: RequirementId;
  importance: Exclude<Importance, 'not_required'>;
}

export interface ExtractionResult {
  text: string;
  sentences: TextSentence[];
  findings: ExtractedFinding[];
  numbers: ExtractedNumber[];
  contacts: ExtractedContact[];
  stages: SuggestedStage[];
  activityType: ActivityType;
  title: string;
  missing: MissingInfo[];
  questions: string[];
  stats: { words: number; sentences: number; averageSentenceWords: number; rulesMatched: number };
}

// ---------------------------------------------------------------------------
// Sentence splitting
// ---------------------------------------------------------------------------

export function splitSentences(text: string): TextSentence[] {
  const out: TextSentence[] = [];
  const push = (raw: string, offset: number) => {
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (trimmed.length > 1) out.push({ index: out.length, text: trimmed, start: offset + lead, end: offset + lead + trimmed.length });
  };
  const lineRe = /[^\n]+/g;
  let lm: RegExpExecArray | null;
  while ((lm = lineRe.exec(text)) !== null) {
    const line = lm[0];
    const base = lm.index;
    // Sentence boundary: . ! ? followed by whitespace and an upper-case letter, digit or quote — or end of line.
    const boundary = /[.!?]+(?=\s+["“'([]?[A-Z0-9]|\s*$)/g;
    let start = 0;
    let bm: RegExpExecArray | null;
    while ((bm = boundary.exec(line)) !== null) {
      const end = bm.index + bm[0].length;
      // Do not split after list markers ("4.") or single-letter initials ("A.").
      if (/^\s*(\d{1,3}|[A-Za-z])[.)]$/.test(line.slice(start, end))) continue;
      push(line.slice(start, end), base + start);
      start = end;
    }
    if (start < line.length) push(line.slice(start), base + start);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stage cues
// ---------------------------------------------------------------------------

const STAGE_CUES: [StageKind, RegExp][] = [
  ['travel', /\b(arriv\w*|tram|bus|train|station|parking|car park|drop[- ]off|directions?|travel\w*|campus|getting here|shuttle|taxi|on foot|walk(ing)? from)\b/i],
  ['entry', /\b(entrances?|enter(ing)?|doors?|building|lifts?|elevators?|stairs?|staircase|steps|ramps?|ground floor|floor \d|upstairs)\b/i],
  ['registration', /\b(regist\w*|check[- ]in|sign(ing)?[- ]in|identity|ID|student card|photo ID|badges?|ticket machine|tickets?|reception|counters?|desks?)\b/],
  ['waiting', /\b(wait\w*|queu\w*|corridor|lobby|foyer|called (in|forward)|waiting (area|room|hall))\b/i],
  ['activity', /\b(exam\w*|interviews?|appointments?|sessions?|assessments?|tests?|presentations?|keynotes?|lectures?|talks?|meetings?|tasks?|papers?|counter appointment)\b/i],
  ['navigation', /\b(room changes?|between (rooms|sessions|buildings)|breakouts?|floor plan|wayfinding|signs?|signage|signposted)\b/i],
  ['social', /\b(lunch|break(s)?|coffee|networking|refreshments|catering|reception drinks)\b/i],
  ['exit', /\b(leav(e|ing)|exit\w*|afterwards|after the (exam|interview|appointment|event|session)|results?|follow[- ]up|confirmation|depart\w*)\b/i],
];

const STAGE_ORDER: StageKind[] = ['travel', 'entry', 'registration', 'waiting', 'activity', 'navigation', 'social', 'exit'];
const CORE_STAGES: StageKind[] = ['travel', 'entry', 'activity', 'exit'];

/** Where a requirement most likely belongs when a sentence names no stage. */
const DEFAULT_STAGE: Record<RequirementId, StageKind> = {
  step_free_access: 'entry',
  accessible_restroom: 'waiting',
  seating: 'waiting',
  reduced_walking: 'travel',
  accessible_desk: 'registration',
  avoid_standing: 'registration',
  quiet_environment: 'waiting',
  reduced_visual_stimulation: 'waiting',
  predictable_lighting: 'activity',
  reduced_crowds: 'waiting',
  written_announcements: 'waiting',
  captioned_instructions: 'activity',
  plain_language: 'activity',
  visual_guidance: 'travel',
  text_communication: 'registration',
  predictable_schedule: 'activity',
  step_by_step: 'activity',
  processing_time: 'activity',
  advance_information: 'activity',
  clear_navigation: 'entry',
  high_contrast_signage: 'entry',
  screen_reader_documents: 'activity',
  large_print: 'activity',
  limit_wait: 'waiting',
  limit_walk: 'travel',
};

const STAGE_CUES_GLOBAL: [StageKind, RegExp][] = STAGE_CUES.map(([k, re]) => [k, new RegExp(re.source, `${re.flags}g`)]);

/** Stage kinds mentioned in a sentence, ordered by number of keyword hits (most first). */
function stageCues(sentence: string): StageKind[] {
  return STAGE_CUES_GLOBAL.map(([k, re]) => [k, (sentence.match(re) ?? []).length] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || STAGE_ORDER.indexOf(b[0]) - STAGE_ORDER.indexOf(a[0]))
    .map(([k]) => k);
}

function chooseStage(reqId: RequirementId, cues: StageKind[]): StageKind {
  const applies = REQUIREMENT_MAP[reqId].appliesTo;
  // 1. The most-mentioned stage where this requirement normally applies.
  const inApplies = cues.find((c) => applies.includes(c));
  if (inApplies) return inApplies;
  // 2. Any explicitly mentioned stage (an explicit statement makes the requirement applicable there).
  if (cues.length > 0 && cues[0] !== 'entry') return cues[0];
  // 3. The requirement's usual stage.
  return DEFAULT_STAGE[reqId];
}

// ---------------------------------------------------------------------------
// Pattern rules
// ---------------------------------------------------------------------------

interface Rule {
  id: string;
  req: RequirementId;
  status: FindingStatus;
  re: RegExp;
  describe: string;
  confidence?: 'explicit' | 'inferred';
  /** Positive matches are flipped when a negation precedes them. */
  negatable?: boolean;
  /** If set, a positive statement is an alternative (accommodation) rather than the standard pathway. */
  accommodation?: string;
}

const NEG = /\b(no|not|without|never|unavailable|cannot|can't|isn't|aren't|won't|unable|lacks?|none|neither|nor)\b/i;
const REQUEST_CUE = /\b(if requested|if you tell us|let us know (in advance|beforehand|before)|should contact|are entitled to|can be (booked|organi[sz]ed)|on request|upon request|by request|if (you|they) (need|require|would like)|can be (arranged|requested|provided|booked)|may (request|ask)|please (let us know|contact|tell|inform)|available (on|upon) request|by arrangement|request (it|this|them)|ask (for|us)|apply for|should contact|must (request|apply))\b/i;
const ALTERNATIVE_CUE = /\b(side|rear|back|alternative|separate|another|second|east|west|north|south|car park|courtyard) (entrance|door|room|route|area|space)|\b(use|via|through) the [\w\s-]{0,30}entrance\b|\bentrance (on|off|at) [A-Z]\w+ (street|road|lane|avenue|way)\b|\binstead\b|\balternatively\b/i;

const RULES: Rule[] = [
  // Step-free access
  { id: 'stairs-only', req: 'step_free_access', status: 'unavailable', describe: 'Mentions stairs or steps on the route', re: /\b(stairs? only|only (by|via) (the )?stairs|(\d+|several|a few|a flight of|some) (steps|stairs)|steps (up )?(to|at|into) the (main )?(entrance|door|hall|building)|no (lift|elevator|ramp)|lifts? (is |are )?(out of (service|order)|not (working|available))|not wheelchair[- ]accessible|no step[- ]free|revolving doors?|(main|central) staircase|via the staircase|(has|have|there are|there is a) (steps|stairs|a staircase)|stairs (to|at|into)|up the stairs)\b/i },
  { id: 'step-free-alt', req: 'step_free_access', status: 'confirmed', describe: 'Step-free alternative route', re: /\b(step[- ]free|level access|wheelchair[- ]accessible|ramp(ed)?|accessible entrance)\b.*\b(side|rear|back|alternative|east|west|north|south)\b|\b(side|rear|back|alternative|east|west|north|south) (entrance|door)\b.*\b(step[- ]free|level|ramp|wheelchair|lift)\b/i, accommodation: 'Step-free alternative entrance' },
  { id: 'step-free', req: 'step_free_access', status: 'confirmed', describe: 'States step-free access', re: /\b(step[- ]free|level access|wheelchair[- ]accessible|ramps?|lifts?|elevators?|accessible entrance|ground[- ]floor)\b/i, negatable: true },
  // Written announcements
  { id: 'audio-only', req: 'written_announcements', status: 'unavailable', describe: 'Announcements by audio only', re: /\b(loudspeakers?|public address|PA system|tannoy|called (out|by name|aloud|out loud)|names? (will be |are )?(called|read out)|announced (verbally|aloud|over)|verbal (announcements?|calls?)|audio announcements?|announcements? (will be )?(made|given) (verbally|aloud|over))\b/i },
  { id: 'written-ann', req: 'written_announcements', status: 'confirmed', describe: 'Announcements shown in writing', re: /\b(shown on (a |the )?(screens?|displays?|board)|displayed on (a |the )?(screens?|board|displays?)|display screens?|written (announcements?|notices?|on the (board|whiteboard))|notice board|in writing on|text message when|SMS (notification|when))\b/i, negatable: true },
  // Captions
  { id: 'no-captions', req: 'captioned_instructions', status: 'unavailable', describe: 'Spoken content without captions', re: /\b(no (live )?captions|without (captions|subtitles)|not captioned|spoken briefing|verbal briefing|briefing (will be )?(given )?(verbally|orally)|read (out )?aloud by)\b/i },
  { id: 'captions', req: 'captioned_instructions', status: 'confirmed', describe: 'Captions or interpretation provided', re: /\b(captions?|captioned|captioning|subtitles?|live transcripts?|CART|sign language interpret\w*)\b/i, negatable: true },
  // Plain language
  { id: 'plain', req: 'plain_language', status: 'confirmed', describe: 'Plain or easy-read version', re: /\b(easy[- ]read|plain[- ]language|plain English|simple language|easy language)\b/i, negatable: true },
  { id: 'formal-terms', req: 'plain_language', status: 'unavailable', describe: 'Formal or legal wording', confidence: 'inferred', re: /\b(pursuant|hereby|thereof|herein|aforementioned|notwithstanding|in accordance with (the )?(regulations|rules|section)|shall (be|not)|domicile|candidates are reminded that)\b/i },
  // Quiet / crowds
  { id: 'quiet-room', req: 'quiet_environment', status: 'confirmed', describe: 'Quiet space available', re: /\b(quiet (room|space|area|zone)|low[- ]noise|sensory (room|space)|calm (room|space)|(is|are) (very |generally |usually |always )?(quiet|calm))\b/i, negatable: true },
  { id: 'silent', req: 'quiet_environment', status: 'confirmed', describe: 'Silent conditions', re: /\b(silen(t|ce) (conditions|room|hall|examination)|in silence|must be silent)\b/i },
  { id: 'noisy', req: 'quiet_environment', status: 'unavailable', describe: 'Noisy or busy space', re: /\b(noisy|loud|echo\w*|open[- ]plan|lively|busy (corridor|hall|foyer|lobby|area|room|space|cafe)|next to (the |a |an )?(open[- ]plan )?(cafe|canteen))\b/i },
  { id: 'crowded', req: 'reduced_crowds', status: 'unavailable', describe: 'Crowded space or large group', re: /\b(crowded|very busy|busy at|peak times?|all (candidates|students|attendees|visitors|participants)|(\d{2,}) (candidates|students|attendees|people|participants|visitors)|large (groups?|crowds?))\b/i },
  { id: 'small-group', req: 'reduced_crowds', status: 'confirmed', describe: 'Small group or separate room', re: /\b(small[- ]group|separate room|individual room|staggered (arrival|entry|start)|less busy|quiet(er)? times?)\b/i, negatable: true },
  // Seating / standing
  { id: 'no-seating', req: 'seating', status: 'unavailable', describe: 'No seating', re: /\b(no (seats?|seating|chairs?)|standing (only|tables?|room only))\b/i },
  { id: 'seating', req: 'seating', status: 'confirmed', describe: 'Seating available', re: /\b(seats?|seating|seated|chairs?|benches?|sofas?)\b/i, negatable: true },
  { id: 'queue', req: 'avoid_standing', status: 'unavailable', describe: 'Standing queue', confidence: 'inferred', re: /\b(queue|queuing|queueing|stand(ing)? in (a )?line|line up|standing (queue|wait))\b/i },
  { id: 'seated-wait', req: 'avoid_standing', status: 'confirmed', describe: 'No need to stand', re: /\b(seated (queue|waiting|check[- ]in|registration)|no need to (queue|stand)|without queu\w*)\b/i },
  // Service desk
  { id: 'high-desk', req: 'accessible_desk', status: 'unavailable', describe: 'High counter or kiosk', re: /\b(high (counter|desk)|standing[- ]height|touch ?screen (kiosk|machine|terminal)|ticket machine)\b/i },
  { id: 'low-desk', req: 'accessible_desk', status: 'confirmed', describe: 'Lowered or seated desk', re: /\b(lowered (counter|desk|section)|seated (desk|counter)|accessible (counter|desk)|low counter)\b/i, negatable: true },
  // Restroom
  { id: 'restroom', req: 'accessible_restroom', status: 'confirmed', describe: 'Accessible restroom', re: /\b(accessible (toilets?|restrooms?|WCs?|bathrooms?)|disabled (toilets?|WCs?)|changing places)\b/i, negatable: true },
  // Walking
  { id: 'long-walk', req: 'reduced_walking', status: 'unavailable', describe: 'Long or difficult walk', re: /\b(long walk|steep|uphill|across (the )?campus|no (drop[- ]off|parking))\b/i },
  { id: 'short-walk', req: 'reduced_walking', status: 'confirmed', describe: 'Short route or close drop-off', re: /\b(drop[- ]off (point|zone|area)? ?(at|next to|outside|in front)|close to the entrance|short walk|(accessible|blue badge|disabled) parking)\b/i, negatable: true },
  // Text communication
  { id: 'phone-only', req: 'text_communication', status: 'unavailable', describe: 'Phone, intercom or post only', re: /\b(by (tele)?phone only|only by (tele)?phone|intercom|by post only|only by post|in person only|call (us|the office) to)\b/i },
  { id: 'text-contact', req: 'text_communication', status: 'confirmed', describe: 'Email, chat or text contact', re: /\b(e-?mail|chat|text message|SMS|online form|contact form|in writing|[\w.+-]+@[\w-]+\.[\w.]+)\b/i, negatable: true },
  // Schedule
  { id: 'unpredictable', req: 'predictable_schedule', status: 'unavailable', describe: 'Timing may vary', re: /\b(times? (may|can|might|will) (vary|change)|subject to change|when (invigilators|staff|the panel) (is|are) ready|varies|unpredictable|first come,? first served|walk-in|without (an )?appointment)\b/i },
  { id: 'fixed-time', req: 'predictable_schedule', status: 'confirmed', describe: 'Fixed time stated', re: /\b(\d{1,2}[:.]\d{2})\s*(–|-|to|until)\s*(\d{1,2}[:.]\d{2})\b|\b(fixed (time|start)|booked (slot|time)|time slot|appointment time)\b/i },
  // Steps / instructions
  { id: 'verbal-only', req: 'step_by_step', status: 'unavailable', describe: 'Instructions given verbally only', re: /\b(instructions (will be )?(given|explained) (verbally|orally)|explained verbally|verbal instructions)\b/i },
  { id: 'numbered', req: 'step_by_step', status: 'confirmed', describe: 'Step-by-step instructions', re: /\b(step[- ]by[- ]step|numbered (steps|list|instructions)|checklist)\b/i, negatable: true },
  // Processing time
  { id: 'strict-time', req: 'processing_time', status: 'unavailable', describe: 'Strict time limit', re: /\b(strict(ly)? (time[ds]?|limit|timing)|no extra time|time limit|(\d+)[- ]minute (limit|slot)|must finish (by|within))\b/i },
  { id: 'extra-time', req: 'processing_time', status: 'confirmed', describe: 'Extra time possible', re: /\b(extra time|additional time|extended time|rest breaks?)\b/i, negatable: true },
  // Advance information
  { id: 'no-advance', req: 'advance_information', status: 'unavailable', describe: 'Information only on the day', re: /\b(not (be )?(shared|provided|available|sent) in advance|(announced|given|provided|confirmed) on the day|no (materials|slides|questions) (in advance|beforehand))\b/i },
  { id: 'advance', req: 'advance_information', status: 'confirmed', describe: 'Information shared in advance', re: /\b(materials?|slides|questions|topics|agenda|timetable|programme|program|schedule|map|instructions|room|details)\b[^.]{0,40}\b(will be|are|is|can be|gets?)\s+(sent|shared|published|emailed|circulated|provided|available)\b[^.]{0,30}\b(in advance|beforehand|ahead of time|before the (day|event|exam|interview|appointment))\b|\b(sent|shared|published|emailed|circulated)\s+(\w+\s+){0,3}(in advance|beforehand|\d+ (days?|weeks?) (ahead|before))\b/i, negatable: true },
  // Navigation
  { id: 'unsigned', req: 'clear_navigation', status: 'unavailable', describe: 'Route hard to find', re: /\b(not signposted|no signs?|hard to find|difficult to find|confusing|inconsistent (room )?numbering|unmarked)\b/i },
  { id: 'signed', req: 'clear_navigation', status: 'confirmed', describe: 'Clearly signed route', re: /\b(signposted|follow the signs|clearly (marked|signed)|staff will (direct|guide|meet)|stewards?|will be met)\b/i, negatable: true },
  { id: 'no-map', req: 'visual_guidance', status: 'unavailable', describe: 'No map or visual guide', re: /\bno (map|floor plan|visual guide)\b/i },
  { id: 'map', req: 'visual_guidance', status: 'confirmed', describe: 'Map or visual guide', re: /\b(maps?|floor plans?|photo (guide|route)|pictograms?|visual (guide|route|story))\b/i, negatable: true },
  // Signage
  { id: 'poor-signs', req: 'high_contrast_signage', status: 'unavailable', describe: 'Small or low-contrast signs', re: /\b(small (signs?|print signs?)|low[- ]contrast|faded signs?|handwritten signs?|paper (room )?signs?)\b/i },
  { id: 'good-signs', req: 'high_contrast_signage', status: 'confirmed', describe: 'High-contrast signs', re: /\b(high[- ]contrast (signs?|signage)|large (print )?signs?|tactile signs?)\b/i, negatable: true },
  // Documents
  { id: 'paper-only', req: 'screen_reader_documents', status: 'unavailable', describe: 'Paper-only documents', re: /\b(paper only|paper[- ]based|printed (copy|copies|forms?|papers?) only|only (on|in) paper|hard ?copy only|handwritten|paper (form|copy|version)s?|on paper)\b/i },
  { id: 'digital-docs', req: 'screen_reader_documents', status: 'confirmed', describe: 'Accessible digital documents', re: /\b(accessible (pdf|documents?|formats?|digital)|screen[- ]readers?|digital (copy|version|format|papers?)|electronic (copy|version|format)|Word (document|format)|alternative formats?)\b/i, negatable: true },
  { id: 'small-print', req: 'large_print', status: 'unavailable', describe: 'Standard or small print', re: /\b(standard print|small print|(10|11) ?(pt|point))\b/i },
  { id: 'large-print', req: 'large_print', status: 'confirmed', describe: 'Large print', re: /\b(large[- ]print|enlarged|larger font|(16|18|20|24) ?(pt|point)|alternative formats?)\b/i, negatable: true },
  // Visual stimulation / lighting
  { id: 'flashing', req: 'reduced_visual_stimulation', status: 'unavailable', describe: 'Strong visual stimulation', re: /\b(flashing|strobe|video walls?|bright (displays?|screens?)|moving (adverts|images)|light show)\b/i },
  { id: 'flicker', req: 'predictable_lighting', status: 'unavailable', describe: 'Changing or flickering light', re: /\b(flicker\w*|lighting (changes|effects)|(stage|dynamic) lighting|lights? (will be )?dimmed)\b/i },
  { id: 'steady-light', req: 'predictable_lighting', status: 'confirmed', describe: 'Steady lighting', re: /\b(steady lighting|natural (day)?light|daylight|even lighting|no flashing)\b/i },
];

// ---------------------------------------------------------------------------
// v2 rule extensions (synonyms and alternative phrasing). Developed against the
// development set and the original held-out set only; the independent set in
// benchmark/independentCases.ts was written before these and is not used for tuning.
// ---------------------------------------------------------------------------

const V2_EXTENSIONS: Record<string, RegExp> = {
  'stairs-only': /\b(flights? of (stairs|steps)|steps between|(climb\w*|walk(ing)? up|go(ing)? up) (\w+ ){0,2}(steps|stairs)|(\w+) steps (up|down) to|staircase only|stepped (access|entrance)|no (step[- ]free|level) (access|entrance)|lifts? (is |are )?(currently )?(broken|under (repair|maintenance)))\b/i,
  'step-free-alt': /\b(use|via|through|using) the [\w\s-]{0,30}(entrance|door)\b[^.]*\b(ramp|step[- ]free|level|lift|elevator)\b|\b(step[- ]free|level|ramp(ed)?)\b[^.]*\b(entrance|access|route) (on|at|off|via|through|from)\b/i,
  'step-free': /\b(platform lift|stair ?lift|barrier[- ]free|no steps)\b/i,
  'audio-only': /\b(shout\w*|call(s|ed)? (out )?(your |each )?(names?|numbers?)|call (you|candidates|patients|visitors|applicants|people|everyone) (in|into|forward|up|through)|(staff|someone|a member of staff|the (invigilator|receptionist)) will call|over the (speakers?|intercom)|by (loud)?speaker)\b/i,
  'written-ann': /\b((appear|shown|displayed|show|display)\w* on (a |the )?([\w-]+ ){0,2}(screens?|monitors?|displays?|boards?)|(screens?|monitors?|displays?) (will )?(show|display)|visual (call|queue|ticket) (system|display)|electronic (board|display))\b/i,
  'no-captions': /\b(not (be )?(subtitled|captioned)|no (subtitles|transcripts?|interpreters?)|audio only)\b/i,
  'captions': /\b(sign language|interpreters?|BSL|ASL|DGS|speech[- ]to[- ]text|transcripts?)\b/i,
  'quiet-room': /\b(low[- ](stimulus|sensory|arousal)|sensory[- ]friendly|calm(ing)?[- ]down (room|space)|chill[- ]out (room|space|area)|quiet (corner|place|hour)|retreat (room|space))\b/i,
  'noisy': /\b(noise|crowded and loud|music (will be )?playing|background music)\b/i,
  'crowded': /\b(packed|hundreds of|many (people|visitors|candidates)|full (hall|room)|large (audience|hall))\b/i,
  'no-seating': /\b(no (place|where) to sit|nowhere to sit|seating is (not|un)available)\b/i,
  'queue': /\b((have|need|required|expected) to stand|stand(ing)? for (up to |about |around )?\d+|remain standing)\b/i,
  'high-desk': /\b((counter|desk|reception) (is|are) ([\w]+ )?(high|tall)|raised (counter|desk))\b/i,
  'low-desk': /\b(wheelchair[- ]height (counter|desk)|counter at (seated|wheelchair) height)\b/i,
  'restroom': /\b(accessible (loo|lavatory|lavatories)|wheelchair[- ]accessible (toilets?|restrooms?|WCs?))\b/i,
  'long-walk': /\b(\d+[- ]minutes?(')? walk|(\d+ ?(m|metres?|meters?|km)|long way) (from|away)|far from|parking (on[- ]site |nearby )?(is )?(not (possible|available)|unavailable|limited)|no (on[- ]site |nearby )?parking)\b/i,
  'short-walk': /\b(parking[^.]{0,40}\b(outside|next to|in front of|directly|right by|close to|near(by)?)\b|set[- ]down (point|area)|(directly|right) (outside|next to) the (main )?(entrance|building))\b/i,
  'phone-only': /\bonly\b[^.]{0,30}\b(by|via|over the|on the) (tele)?phone\b|\b(by|via) (tele)?phone\b[^.]{0,10}\bonly\b|\b(tele)?phone only\b/i,
  'text-contact': /\b(write to us|message us|WhatsApp|messaging|webchat|live chat)\b/i,
  'unpredictable': /\b((start(ing)? time|timing|schedule|times?)s? (\w+ ){0,3}(may|might|can|could) (change|vary|shift|be delayed|run late)|running (late|behind)|delays? (are|is) (possible|likely|common)|depending on (how|the number))\b/i,
  'fixed-time': /\b((starts?|begins?|opens?|start|begin) at \d{1,2}([:.]\d{2})?\s*(am|pm|sharp)?|\d{1,2}[:.]\d{2} sharp|scheduled (for|from|at) \d|at \d{1,2}[:.]\d{2})\b/i,
  'verbal-only': /\b(instructions? (are|will be) (read out|spoken)|told (verbally|on the day))\b/i,
  'strict-time': /\b((completed?|finish\w*|done) within \d+ (minutes|hours|mins)|\d+ (minutes|mins) (maximum|max|in total)|cannot be extended|no (extra|additional|extended) time)\b/i,
  'extra-time': /\b(more time|time extension|extended deadline|entitled to (additional|extra) time)\b/i,
  'no-advance': /\bnot (be )?(shared|provided|available|sent|given|released|published|disclosed)( to (you|candidates|applicants))? (in advance|beforehand|before (the|your)|ahead|until)\b|\bonly (be )?(revealed|given|shared|announced) (on the day|at the start)\b/i,
  'unsigned': /\b((signs|signage) (is|are) (limited|poor|sparse|unclear|missing)|(few|limited|little|poor|minimal) (signs|signage|signposting)|easy to get lost|maze[- ]like)\b/i,
  'signed': /\b(well[- ](signposted|signed|marked)|clear (signs|signage|directions)|(staff|volunteers|a guide) will (show|take|escort|accompany) you)\b/i,
  'map': /\b(route (map|description|guide)|directions? (with|including) (photos|pictures)|photos? of the (entrance|route|building))\b/i,
  'good-signs': /\b((yellow|white) (and|on) (black|dark|navy)|(black|dark) (and|on) (yellow|white)|contrasting colou?rs?|bold (signs?|lettering)|braille signs?)\b/i,
  'poor-signs': /\b(signs? (are|is) (small|faded|hard to read)|small (lettering|text) on (the )?signs?)\b/i,
  'paper-only': /\b((only|exclusively) (be )?(provided|available|given|issued)? ?(in|on) (print|paper|printed form)|printed form only|in printed form|no (digital|electronic) (copy|version|format))\b/i,
  'digital-docs': /\b(accessible [\w]+ (documents?|files?|versions?|formats?)|tagged pdf|online version|digital (copies|versions?|formats?)|electronic (copies|versions?)|accessible online form)\b/i,
  'large-print': /\b(large[- ]type|enlarged print|bigger print|giant print)\b/i,
};
for (const rule of RULES) {
  const ext = V2_EXTENSIONS[rule.id];
  if (ext) rule.re = new RegExp(`(?:${rule.re.source})|(?:${ext.source})`, 'i');
}

/** Hedged availability ("may be available", "subject to availability") makes a positive statement unknown, never confirmed. */
const UNCERTAIN_CUE = /\b(may (be|not be) (available|possible|provided|offered)|might be (available|possible)|subject to (availability|demand)|where possible|if possible|cannot (be )?guarantee\w*|not guaranteed|we (will )?try to|depending on availability|limited availability|if (there is )?space (allows|permits)|availability (varies|is limited))\b/i;
/** Negation that follows the matched phrase ("parking on site is not possible"). */
const POST_NEG = /^[^.,;]{0,30}?\b((is|are|will be|was)\s+(not|no longer)\s+(possible|available|provided|offered|permitted|allowed|in use|working)|(is|are)n't (possible|available|provided|offered)|unavailable|out of (order|service))\b/i;

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

function toMinutes(value: number, unit: string): number {
  return /^h/i.test(unit) ? value * 60 : value;
}

function extractNumbers(sentences: TextSentence[]): ExtractedNumber[] {
  const out: ExtractedNumber[] = [];
  let n = 0;
  for (const s of sentences) {
    const t = s.text;
    // "arrive 45 minutes before" → waiting time
    const arrive = t.match(/\barriv\w*\s+(at least\s+|no later than\s+)?(\d{1,3})\s*(min\w*|hours?|hrs?)\s+(early|before|prior)/i);
    if (arrive) {
      out.push({ id: `num-${n++}`, kind: 'wait', value: Math.max(0, toMinutes(+arrive[2], arrive[3]) - 5), sentenceIndex: s.index, matched: arrive[0], stageKind: 'waiting', estimated: true });
    }
    // "wait up to 20 to 90 minutes", "waiting time of 30 minutes"
    const wait = t.match(/\bwait\w*(?:\s+time)?\s+(?:of|is|can be|may be|could be|for|up to|about|around|approximately|between)?\s*(?:up to\s+|about\s+|around\s+|approximately\s+)?(\d{1,3})(?:\s*(?:–|-|to|and)\s*(\d{1,3}))?\s*(min\w*|hours?|hrs?)/i);
    if (wait && !arrive) {
      const v = toMinutes(+(wait[2] ?? wait[1]), wait[3]);
      out.push({ id: `num-${n++}`, kind: 'wait', value: v, sentenceIndex: s.index, matched: wait[0], stageKind: /queu/i.test(t) ? 'registration' : 'waiting', estimated: Boolean(wait[2]) });
    }
    // Distances: "350 m", "1.2 km", "600 metres from"
    const dist = t.match(/\b(\d{1,4}(?:[.,]\d+)?)\s?(m|metres|meters|km|kilometres|kilometers)\b(?=[^.]*\b(walk|from|away|distance|to the|between)\b)|\b(walk|distance|away)\b[^.]*?\b(\d{1,4}(?:[.,]\d+)?)\s?(m|metres|meters|km)\b/i);
    if (dist) {
      const raw = dist[1] ?? dist[5];
      const unit = dist[2] ?? dist[6];
      let v = parseFloat(raw.replace(',', '.'));
      if (/^k/i.test(unit)) v *= 1000;
      out.push({ id: `num-${n++}`, kind: 'walk', value: Math.round(v), sentenceIndex: s.index, matched: dist[0], stageKind: /\b(between|rooms?|sessions?)\b/i.test(t) ? 'navigation' : 'travel', estimated: false });
    } else {
      const walkMin = t.match(/\b(\d{1,2})[- ]minutes?[- ]walk/i);
      if (walkMin) {
        out.push({ id: `num-${n++}`, kind: 'walk', value: +walkMin[1] * 80, sentenceIndex: s.index, matched: walkMin[0], stageKind: 'travel', estimated: true });
      }
    }
  }
  return out;
}

function extractContacts(sentences: TextSentence[]): ExtractedContact[] {
  const out: ExtractedContact[] = [];
  for (const s of sentences) {
    for (const m of s.text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) out.push({ kind: 'email', value: m[0].replace(/\.$/, ''), sentenceIndex: s.index });
    for (const m of s.text.matchAll(/(?:\+\d{1,3}[\s-]?)?(?:\(\d+\)[\s-]?)?\d[\d\s/-]{6,}\d/g)) {
      if (/\d{1,2}[:.]\d{2}/.test(m[0])) continue;
      out.push({ kind: 'phone', value: m[0].trim(), sentenceIndex: s.index });
    }
    const dl = s.text.match(/\b(at least|no later than|by|before)\s+(\d{1,2}\s+(working\s+)?(days?|weeks?)(\s+(before|in advance|prior))?|\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)|(Monday|Tuesday|Wednesday|Thursday|Friday))\b/i);
    if (dl && REQUEST_CUE.test(s.text)) out.push({ kind: 'deadline', value: dl[0], sentenceIndex: s.index });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Activity and stage suggestions
// ---------------------------------------------------------------------------

function detectActivity(text: string): ActivityType {
  if (/\b(exam|examination|invigilat\w*|candidates?)\b/i.test(text)) return 'examination';
  if (/\b(interview|panel|hiring|recruit\w*|vacancy)\b/i.test(text)) return 'interview';
  if (/\b(conference|symposium|keynote|workshop|breakout)\b/i.test(text)) return 'conference';
  if (/\b(appointment|office|counter|residents|council|authority|administration|registration of|permit|benefits?)\b/i.test(text)) return 'appointment';
  return 'custom';
}

const ACTIVITY_NAMES: Record<ActivityType, string> = {
  examination: 'Examination',
  interview: 'Interview',
  appointment: 'Appointment',
  conference: 'Conference sessions',
  custom: 'Main activity',
};

function stageName(kind: StageKind, activity: ActivityType): string {
  switch (kind) {
    case 'travel':
      return 'Travel and arrival';
    case 'entry':
      return 'Enter the building';
    case 'registration':
      return activity === 'interview' ? 'Reception and check-in' : 'Registration and check-in';
    case 'waiting':
      return 'Waiting';
    case 'activity':
      return ACTIVITY_NAMES[activity];
    case 'navigation':
      return 'Moving between rooms';
    case 'social':
      return 'Breaks and social time';
    case 'exit':
      return 'Exit and follow-up';
  }
}

function guessTitle(text: string, activity: ActivityType): string {
  const firstLine = text.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? '';
  if (firstLine.length >= 4 && firstLine.length <= 80 && !/[.!?]$/.test(firstLine)) return firstLine.replace(/^(subject|re|title):\s*/i, '');
  return `${ACTIVITY_NAMES[activity]} (from pasted instructions)`;
}

// ---------------------------------------------------------------------------
// Main extraction
// ---------------------------------------------------------------------------

export function extractFromText(text: string, profile?: UserProfile): ExtractionResult {
  const sentences = splitSentences(text);
  const findings: ExtractedFinding[] = [];
  let fid = 0;
  let rulesMatched = 0;

  for (const s of sentences) {
    // Match on a diacritic-free copy ("café" → "cafe") so word boundaries work; offsets are unchanged.
    const plain = stripDiacritics(s.text);
    const cues = stageCues(plain);
    const matchedReqs = new Set<string>();
    for (const rule of RULES) {
      const m = plain.match(rule.re);
      if (!m) continue;
      let status = rule.status;
      let ruleText = rule.describe;
      if (rule.negatable && status === 'confirmed') {
        const before = plain.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0);
        const window = before.split(/\s+/).slice(-5).join(' ');
        const after = plain.slice((m.index ?? 0) + m[0].length);
        const post = after.match(POST_NEG);
        if (NEG.test(window)) {
          status = 'unavailable';
          ruleText = `${rule.describe} — negated ("${window.trim()} ${m[0]}")`;
        } else if (post) {
          status = 'unavailable';
          ruleText = `${rule.describe} — negated after the phrase ("${m[0]}${post[0]}")`;
        } else if (UNCERTAIN_CUE.test(plain)) {
          status = 'unknown';
          ruleText = `${rule.describe} — availability is uncertain ("${plain.match(UNCERTAIN_CUE)?.[0]}")`;
        }
      }
      const isRequest = REQUEST_CUE.test(plain);
      const isAlternative = Boolean(rule.accommodation) || ALTERNATIVE_CUE.test(plain);
      const asAccommodation = status === 'confirmed' && (isRequest || isAlternative) && rule.req !== 'text_communication' && rule.req !== 'predictable_schedule';
      // One finding per requirement and kind per sentence: the first (most specific) rule wins.
      // A sentence can still state both a barrier and an alternative ("stairs, but a side entrance").
      const key = `${rule.req}|${asAccommodation ? 'acc' : 'attr'}`;
      if (matchedReqs.has(key)) continue;
      rulesMatched++;
      matchedReqs.add(key);
      const stageKind = chooseStage(rule.req, cues);
      findings.push({
        id: `f-${fid++}`,
        requirementId: rule.req,
        status: asAccommodation ? 'confirmed' : status,
        stageKind,
        sentenceIndex: s.index,
        matched: m[0],
        rule: ruleText,
        kind: asAccommodation ? 'accommodation' : 'attribute',
        accommodationLabel: asAccommodation ? accommodationLabelFor(rule, m[0]) : undefined,
        availability: asAccommodation ? (isRequest ? 'on_request' : 'available') : undefined,
        confidence: rule.confidence ?? 'explicit',
        include: true,
      });
    }
  }

  // Numbered list → step-by-step instructions (inferred).
  const listLines = text.split('\n').filter((l) => /^\s*(\d+[.)]|[-•*])\s+\S/.test(l));
  if (listLines.length >= 3 && !findings.some((f) => f.requirementId === 'step_by_step')) {
    const first = sentences.find((s) => s.text.includes(listLines[0].trim().slice(0, 20))) ?? sentences[0];
    if (first) {
      findings.push({
        id: `f-${fid++}`, requirementId: 'step_by_step', status: 'confirmed', stageKind: 'activity', sentenceIndex: first.index,
        matched: `${listLines.length} list items`, rule: 'Instructions are given as a list', kind: 'attribute', confidence: 'inferred', include: true,
      });
    }
  }

  // Readability heuristic: very long sentences suggest the text is not plain language.
  const words = text.split(/\s+/).filter(Boolean).length;
  const avg = sentences.length ? words / sentences.length : 0;
  const longest = [...sentences].sort((a, b) => b.text.split(/\s+/).length - a.text.split(/\s+/).length)[0];
  if (longest && longest.text.split(/\s+/).length >= 40 && !findings.some((f) => f.requirementId === 'plain_language' && f.status === 'unavailable')) {
    findings.push({
      id: `f-${fid++}`, requirementId: 'plain_language', status: 'unavailable', stageKind: 'activity', sentenceIndex: longest.index,
      matched: `${longest.text.split(/\s+/).length}-word sentence`, rule: 'Very long sentence (40+ words)', kind: 'attribute', confidence: 'inferred', include: true,
    });
  }

  const numbers = extractNumbers(sentences);
  const contacts = extractContacts(sentences);
  const activityType = detectActivity(text);

  // Stage suggestions: core stages always, others when mentioned.
  const stageHits = new Map<StageKind, number[]>();
  for (const s of sentences) for (const k of stageCues(s.text)) stageHits.set(k, [...(stageHits.get(k) ?? []), s.index]);
  for (const f of findings) if (!stageHits.has(f.stageKind)) stageHits.set(f.stageKind, [f.sentenceIndex]);
  for (const nItem of numbers) if (!stageHits.has(nItem.stageKind)) stageHits.set(nItem.stageKind, [nItem.sentenceIndex]);
  const stages: SuggestedStage[] = STAGE_ORDER.filter((k) => CORE_STAGES.includes(k) || stageHits.has(k)).map((k) => ({
    kind: k,
    name: stageName(k, activityType),
    mentioned: stageHits.has(k),
    sentenceIndexes: stageHits.get(k) ?? [],
    include: true,
  }));

  const result: ExtractionResult = {
    text,
    sentences,
    findings,
    numbers,
    contacts,
    stages,
    activityType,
    title: guessTitle(text, activityType),
    missing: [],
    questions: [],
    stats: { words, sentences: sentences.length, averageSentenceWords: Math.round(avg * 10) / 10, rulesMatched },
  };
  if (profile) refreshGaps(result, profile);
  return result;
}

export function stripDiacritics(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function accommodationLabelFor(rule: Rule, matched: string): string {
  if (rule.accommodation) return rule.accommodation;
  const req = REQUIREMENT_MAP[rule.req];
  const m = matched.length <= 40 ? matched : req.shortLabel;
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} (${req.shortLabel.toLowerCase()})`;
}

/** Recompute missing information and questions after edits. */
export function refreshGaps(result: ExtractionResult, profile: UserProfile): ExtractionResult {
  const included = result.findings.filter((f) => f.include);
  const missing: MissingInfo[] = [];
  const questions: string[] = [];
  const stageNames = new Map(result.stages.map((s) => [s.kind, s.name]));
  for (const { id, importance } of activeRequirements(profile)) {
    const req = REQUIREMENT_MAP[id];
    const mentioned = req.numeric
      ? result.numbers.some((n) => n.kind === req.numeric)
      : included.some((f) => f.requirementId === id && f.status !== 'unknown');
    const stage = stageNames.get(DEFAULT_STAGE[id]) ?? 'the activity';
    if (!mentioned) {
      missing.push({ requirementId: id, importance });
      questions.push(req.question.replace('{stage}', `"${stage}"`));
      continue;
    }
    // Stated as unavailable, with no alternative mentioned → ask about alternatives.
    const unavailable = included.filter((f) => f.requirementId === id && f.status === 'unavailable');
    const hasAlternative = included.some((f) => f.requirementId === id && f.kind === 'accommodation');
    if (unavailable.length > 0 && !hasAlternative && importance === 'essential') {
      const at = stageNames.get(unavailable[0].stageKind) ?? stage;
      questions.push(`The information says ${req.phrase} is not available during "${at}". Is there an alternative I can use or request?`);
    }
  }
  const order = (q: MissingInfo) => (q.importance === 'essential' ? 0 : 1);
  missing.sort((a, b) => order(a) - order(b));
  result.missing = missing;
  result.questions = questions;
  return result;
}

// ---------------------------------------------------------------------------
// Journey construction from reviewed findings
// ---------------------------------------------------------------------------

/** Generic requestable accommodations, used only as "ask about" options with unknown availability. */
const ASK_ABOUT: Partial<Record<RequirementId, { label: string; resolves: RequirementId[] }>> = {
  step_free_access: { label: 'Step-free route or alternative entrance', resolves: ['step_free_access'] },
  written_announcements: { label: 'Written or visual announcements', resolves: ['written_announcements'] },
  quiet_environment: { label: 'Quiet waiting space', resolves: ['quiet_environment', 'reduced_crowds'] },
  reduced_crowds: { label: 'Less busy arrival time or separate space', resolves: ['reduced_crowds'] },
  avoid_standing: { label: 'Seated alternative to queuing', resolves: ['avoid_standing', 'seating'] },
  seating: { label: 'Reserved seating', resolves: ['seating'] },
  accessible_desk: { label: 'Lowered or seated service point', resolves: ['accessible_desk'] },
  plain_language: { label: 'Plain-language version of the instructions', resolves: ['plain_language'] },
  step_by_step: { label: 'Step-by-step written instructions', resolves: ['step_by_step'] },
  captioned_instructions: { label: 'Captions or written briefing', resolves: ['captioned_instructions'] },
  text_communication: { label: 'Contact by email or text message', resolves: ['text_communication'] },
  screen_reader_documents: { label: 'Documents in an accessible digital format', resolves: ['screen_reader_documents'] },
  large_print: { label: 'Large-print materials', resolves: ['large_print'] },
  processing_time: { label: 'Additional time', resolves: ['processing_time'] },
  advance_information: { label: 'Information sent in advance', resolves: ['advance_information'] },
  clear_navigation: { label: 'Route description or escort', resolves: ['clear_navigation'] },
  visual_guidance: { label: 'Map or photo route guide', resolves: ['visual_guidance'] },
  accessible_restroom: { label: 'Access to an accessible restroom', resolves: ['accessible_restroom'] },
  predictable_schedule: { label: 'Fixed time slot', resolves: ['predictable_schedule'] },
  reduced_visual_stimulation: { label: 'Low-stimulus space', resolves: ['reduced_visual_stimulation'] },
  predictable_lighting: { label: 'Steady lighting', resolves: ['predictable_lighting'] },
  high_contrast_signage: { label: 'High-contrast signs or a guide', resolves: ['high_contrast_signage'] },
  reduced_walking: { label: 'Closer drop-off point', resolves: ['reduced_walking'] },
};

export interface BuildOptions {
  title: string;
  organization: string;
  profile: UserProfile;
  addAskAbout: boolean;
  isSample: boolean;
}

function quote(s: string, max = 180): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function buildJourneyFromExtraction(result: ExtractionResult, opts: BuildOptions): Journey {
  const now = Date.now().toString(36);
  const includedStages = result.stages.filter((s) => s.include);
  const stageIdFor = new Map<StageKind, string>();
  includedStages.forEach((s, i) => stageIdFor.set(s.kind, `tx-${i + 1}-${s.kind}`));
  const findings = result.findings.filter((f) => f.include);
  const sentenceText = (i: number) => result.sentences[i]?.text ?? '';
  const fallbackStage = (kind: StageKind): StageKind => {
    if (stageIdFor.has(kind)) return kind;
    const req = includedStages.find((s) => s.kind === 'activity') ?? includedStages[0];
    return req?.kind ?? kind;
  };

  const stages: JourneyStage[] = includedStages.map((s, i) => {
    const here = findings.filter((f) => fallbackStage(f.stageKind) === s.kind && f.kind === 'attribute');
    const byReq = new Map<RequirementId, typeof here>();
    for (const f of here) byReq.set(f.requirementId, [...(byReq.get(f.requirementId) ?? []), f]);
    const attributes: AccessibilityAttribute[] = [];
    for (const [reqId, list] of byReq) {
      const statuses = new Set(list.map((f) => f.status));
      const conflicting = statuses.has('confirmed') && statuses.has('unavailable');
      const status = conflicting ? 'unknown' : list[0].status;
      attributes.push({
        requirementId: reqId,
        status,
        note: conflicting
          ? `Conflicting statements in the text — verify: "${quote(sentenceText(list[0].sentenceIndex), 90)}" / "${quote(sentenceText(list[1].sentenceIndex), 90)}"`
          : `"${quote(sentenceText(list[0].sentenceIndex))}"`,
        source: `Extracted from pasted text (sentence ${list[0].sentenceIndex + 1}, rule: ${list[0].rule})`,
      });
    }
    const wait = result.numbers.find((n) => n.kind === 'wait' && fallbackStage(n.stageKind) === s.kind);
    const walk = result.numbers.find((n) => n.kind === 'walk' && fallbackStage(n.stageKind) === s.kind);
    return {
      id: stageIdFor.get(s.kind)!,
      name: s.name,
      kind: s.kind,
      description: s.mentioned ? `Suggested from ${s.sentenceIndexes.length} sentence(s) in the pasted text.` : 'Not described in the pasted text.',
      waitMinutes: wait ? wait.value : null,
      walkMeters: walk ? walk.value : null,
      required: true,
      dependsOn: i === 0 ? [] : [stageIdFor.get(includedStages[i - 1].kind)!],
      attributes,
    };
  });

  const accommodations: Accommodation[] = [];
  let ai = 0;
  for (const f of findings.filter((x) => x.kind === 'accommodation')) {
    const stageId = stageIdFor.get(fallbackStage(f.stageKind));
    if (!stageId) continue;
    accommodations.push({
      id: `tx-acc-${ai++}`,
      label: f.accommodationLabel ?? REQUIREMENT_MAP[f.requirementId].label,
      description: `"${quote(sentenceText(f.sentenceIndex))}"`,
      stageIds: [stageId],
      resolves: [f.requirementId],
      availability: f.availability ?? 'unknown',
      timeCostMinutes: 0,
      effort: 'medium',
      costUnits: 3,
      dependsOn: [],
      source: `Extracted from pasted text (sentence ${f.sentenceIndex + 1}). Time cost not stated — modeled as 0 minutes.`,
    });
  }

  if (opts.addAskAbout) {
    for (const { id } of activeRequirements(opts.profile)) {
      const tmpl = ASK_ABOUT[id];
      if (!tmpl) continue;
      const covered = accommodations.some((a) => a.resolves.includes(id));
      if (covered) continue;
      const confirmedEverywhere = stages
        .filter((s) => REQUIREMENT_MAP[id].appliesTo.includes(s.kind) || s.attributes.some((a) => a.requirementId === id))
        .every((s) => s.attributes.find((a) => a.requirementId === id)?.status === 'confirmed');
      if (confirmedEverywhere) continue;
      const stageIds = stages
        .filter((s) => REQUIREMENT_MAP[id].appliesTo.includes(s.kind) || s.attributes.some((a) => a.requirementId === id))
        .filter((s) => s.attributes.find((a) => a.requirementId === id)?.status !== 'confirmed')
        .map((s) => s.id);
      if (stageIds.length === 0) continue;
      accommodations.push({
        id: `tx-ask-${id}`,
        label: `${tmpl.label} (ask the provider)`,
        description: 'Suggested by AccessPath as something to ask about. Not mentioned in the pasted text.',
        stageIds,
        resolves: tmpl.resolves,
        availability: 'unknown',
        timeCostMinutes: 0,
        effort: 'medium',
        costUnits: 3,
        dependsOn: [],
        source: 'Suggested by AccessPath — not stated in the pasted text. Availability unknown.',
      });
    }
  }

  return {
    schemaVersion: 1,
    id: `extracted-${now}`,
    title: opts.title.trim() || result.title,
    activityType: result.activityType,
    organization: opts.organization.trim() || 'Service provider (from pasted text)',
    location: '',
    description: `Built from ${result.stats.sentences} sentences of pasted instructions. Review every stage — unstated information is treated as unknown.`,
    isDemo: opts.isSample,
    dataNotice: opts.isSample
      ? 'Built from a fictional sample text. Not a real institution.'
      : 'Built from text you supplied. AccessPath has not verified any of this information.',
    origin: 'extracted',
    stages,
    accommodations,
  };
}

// ---------------------------------------------------------------------------
// Fictional sample texts
// ---------------------------------------------------------------------------

export const SAMPLE_TEXTS: { id: string; label: string; text: string }[] = [
  {
    id: 'exam-notice',
    label: 'Examination notice',
    text: `Final examination: Introductory Statistics (fictional sample)
Northbridge University — Examinations Office

Your written examination takes place on 14 March, 09:30–11:30, in Examination Hall C1, Building C.
Please arrive at least 45 minutes before the start. The main entrance to Building C has 9 steps.
Candidates must queue outside the hall for the identity check and show photo ID at the registration desk.
Announcements will be made over the loudspeaker when the hall opens.
Exam papers are provided on paper only.
Candidates are reminded that, pursuant to the examination regulations, any materials not expressly permitted shall be deposited at the front of the hall prior to the commencement of the examination.
If you require adjustments such as extra time or a separate room, please contact exams@northbridge.example at least 14 days before the exam.
The hall is about 350 m from the tram stop.
Results will be sent by email.`,
  },
  {
    id: 'interview-invite',
    label: 'Interview invitation',
    text: `Interview invitation — Logistics Planner (fictional sample)

Thank you for your application to Harbor Logistics. We would like to invite you to an interview on Tuesday at 14:00.
Our office is in Building 4, a 10-minute walk from the Eastport bus stop.
Please report to reception and announce yourself via the intercom at the main door.
The interview lasts 30 minutes and is followed by a 45-minute written task. Strict time limit applies to the task.
You will wait in our lobby, next to the open-plan café.
If you need any adjustments for the interview, please let us know by replying to this email.`,
  },
  {
    id: 'office-letter',
    label: 'Public office appointment',
    text: `Appointment confirmation (fictional sample)
City Residents' Office, Service Centre, Market Square

Your appointment for the registration of domicile is confirmed.
Please take a ticket from the ticket machine in the entrance hall. Waiting times can be 20 to 90 minutes at peak times.
Numbers are shown on display screens in the waiting hall.
Please bring the completed paper form and your ID.
The service centre has step-free access and accessible toilets on the ground floor.
Your confirmation will be sent by post only.`,
  },
];
