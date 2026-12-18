import { REQUIREMENT_IDS } from './types';
import type {
  Accommodation,
  AccommodationAvailability,
  AccessibilityAttribute,
  ActivityType,
  Effort,
  Journey,
  JourneyStage,
  RequirementId,
  StageKind,
  UserProfile,
} from './types';

/**
 * Validation for imported and stored data. Imported content is treated purely
 * as data: it is parsed with JSON.parse, checked field by field, and copied into
 * fresh objects. Unknown fields are dropped. Nothing is ever executed.
 */

export const STAGE_KINDS: StageKind[] = ['travel', 'entry', 'registration', 'waiting', 'activity', 'navigation', 'social', 'exit'];
const ACTIVITY_TYPES: ActivityType[] = ['examination', 'interview', 'appointment', 'conference', 'custom'];
const EVIDENCE = ['confirmed', 'unavailable', 'unknown', 'assumed', 'not_applicable'] as const;
const AVAILABILITY: AccommodationAvailability[] = ['available', 'on_request', 'unknown', 'unavailable'];
const EFFORT: Effort[] = ['low', 'medium', 'high'];
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_IMPORT_BYTES = 512 * 1024;

export type ValidationResult = { ok: true; journey: Journey; warnings: string[] } | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

class Collector {
  errors: string[] = [];
  warnings: string[] = [];
  err(path: string, msg: string) {
    if (this.errors.length < 25) this.errors.push(`${path}: ${msg}`);
  }
}

function str(c: Collector, o: Obj, key: string, path: string, opts: { min?: number; max: number; fallback?: string }): string {
  const v = o[key];
  if (v === undefined || v === null) {
    if (opts.fallback !== undefined) return opts.fallback;
    c.err(`${path}.${key}`, 'is required');
    return '';
  }
  if (typeof v !== 'string') {
    c.err(`${path}.${key}`, 'must be text');
    return '';
  }
  const t = v.trim();
  if (t.length < (opts.min ?? 0)) c.err(`${path}.${key}`, `must be at least ${opts.min} character(s)`);
  if (t.length > opts.max) c.err(`${path}.${key}`, `must be at most ${opts.max} characters`);
  return t;
}

function num(c: Collector, o: Obj, key: string, path: string, opts: { min: number; max: number; nullable?: boolean; fallback?: number | null }): number | null {
  const v = o[key];
  if (v === undefined || v === null) {
    if (opts.nullable) return null;
    if (opts.fallback !== undefined) return opts.fallback;
    c.err(`${path}.${key}`, 'is required');
    return 0;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    c.err(`${path}.${key}`, 'must be a number');
    return 0;
  }
  if (v < opts.min || v > opts.max) c.err(`${path}.${key}`, `must be between ${opts.min} and ${opts.max}`);
  return v;
}

function oneOf<T extends string>(c: Collector, o: Obj, key: string, path: string, allowed: readonly T[], fallback?: T): T {
  const v = o[key];
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    c.err(`${path}.${key}`, `must be one of: ${allowed.join(', ')}`);
    return fallback ?? allowed[0];
  }
  return v as T;
}

function idList(c: Collector, o: Obj, key: string, path: string, known: Set<string>, max: number): string[] {
  const v = o[key];
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    c.err(`${path}.${key}`, 'must be a list');
    return [];
  }
  if (v.length > max) c.err(`${path}.${key}`, `must have at most ${max} entries`);
  const out: string[] = [];
  v.forEach((x, i) => {
    if (typeof x !== 'string' || !known.has(x)) c.err(`${path}.${key}[${i}]`, `refers to an unknown id "${String(x).slice(0, 40)}"`);
    else out.push(x);
  });
  return [...new Set(out)];
}

