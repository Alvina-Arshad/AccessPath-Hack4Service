import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { analyzeJourney } from '../engine/accessibilityEngine';
import { optimizeJourney } from '../engine/journeyOptimizer';
import { EXAM_SCENARIO } from '../engine/scenarios';
import type { AnalysisResult, Journey, OptimizationResult } from '../engine/types';
import { findJourney, reducer } from './reducer';
import type { Action, AppState } from './reducer';
import { loadState, saveState } from './storage';

interface Derived {
  journey: Journey;
  analysis: AnalysisResult;
  optimization: OptimizationResult;
  simulated: AnalysisResult;
  /** Simulation toggles valid for the active journey. */
  simulationIds: string[];
}

const StateCtx = createContext<AppState | null>(null);
const DispatchCtx = createContext<Dispatch<Action> | null>(null);
const DerivedCtx = createContext<Derived | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const loaded = useRef<ReturnType<typeof loadState> | null>(null);
  if (loaded.current === null) loaded.current = loadState();
  const [state, dispatch] = useReducer(reducer, undefined, () => ({ ...loaded.current!.state, storageNotice: loaded.current!.notice }));

  // Persist only the durable subset; session-only fields are ignored by toPersisted.
  useEffect(() => {
    saveState(state);
  }, [state.profile, state.savedJourneys, state.activeJourneyId, state.savedPlans, state.passport, state.display]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apply display preferences to the document.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.display.theme;
    root.dataset.motion = state.display.reducedMotion ? 'reduced' : 'full';
    root.dataset.spacing = state.display.relaxedSpacing ? 'relaxed' : 'normal';
    root.style.fontSize = `${state.display.textScale}%`;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', state.display.theme === 'dark' ? '#0F1722' : '#F6F8FB');
  }, [state.display]);

  const journey = findJourney(state, state.activeJourneyId) ?? EXAM_SCENARIO;
  const simulationIds = useMemo(
    () => (state.simulation.journeyId === journey.id ? state.simulation.enabled.filter((id) => journey.accommodations.some((a) => a.id === id)) : []),
    [state.simulation, journey],
  );
  const analysis = useMemo(() => analyzeJourney(journey, state.profile), [journey, state.profile]);
  const optimization = useMemo(() => optimizeJourney(journey, state.profile), [journey, state.profile]);
  const simulated = useMemo(
    () => analyzeJourney(journey, state.profile, { apply: simulationIds, mode: 'simulation' }),
    [journey, state.profile, simulationIds],
  );
  const derived = useMemo(() => ({ journey, analysis, optimization, simulated, simulationIds }), [journey, analysis, optimization, simulated, simulationIds]);

  return (
    <StateCtx.Provider value={state}>
      <DispatchCtx.Provider value={dispatch}>
        <DerivedCtx.Provider value={derived}>{children}</DerivedCtx.Provider>
      </DispatchCtx.Provider>
    </StateCtx.Provider>
  );
}

export function useAppState(): AppState {
  const v = useContext(StateCtx);
  if (!v) throw new Error('useAppState outside AppProvider');
  return v;
}

export function useDispatch(): Dispatch<Action> {
  const v = useContext(DispatchCtx);
  if (!v) throw new Error('useDispatch outside AppProvider');
  return v;
}

export function useDerived(): Derived {
  const v = useContext(DerivedCtx);
  if (!v) throw new Error('useDerived outside AppProvider');
  return v;
}

export function usePlain(): boolean {
  return useAppState().display.plainLanguage;
}

/** Choose standard or plain-language wording based on the display setting. */
export function useWording() {
  const plain = usePlain();
  return (standard: string, simple: string) => (plain ? simple : standard);
}
