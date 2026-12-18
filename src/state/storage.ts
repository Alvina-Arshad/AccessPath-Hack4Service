import { sanitizeProfile, validateJourneyImport } from '../engine/validation';
import type { Journey, RequirementId } from '../engine/types';
import { REQUIREMENT_IDS } from '../engine/types';
import { DEFAULT_DISPLAY, DEFAULT_PASSPORT, initialState } from './reducer';
import type { AppState, DisplayPrefs, PassportSettings, SavedPlan, TextScale, Theme } from './reducer';

/**
 * Versioned LocalStorage persistence. Only data the person explicitly saved is
 * stored, and only on this device. Corrupted data is backed up under a separate
 * key and replaced with defaults — the app never crashes on bad storage.
 */

export const STORAGE_KEY = 'accesspath:v1';
const BACKUP_KEY = 'accesspath:v1:unreadable-backup';

type Persisted = Pick<AppState, 'version' | 'profile' | 'savedJourneys' | 'activeJourneyId' | 'savedPlans' | 'passport' | 'display'>;

export function toPersisted(state: AppState): Persisted {
  return {
    version: 1,
    profile: state.profile,
    savedJourneys: state.savedJourneys,
    activeJourneyId: state.activeJourneyId,
    savedPlans: state.savedPlans,
    passport: state.passport,
    display: state.display,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function sanitizeDisplay(v: unknown): DisplayPrefs {
  if (!isObj(v)) return { ...DEFAULT_DISPLAY };
  const themes: Theme[] = ['light', 'contrast', 'dark'];
  const scales: TextScale[] = [100, 112, 125, 150];
  return {
    theme: themes.includes(v.theme as Theme) ? (v.theme as Theme) : 'light',
    textScale: scales.includes(v.textScale as TextScale) ? (v.textScale as TextScale) : 100,
    reducedMotion: v.reducedMotion === true,
    relaxedSpacing: v.relaxedSpacing === true,
    plainLanguage: v.plainLanguage === true,
    sidebarCollapsed: v.sidebarCollapsed === true,
  };
}

function sanitizePassport(v: unknown): PassportSettings {
  if (!isObj(v)) return structuredClone(DEFAULT_PASSPORT);
  const inc = isObj(v.include) ? v.include : {};
  const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
  return {
    displayName: typeof v.displayName === 'string' ? v.displayName.slice(0, 80) : '',
    notes: typeof v.notes === 'string' ? v.notes.slice(0, 2000) : '',
    include: {
      essential: bool(inc.essential, true),
      preferred: bool(inc.preferred, true),
      communication: bool(inc.communication, true),
      limits: bool(inc.limits, true),
      journey: bool(inc.journey, true),
      questions: bool(inc.questions, true),
      notes: bool(inc.notes, true),
    },
    excludedRequirements: Array.isArray(v.excludedRequirements)
      ? (v.excludedRequirements.filter((r) => (REQUIREMENT_IDS as readonly string[]).includes(r as string)) as RequirementId[])
      : [],
    requestText: typeof v.requestText === 'string' ? v.requestText.slice(0, 6000) : null,
  };
}

function sanitizePlans(v: unknown): SavedPlan[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(isObj)
    .filter((p) => typeof p.id === 'string' && typeof p.journeyId === 'string' && Array.isArray(p.accommodationIds))
    .slice(0, 30)
    .map((p) => ({
      id: String(p.id),
      journeyId: String(p.journeyId),
      journeyTitle: typeof p.journeyTitle === 'string' ? p.journeyTitle : '',
      name: typeof p.name === 'string' ? p.name.slice(0, 120) : 'Saved plan',
      accommodationIds: (p.accommodationIds as unknown[]).filter((x): x is string => typeof x === 'string'),
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
      compatibility: typeof p.compatibility === 'number' ? p.compatibility : null,
      blocking: typeof p.blocking === 'number' ? p.blocking : 0,
    }));
}

export interface LoadResult {
  state: AppState;
  notice: string | null;
}

export function loadState(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeLocalStorage()): LoadResult {
  const base = initialState();
  if (!storage) return { state: base, notice: null };
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: base, notice: 'Browser storage is not available. Changes will last until you close this tab.' };
  }
  if (!raw) return { state: base, notice: null };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    backup(storage, raw);
    return { state: base, notice: 'Saved data on this device could not be read, so the demonstration was restored. A backup of the unreadable data was kept.' };
  }
  if (!isObj(data) || data.version !== 1) {
    backup(storage, raw);
    return { state: base, notice: 'Saved data used an unsupported format, so the demonstration was restored.' };
  }
  const issues: string[] = [];
  const profile = sanitizeProfile(data.profile);
  if (!profile) issues.push('profile');
  const savedJourneys: Journey[] = [];
  if (Array.isArray(data.savedJourneys)) {
    for (const j of data.savedJourneys) {
      const r = validateJourneyImport(j);
      if (r.ok) {
        const origin = isObj(j) && typeof j.origin === 'string' && ['saved', 'imported', 'extracted'].includes(j.origin) ? (j.origin as Journey['origin']) : 'saved';
        savedJourneys.push({ ...r.journey, origin });
      } else issues.push('a saved journey');
    }
  }
  const state: AppState = {
    ...base,
    profile: profile ?? base.profile,
    savedJourneys,
    activeJourneyId: typeof data.activeJourneyId === 'string' ? data.activeJourneyId : base.activeJourneyId,
    savedPlans: sanitizePlans(data.savedPlans),
    passport: sanitizePassport(data.passport),
    display: sanitizeDisplay(data.display),
  };
  state.simulation = { journeyId: state.activeJourneyId, enabled: [] };
  if (issues.length) backup(storage, raw);
  return { state, notice: issues.length ? `Some saved data could not be used (${[...new Set(issues)].join(', ')}) and was skipped.` : null };
}

function backup(storage: Pick<Storage, 'setItem'>, raw: string) {
  try {
    storage.setItem(BACKUP_KEY, raw.slice(0, 200_000));
  } catch {
    /* ignore */
  }
}

export function saveState(state: AppState, storage: Pick<Storage, 'setItem'> | undefined = safeLocalStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(toPersisted(state)));
    return true;
  } catch {
    return false;
  }
}

export function clearStorage(storage: Pick<Storage, 'removeItem'> | undefined = safeLocalStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
    storage?.removeItem(BACKUP_KEY);
  } catch {
    /* ignore */
  }
}

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
