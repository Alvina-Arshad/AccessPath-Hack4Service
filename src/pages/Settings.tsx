import { useRef, useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { exportJourneyJson, parseJourneyJson } from '../engine/validation';
import { useAppState, useDerived, useDispatch } from '../state/AppContext';
import type { DisplayPrefs, TextScale, Theme } from '../state/reducer';
import { Button } from '../components/ui/Button';
import { Card, Notice, PageHeader } from '../components/ui/Primitives';
import { Segmented, Switch } from '../components/ui/Forms';
import { ConfirmDialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { downloadBlob } from '../lib/download';

export function ImportJourneyButton({ label = 'Import scenario JSON' }: { label?: string }) {
  const dispatch = useDispatch();
  const { notify } = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  return (
    <>
      <input ref={ref} type="file" accept="application/json,.json" className="sr-only" aria-label={label} tabIndex={-1} onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const r = parseJourneyJson(await f.text());
        e.target.value = '';
        if (r.ok) { dispatch({ type: 'SAVE_JOURNEY', journey: { ...r.journey, origin: 'imported' }, activate: true }); setErrors([]); notify(`Imported "${r.journey.title}".`); }
        else { setErrors(r.errors); notify('Import failed. See the errors below the button.', 'error'); }
      }} />
      <Button icon={Upload} onClick={() => ref.current?.click()}>{label}</Button>
      {errors.length > 0 && <Notice tone="crit" role="alert" className="mt-2" title="The file could not be imported"><ul className="list-disc pl-4">{errors.slice(0, 8).map((x) => <li key={x}>{x}</li>)}</ul></Notice>}
    </>
  );
}

export function Settings() {
  const { display } = useAppState();
  const { journey } = useDerived();
  const dispatch = useDispatch();
  const { notify } = useToast();
  const [confirm, setConfirm] = useState<null | 'reset' | 'clear'>(null);
  const set = (d: Partial<DisplayPrefs>) => dispatch({ type: 'SET_DISPLAY', display: d });
  return (
    <>
      <PageHeader title="Settings" subtitle="Display preferences and local data. Everything is stored only in this browser." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Display">
          <div className="space-y-4">
            <Segmented<Theme> legend="Theme" value={display.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'light', label: 'Light' }, { value: 'contrast', label: 'High contrast' }, { value: 'dark', label: 'Dark' }]} />
            <Segmented<string> legend="Text size" value={String(display.textScale)} onChange={(v) => set({ textScale: Number(v) as TextScale })} options={[{ value: '100', label: '100%' }, { value: '112', label: '112%' }, { value: '125', label: '125%' }, { value: '150', label: '150%' }]} />
            <Switch label="Reduce motion" description="Turns off transitions and smooth scrolling." checked={display.reducedMotion} onChange={(v) => set({ reducedMotion: v })} />
            <Switch label="Increase line spacing" checked={display.relaxedSpacing} onChange={(v) => set({ relaxedSpacing: v })} />
            <Switch label="Plain-language mode" description="Uses simpler wording for key instructions." checked={display.plainLanguage} onChange={(v) => set({ plainLanguage: v })} />
          </div>
        </Card>
        <Card title="Data on this device">
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} onClick={() => { downloadBlob(`${journey.id}.json`, exportJourneyJson(journey), 'application/json'); notify('Scenario exported.'); }}>Export current scenario</Button>
            <ImportJourneyButton />
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <Button icon={RotateCcw} onClick={() => setConfirm('reset')}>Reset demonstration</Button>
            <Button icon={Trash2} variant="danger" onClick={() => setConfirm('clear')}>Clear locally stored data</Button>
          </div>
          <p className="mt-3 text-xs text-ink-2">No analytics, tracking or server storage. Imported files are validated as data and never executed.</p>
        </Card>
      </div>
      <ConfirmDialog open={confirm === 'reset'} title="Reset demonstration?" confirmLabel="Reset" onCancel={() => setConfirm(null)} onConfirm={() => { dispatch({ type: 'RESET_DEMO' }); setConfirm(null); notify('Demonstration restored. Display settings kept.'); }}>Restores the demo profile, journey and simulation. Saved journeys and plans are removed.</ConfirmDialog>
      <ConfirmDialog open={confirm === 'clear'} title="Clear all local data?" tone="danger" confirmLabel="Clear everything" onCancel={() => setConfirm(null)} onConfirm={() => { dispatch({ type: 'CLEAR_ALL' }); setConfirm(null); notify('All locally stored data was removed.'); }}>Removes your profile, journeys, plans, passport and settings from this browser.</ConfirmDialog>
    </>
  );
}