export function validateJourneyImport(input: unknown): ValidationResult {
  const c = new Collector();
  let root = input;
  if (isObj(root) && root.format === 'accesspath.journey') {
    if (root.version !== 1) return { ok: false, errors: [`Unsupported file version "${String(root.version)}". Expected version 1.`] };
    root = root.journey;
  }
  if (!isObj(root)) return { ok: false, errors: ['The file does not contain a journey object.'] };

  const title = str(c, root, 'title', 'journey', { min: 1, max: 120 });
  const organization = str(c, root, 'organization', 'journey', { max: 120, fallback: '' });
  const location = str(c, root, 'location', 'journey', { max: 160, fallback: '' });
  const description = str(c, root, 'description', 'journey', { max: 600, fallback: '' });
  const activityType = oneOf(c, root, 'activityType', 'journey', ACTIVITY_TYPES, 'custom');
  const dataNotice = str(c, root, 'dataNotice', 'journey', { max: 300, fallback: 'Imported scenario. Information is only as accurate as its source.' });
  const isDemo = typeof root.isDemo === 'boolean' ? root.isDemo : false;

  const rawStages = root.stages;
  if (!Array.isArray(rawStages) || rawStages.length === 0) {
    c.err('journey.stages', 'must be a non-empty list');
    return { ok: false, errors: c.errors };
  }
  if (rawStages.length > 20) c.err('journey.stages', 'must have at most 20 stages');

  const stageIds = new Set<string>();
  const stages: JourneyStage[] = [];
  rawStages.slice(0, 20).forEach((raw, i) => {
    const path = `stages[${i}]`;
    if (!isObj(raw)) {
      c.err(path, 'must be an object');
      return;
    }
    const id = str(c, raw, 'id', path, { min: 1, max: 64 });
    if (id && !ID_PATTERN.test(id)) c.err(`${path}.id`, 'may only contain letters, numbers, "-" and "_"');
    if (stageIds.has(id)) c.err(`${path}.id`, `duplicate id "${id}"`);
    const earlier = new Set(stageIds);
    stageIds.add(id);
    const attributes: AccessibilityAttribute[] = [];
    const rawAttrs = raw.attributes ?? [];
    if (!Array.isArray(rawAttrs)) c.err(`${path}.attributes`, 'must be a list');
    else {
      if (rawAttrs.length > 40) c.err(`${path}.attributes`, 'must have at most 40 entries');
      const seen = new Set<string>();
      rawAttrs.slice(0, 40).forEach((a, j) => {
        const ap = `${path}.attributes[${j}]`;
        if (!isObj(a)) return c.err(ap, 'must be an object');
        const requirementId = oneOf(c, a, 'requirementId', ap, REQUIREMENT_IDS);
        if (seen.has(requirementId)) c.err(`${ap}.requirementId`, `duplicate requirement "${requirementId}"`);
        seen.add(requirementId);
        attributes.push({
          requirementId: requirementId as RequirementId,
          status: oneOf(c, a, 'status', ap, EVIDENCE),
          note: str(c, a, 'note', ap, { max: 300, fallback: '' }) || undefined,
          source: str(c, a, 'source', ap, { max: 200, fallback: 'Imported scenario data' }),
        });
      });
    }
    const dependsOnRaw = raw.dependsOn;
    let dependsOn: string[];
    if (dependsOnRaw === undefined) dependsOn = i === 0 ? [] : [stages[stages.length - 1]?.id].filter(Boolean);
    else dependsOn = idList(c, raw, 'dependsOn', path, earlier, 20);
    stages.push({
      id,
      name: str(c, raw, 'name', path, { min: 1, max: 120 }),
      kind: oneOf(c, raw, 'kind', path, STAGE_KINDS),
      description: str(c, raw, 'description', path, { max: 500, fallback: '' }),
      waitMinutes: num(c, raw, 'waitMinutes', path, { min: 0, max: 1440, nullable: true }),
      walkMeters: num(c, raw, 'walkMeters', path, { min: 0, max: 20000, nullable: true }),
      required: typeof raw.required === 'boolean' ? raw.required : true,
      dependsOn,
      attributes,
    });
  });

  const rawAccs = root.accommodations ?? [];
  const accommodations: Accommodation[] = [];
  if (!Array.isArray(rawAccs)) c.err('journey.accommodations', 'must be a list');
  else {
    if (rawAccs.length > 40) c.err('journey.accommodations', 'must have at most 40 entries');
    const accIds = new Set<string>();
    rawAccs.slice(0, 40).forEach((raw, i) => {
      if (isObj(raw) && typeof raw.id === 'string') accIds.add(raw.id);
      void i;
    });
    const seen = new Set<string>();
    rawAccs.slice(0, 40).forEach((raw, i) => {
      const path = `accommodations[${i}]`;
      if (!isObj(raw)) return c.err(path, 'must be an object');
      const id = str(c, raw, 'id', path, { min: 1, max: 64 });
      if (id && !ID_PATTERN.test(id)) c.err(`${path}.id`, 'may only contain letters, numbers, "-" and "_"');
      if (seen.has(id)) c.err(`${path}.id`, `duplicate id "${id}"`);
      seen.add(id);
      const dependsOn = idList(c, raw, 'dependsOn', path, accIds, 10);
      if (dependsOn.includes(id)) c.err(`${path}.dependsOn`, 'cannot depend on itself');
      const effectsRaw = raw.effects;
      let effects: Accommodation['effects'];
      if (effectsRaw !== undefined) {
        if (!isObj(effectsRaw)) c.err(`${path}.effects`, 'must be an object');
        else {
          const w = num(c, effectsRaw, 'waitMinutes', `${path}.effects`, { min: 0, max: 1440, nullable: true });
          const d = num(c, effectsRaw, 'walkMetersDelta', `${path}.effects`, { min: -20000, max: 20000, nullable: true });
          effects = { ...(w !== null ? { waitMinutes: w } : {}), ...(d !== null ? { walkMetersDelta: d } : {}) };
        }
      }
      const resolvesRaw = raw.resolves ?? [];
      const resolves: RequirementId[] = [];
      if (!Array.isArray(resolvesRaw)) c.err(`${path}.resolves`, 'must be a list');
      else resolvesRaw.forEach((r, j) => {
        if (typeof r !== 'string' || !(REQUIREMENT_IDS as readonly string[]).includes(r)) c.err(`${path}.resolves[${j}]`, 'is not a known requirement');
        else resolves.push(r as RequirementId);
      });
      const lead = num(c, raw, 'requestLeadDays', path, { min: 0, max: 365, nullable: true });
      accommodations.push({
        id,
        label: str(c, raw, 'label', path, { min: 1, max: 120 }),
        description: str(c, raw, 'description', path, { max: 500, fallback: '' }),
        stageIds: idList(c, raw, 'stageIds', path, stageIds, 20),
        resolves: [...new Set(resolves)],
        availability: oneOf(c, raw, 'availability', path, AVAILABILITY),
        timeCostMinutes: num(c, raw, 'timeCostMinutes', path, { min: -600, max: 600, fallback: 0 }) ?? 0,
        effort: oneOf(c, raw, 'effort', path, EFFORT, 'medium'),
        costUnits: num(c, raw, 'costUnits', path, { min: 0, max: 10, fallback: 3 }) ?? 3,
        dependsOn,
        effects,
        requestLeadDays: lead ?? undefined,
        source: str(c, raw, 'source', path, { max: 200, fallback: 'Imported scenario data' }),
      });
    });
    // Dependency cycles.
    const byId = new Map(accommodations.map((a) => [a.id, a]));
    const state = new Map<string, number>();
    const visit = (id: string): boolean => {
      if (state.get(id) === 1) return true;
      if (state.get(id) === 2) return false;
      state.set(id, 1);
      for (const d of byId.get(id)?.dependsOn ?? []) if (visit(d)) return true;
      state.set(id, 2);
      return false;
    };
    for (const a of accommodations) if (visit(a.id)) {
      c.err('journey.accommodations', `dependency cycle involving "${a.id}"`);
      break;
    }
  }

  if (c.errors.length) return { ok: false, errors: c.errors };
  const journey: Journey = {
    schemaVersion: 1,
    id: typeof root.id === 'string' && ID_PATTERN.test(root.id) ? root.id : `imported-${Date.now().toString(36)}`,
    title,
    activityType,
    organization,
    location,
    description,
    isDemo,
    dataNotice,
    origin: 'imported',
    stages,
    accommodations,
  };
  return { ok: true, journey, warnings: c.warnings };
}

