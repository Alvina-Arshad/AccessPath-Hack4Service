import { DEFAULT_PROFILE } from '../engine/requirements';
import { DEMO_SCENARIOS, EXAM_SCENARIO } from '../engine/scenarios';
import type { Journey, RequirementId, UserProfile } from '../engine/types';

export type Theme = 'light' | 'contrast' | 'dark';
export type TextScale = 100 | 112 | 125 | 150;

export interface DisplayPrefs {
  theme: Theme;
  textScale: TextScale;
  reducedMotion: boolean;
  relaxedSpacing: boolean;
  plainLanguage: boolean;
  sidebarCollapsed: boolean;
}

export interface PassportInclude {
  essential: boolean;
  preferred: boolean;
  communication: boolean;
  limits: boolean;
  journey: boolean;
  questions: boolean;
  notes: boolean;
}

export interface PassportSettings {
  displayName: string;
  notes: string;
  include: PassportInclude;
  excludedRequirements: RequirementId[];
  /** User-edited request text; null means "use the generated text". */
  requestText: string | null;
}

export interface SavedPlan {
  id: string;
  journeyId: string;
  journeyTitle: string;
  name: string;
  accommodationIds: string[];
  createdAt: string;
  compatibility: number | null;
  blocking: number;
}

export interface AppState {
  version: 1;
  profile: UserProfile;
  savedJourneys: Journey[];
  activeJourneyId: string;
  simulation: { journeyId: string; enabled: string[] };
  savedPlans: SavedPlan[];
  passport: PassportSettings;
  display: DisplayPrefs;
  /** Session only: organization simulation toggles. */
  orgEnabled: string[];
  /** Session only: planner work in progress. */
  plannerDraft: Journey | null;
  /** Session only: a message about storage problems. */
  storageNotice: string | null;
}

export const DEFAULT_DISPLAY: DisplayPrefs = {
  theme: 'light',
  textScale: 100,
  reducedMotion: false,
  relaxedSpacing: false,
  plainLanguage: false,
  sidebarCollapsed: false,
};

export const DEFAULT_PASSPORT: PassportSettings = {
  displayName: '',
  notes: '',
  include: { essential: true, preferred: true, communication: true, limits: true, journey: true, questions: true, notes: true },
  excludedRequirements: [],
  requestText: null,
};

export function initialState(): AppState {
  return {
    version: 1,
    profile: structuredClone(DEFAULT_PROFILE),
    savedJourneys: [],
    activeJourneyId: EXAM_SCENARIO.id,
    simulation: { journeyId: EXAM_SCENARIO.id, enabled: [] },
    savedPlans: [],
    passport: structuredClone(DEFAULT_PASSPORT),
    display: { ...DEFAULT_DISPLAY },
    orgEnabled: [],
    plannerDraft: null,
    storageNotice: null,
  };
}

export type Action =
  | { type: 'SET_PROFILE'; profile: UserProfile }
  | { type: 'SET_ACTIVE_JOURNEY'; id: string }
  | { type: 'SAVE_JOURNEY'; journey: Journey; activate?: boolean }
  | { type: 'DELETE_JOURNEY'; id: string }
  | { type: 'SET_SIMULATION'; enabled: string[] }
  | { type: 'SAVE_PLAN'; plan: SavedPlan }
  | { type: 'DELETE_PLAN'; id: string }
  | { type: 'SET_PASSPORT'; passport: PassportSettings }
  | { type: 'CLEAR_PASSPORT' }
  | { type: 'SET_DISPLAY'; display: Partial<DisplayPrefs> }
  | { type: 'SET_ORG'; enabled: string[] }
  | { type: 'SET_PLANNER_DRAFT'; draft: Journey | null }
  | { type: 'LOAD_DEMO' }
  | { type: 'RESET_DEMO' }
  | { type: 'CLEAR_ALL' }
  | { type: 'SET_STORAGE_NOTICE'; message: string | null }
  | { type: 'RESTORE_STATE'; state: AppState };

export function findJourney(state: Pick<AppState, 'savedJourneys'>, id: string): Journey | undefined {
  return state.savedJourneys.find((j) => j.id === id) ?? DEMO_SCENARIOS.find((j) => j.id === id);
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_PROFILE':
      return { ...state, profile: { ...action.profile, updatedAt: new Date().toISOString() } };
    case 'SET_ACTIVE_JOURNEY': {
      if (!findJourney(state, action.id)) return state;
      return { ...state, activeJourneyId: action.id, simulation: { journeyId: action.id, enabled: [] }, orgEnabled: [] };
    }
    case 'SAVE_JOURNEY': {
      const journey = { ...action.journey, updatedAt: new Date().toISOString() };
      const exists = state.savedJourneys.some((j) => j.id === journey.id);
      const savedJourneys = exists ? state.savedJourneys.map((j) => (j.id === journey.id ? journey : j)) : [journey, ...state.savedJourneys];
      const next = { ...state, savedJourneys };
      return action.activate ? { ...next, activeJourneyId: journey.id, simulation: { journeyId: journey.id, enabled: [] }, orgEnabled: [] } : next;
    }
    case 'DELETE_JOURNEY': {
      const savedJourneys = state.savedJourneys.filter((j) => j.id !== action.id);
      const active = state.activeJourneyId === action.id ? EXAM_SCENARIO.id : state.activeJourneyId;
      return {
        ...state,
        savedJourneys,
        activeJourneyId: active,
        simulation: active !== state.activeJourneyId ? { journeyId: active, enabled: [] } : state.simulation,
        savedPlans: state.savedPlans.filter((p) => p.journeyId !== action.id),
      };
    }
    case 'SET_SIMULATION':
      return { ...state, simulation: { journeyId: state.activeJourneyId, enabled: action.enabled } };
    case 'SAVE_PLAN':
      return { ...state, savedPlans: [action.plan, ...state.savedPlans].slice(0, 30) };
    case 'DELETE_PLAN':
      return { ...state, savedPlans: state.savedPlans.filter((p) => p.id !== action.id) };
    case 'SET_PASSPORT':
      return { ...state, passport: action.passport };
    case 'CLEAR_PASSPORT':
      return { ...state, passport: structuredClone(DEFAULT_PASSPORT) };
    case 'SET_DISPLAY':
      return { ...state, display: { ...state.display, ...action.display } };
    case 'SET_ORG':
      return { ...state, orgEnabled: action.enabled };
    case 'SET_PLANNER_DRAFT':
      return { ...state, plannerDraft: action.draft };
    case 'LOAD_DEMO':
      return {
        ...state,
        profile: structuredClone(DEFAULT_PROFILE),
        activeJourneyId: EXAM_SCENARIO.id,
        simulation: { journeyId: EXAM_SCENARIO.id, enabled: [] },
        orgEnabled: [],
      };
    case 'RESET_DEMO': {
      // Restore the demonstration; keep display preferences, which are accessibility settings.
      const fresh = initialState();
      return { ...fresh, display: state.display };
    }
    case 'CLEAR_ALL':
      return initialState();
    case 'SET_STORAGE_NOTICE':
      return { ...state, storageNotice: action.message };
    case 'RESTORE_STATE':
      // Restores a snapshot taken before the guided demo; display preferences stay as they are now.
      return { ...action.state, display: state.display };
  }
}
