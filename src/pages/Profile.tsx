import { useEffect, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router';
import { Play, RotateCcw, Save } from 'lucide-react';
import { CATEGORY_LABELS, CATEGORY_ORDER, PROFILE_PRESETS, profileFromPreset, requirementsByCategory } from '../engine/requirements';
import type { Importance, UserProfile } from '../engine/types';
import { useAppState, useDispatch } from '../state/AppContext';
import { Button } from '../components/ui/Button';
import { Card, Notice, PageHeader } from '../components/ui/Primitives';
import { SelectField, TextField } from '../components/ui/Forms';
import { ConfirmDialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { cx } from '../lib/cx';

export function useUnsavedGuard(dirty: boolean) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  return (
    <ConfirmDialog open={blocker.state === 'blocked'} title="Discard unsaved changes?" confirmLabel="Discard changes" cancelLabel="Keep editing" tone="danger" onConfirm={() => blocker.proceed?.()} onCancel={() => blocker.reset?.()}>
      You have changes that are not saved. If you leave now, they will be lost.
    </ConfirmDialog>
  );
}

export function ImportancePicker({ value, onChange, label }: { value: Importance; onChange: (v: Importance) => void; label: string }) {
  const opts: { v: Importance; l: string }[] = [{ v: 'essential', l: 'Essential' }, { v: 'preferred', l: 'Preferred' }, { v: 'not_required', l: 'Not required' }];
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-control p-0.5">
      {opts.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)} className={cx('h-7 rounded px-2 text-xs font-medium whitespace-nowrap', value === o.v ? (o.v === 'essential' ? 'bg-brand text-on-brand' : o.v === 'preferred' ? 'bg-brand-soft text-brand' : 'bg-subtle text-ink') : 'text-ink-2 hover:bg-subtle')}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export function Profile() {
  const { profile } = useAppState();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [confirmReset, setConfirmReset] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const guard = useUnsavedGuard(dirty);
  const setImp = (id: string, v: Importance) => setDraft((d) => ({ ...d, presetId: 'custom', name: d.presetId === 'custom' ? d.name : `${d.name} (edited)`, preferences: { ...d.preferences, [id]: v } }));
  const save = () => {
    dispatch({ type: 'SET_PROFILE', profile: draft });
    notify('Profile saved on this device. All results were recalculated.');
  };

  return (
    <>
      <PageHeader
        title="Accessibility profile"
        subtitle="Choose what you need — not a diagnosis. Mark each item essential, preferred or not required."
        actions={
          <>
            <Button icon={RotateCcw} onClick={() => setConfirmReset(true)}>Reset</Button>
            <Button icon={Save} onClick={save} disabled={!dirty}>Save Profile</Button>
            <Button variant="primary" icon={Play} onClick={() => { if (dirty) dispatch({ type: 'SET_PROFILE', profile: draft }); setTimeout(() => navigate('/barriers'), 0); }}>Analyze Current Journey</Button>
          </>
        }
      />
      {dirty && <Notice tone="warn" role="status" className="mb-4">You have unsaved changes.</Notice>}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Preset" className="lg:col-span-2" description="Fictional starting points. Every preset can be changed.">
          <div className="grid gap-2 sm:grid-cols-2">
            {PROFILE_PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={draft.presetId === p.id} onClick={() => setDraft({ ...profileFromPreset(p.id), displayName: draft.displayName })} className={cx('rounded-md border px-3 py-2 text-left', draft.presetId === p.id ? 'border-brand bg-brand-soft' : 'border-line hover:bg-subtle')}>
                <span className="block text-sm font-medium text-ink">{p.name}</span>
                <span className="block text-xs text-ink-2">{p.summary}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card title="Limits (optional)">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <TextField label="Max waiting time (min)" type="number" min={0} max={600} value={draft.limits.maxWaitMinutes ?? ''} onChange={(e) => setDraft((d) => ({ ...d, limits: { ...d.limits, maxWaitMinutes: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }, preferences: { ...d.preferences, limit_wait: d.preferences.limit_wait && d.preferences.limit_wait !== 'not_required' ? d.preferences.limit_wait : 'preferred' } }))} />
              <SelectField label="Importance" value={draft.preferences.limit_wait ?? 'not_required'} onChange={(e) => setImp('limit_wait', e.target.value as Importance)} options={[{ value: 'essential', label: 'Essential' }, { value: 'preferred', label: 'Preferred' }, { value: 'not_required', label: 'Not required' }]} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <TextField label="Max walking distance (m)" type="number" min={0} max={20000} value={draft.limits.maxWalkMeters ?? ''} onChange={(e) => setDraft((d) => ({ ...d, limits: { ...d.limits, maxWalkMeters: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) }, preferences: { ...d.preferences, limit_walk: d.preferences.limit_walk && d.preferences.limit_walk !== 'not_required' ? d.preferences.limit_walk : 'preferred' } }))} />
              <SelectField label="Importance" value={draft.preferences.limit_walk ?? 'not_required'} onChange={(e) => setImp('limit_walk', e.target.value as Importance)} options={[{ value: 'essential', label: 'Essential' }, { value: 'preferred', label: 'Preferred' }, { value: 'not_required', label: 'Not required' }]} />
            </div>
            <p className="text-xs text-muted">Profile data stays on this device unless you export it.</p>
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {CATEGORY_ORDER.filter((c) => c !== 'limits').map((cat) => (
          <Card key={cat} title={CATEGORY_LABELS[cat]} bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {requirementsByCategory(cat).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium text-ink">{r.label}</p><p className="text-xs text-ink-2">{r.description}</p></div>
                  <ImportancePicker label={r.label} value={draft.preferences[r.id] ?? 'not_required'} onChange={(v) => setImp(r.id, v)} />
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <ConfirmDialog open={confirmReset} title="Reset profile?" confirmLabel="Reset" onCancel={() => setConfirmReset(false)} onConfirm={() => { setDraft(profileFromPreset('combined')); setConfirmReset(false); notify('Profile reset to the demonstration preset. Save to keep it.', 'info'); }}>
        This restores the combined demonstration preset in the editor. Nothing is saved until you choose Save Profile.
      </ConfirmDialog>
      {guard}
    </>
  );
}
