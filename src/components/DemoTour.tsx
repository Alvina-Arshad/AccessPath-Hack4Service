import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, RotateCcw, X } from 'lucide-react';
import { SAMPLE_TEXTS, buildJourneyFromExtraction, extractFromText } from '../engine/textIntelligence';
import { DEFAULT_PROFILE } from '../engine/requirements';
import { minimumAccommodations } from '../engine/minimumAccommodation';
import type { Journey } from '../engine/types';
import { useAppState, useDispatch } from '../state/AppContext';
import type { AppState } from '../state/reducer';
import { Button } from './ui/Button';
import { ConfirmDialog } from './ui/Dialog';
import { useToast } from './ui/Toast';

const SAMPLE = SAMPLE_TEXTS[0];

interface Step { title: string; route: string; body: string }
const STEPS: Step[] = [
  { title: 'Real instructions', route: `/intake?sample=${SAMPLE.id}`, body: 'Start from a fictional exam notice, the kind of letter people actually receive. You could paste your own or upload a TXT or PDF.' },
  { title: 'Your requirements', route: '/profile', body: 'Requirements are preferences, not diagnoses. This demo profile marks step-free access, avoiding long standing and written announcements as essential.' },
  { title: 'Extracted evidence', route: `/intake?sample=${SAMPLE.id}&analyze=1`, body: 'Each finding links to the sentence it came from and can be corrected or excluded. Anything the letter does not mention stays unknown, and becomes a question for the provider.' },
  { title: 'Essential blockers', route: '/barriers', body: 'AccessPath built a journey from the reviewed evidence. Unmet essential requirements are critical failure points: one is enough to stop the whole activity, whatever the average score says.' },
  { title: 'Minimum accommodations', route: '/simulator', body: 'The optimizer searches combinations of accommodations for the smallest one that resolves your essential conflicts. Switch strategy to compare cost, time and inclusion.' },
  { title: 'Before and after', route: '/simulator', body: 'The recommended combination is now applied as a hypothetical simulation. Compare the original and modified journey stage by stage. Nothing here means the provider has agreed.' },
  { title: 'Access Passport', route: '/passport', body: 'Turn the result into a passport and an editable request you control. You decide what to share; nothing is sent automatically.' },
];

interface TourCtx { active: boolean; start: () => void }
const Ctx = createContext<TourCtx>({ active: false, start: () => {} });
export const useTour = () => useContext(Ctx);

export function DemoTourProvider({ children }: { children: ReactNode }) {
  const state = useAppState();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { notify } = useToast();
  const [asking, setAsking] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const backup = useRef<AppState | null>(null);
  const built = useRef<Journey | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const go = (i: number) => {
    if (i >= 3 && !built.current) {
      const r = extractFromText(SAMPLE.text, DEFAULT_PROFILE);
      const j = buildJourneyFromExtraction(r, { title: 'Exam notice (fictional demo)', organization: 'Northbridge University (fictional)', profile: DEFAULT_PROFILE, addAskAbout: true, isSample: true });
      built.current = j;
      dispatch({ type: 'SAVE_JOURNEY', journey: j, activate: true });
    }
    if (i === 5 && built.current) {
      const m = minimumAccommodations(built.current, [DEFAULT_PROFILE], { strategy: 'min_interventions' });
      dispatch({ type: 'SET_SIMULATION', enabled: m.recommended.accommodationIds });
    }
    if (i === 4) dispatch({ type: 'SET_SIMULATION', enabled: [] });
    setStep(i);
    navigate(STEPS[i].route);
  };
  const begin = () => {
    backup.current = structuredClone({ ...state, storageNotice: null });
    built.current = null;
    dispatch({ type: 'LOAD_DEMO' });
    setAsking(false);
    go(0);
  };
  const exit = () => {
    if (backup.current) dispatch({ type: 'RESTORE_STATE', state: backup.current });
    backup.current = null;
    built.current = null;
    setStep(null);
    navigate('/');
    notify('Demo closed. Your previous data was restored.', 'info');
  };
  useEffect(() => { if (step !== null) headingRef.current?.focus(); }, [step]);
  // Leave the tour state consistent if the user navigates elsewhere: the panel stays, so they can resume or exit.
  void location;

  return (
    <Ctx.Provider value={{ active: step !== null, start: () => setAsking(true) }}>
      {children}
      <ConfirmDialog open={asking} title="Start the interactive demo?" confirmLabel="Start demo" onCancel={() => setAsking(false)} onConfirm={begin}>
        The demo uses the real engine with a fictional exam notice. It temporarily replaces your profile, active journey and simulation. When you exit, your previous data is restored.
      </ConfirmDialog>
      {step !== null && (
        <section aria-labelledby="tour-title" data-testid="demo-tour" className="print-hide fixed inset-x-2 bottom-2 z-40 rounded-lg border border-line bg-surface p-3 shadow-pop sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[380px]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-2">Guided demo · Step {step + 1} of {STEPS.length}</p>
            <button type="button" onClick={exit} aria-label="Exit demo and restore my data" className="inline-flex size-7 items-center justify-center rounded-md text-ink-2 hover:bg-subtle"><X aria-hidden="true" className="size-4" /></button>
          </div>
          <div className="mt-1.5 flex gap-1" aria-hidden="true">{STEPS.map((s, i) => <span key={s.title} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-brand' : 'bg-bar-track'}`} />)}</div>
          <h2 id="tour-title" ref={headingRef} tabIndex={-1} className="mt-2 text-md font-semibold text-ink outline-none">{STEPS[step].title}</h2>
          <p className="mt-1 text-sm text-ink-2" aria-live="polite">{STEPS[step].body}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" icon={RotateCcw} variant="ghost" onClick={() => go(0)}>Restart</Button>
            <div className="flex gap-2">
              <Button size="sm" icon={ArrowLeft} onClick={() => go(step - 1)} disabled={step === 0}>Back</Button>
              {step < STEPS.length - 1 ? <Button size="sm" variant="primary" iconRight={ArrowRight} onClick={() => go(step + 1)}>Next</Button> : <Button size="sm" variant="primary" onClick={exit}>Finish</Button>}
            </div>
          </div>
        </section>
      )}
    </Ctx.Provider>
  );
}