export function parseJourneyJson(text: string): ValidationResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, errors: [`The file is larger than ${MAX_IMPORT_BYTES / 1024} KB.`] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`The file is not valid JSON (${e instanceof Error ? e.message : 'parse error'}).`] };
  }
  return validateJourneyImport(data);
}

export function exportJourneyJson(journey: Journey): string {
  return JSON.stringify({ format: 'accesspath.journey', version: 1, exportedAt: new Date().toISOString(), journey }, null, 2);
}

/** Sanitize a stored profile; returns null when the data cannot be used. */
export function sanitizeProfile(input: unknown): UserProfile | null {
  if (!isObj(input) || !isObj(input.preferences) || !isObj(input.limits)) return null;
  const preferences: UserProfile['preferences'] = {};
  for (const [k, v] of Object.entries(input.preferences)) {
    if ((REQUIREMENT_IDS as readonly string[]).includes(k) && (v === 'essential' || v === 'preferred' || v === 'not_required')) {
      preferences[k as RequirementId] = v;
    }
  }
  const limitNum = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  return {
    id: typeof input.id === 'string' ? input.id.slice(0, 64) : 'my-profile',
    name: typeof input.name === 'string' ? input.name.slice(0, 120) : 'Custom profile',
    presetId: typeof input.presetId === 'string' ? input.presetId.slice(0, 40) : 'custom',
    preferences,
    limits: { maxWaitMinutes: limitNum(input.limits.maxWaitMinutes, 1440), maxWalkMeters: limitNum(input.limits.maxWalkMeters, 20000) },
    displayName: typeof input.displayName === 'string' ? input.displayName.slice(0, 80) : undefined,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : undefined,
  };
}
