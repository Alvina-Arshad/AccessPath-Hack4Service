import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Download, Play, Plus, Save, Trash2 } from 'lucide-react';
import { ACTIVITY_TEMPLATES, CUSTOM_TEMPLATE, cloneJourney } from '../engine/scenarios';
import { REQUIREMENTS, REQUIREMENT_MAP, STAGE_KIND_LABELS } from '../engine/requirements';
import { AVAILABILITY_LABELS, EVIDENCE_LABELS, STATUS_LABELS, formatPercent, profileSummary } from '../engine/explanationEngine';
import { analyzeJourney } from '../engine/accessibilityEngine';
import { STAGE_KINDS, exportJourneyJson } from '../engine/validation';
import type { AccommodationAvailability, EvidenceStatus, Journey, JourneyStage, RequirementId, StageKind } from '../engine/types';
import { useAppState, useDispatch } from '../state/AppContext';
import { Button, IconButton } from '../components/ui/Button';
import { Badge, Card, ImportanceBadge, Notice, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { Checkbox, TextField } from '../components/ui/Forms';
import { useToast } from '../components/ui/Toast';
import { downloadBlob } from '../lib/download';
import { cx, uid } from '../lib/cx';
import { ImportJourneyButton } from './Settings';
import { ImportancePicker } from './Profile';

const STEPS = ['Choose activity', 'Configure journey', 'Confirm requirements', 'Analyze journey'];
const EVIDENCE: (EvidenceStatus | 'not_applicable')[] = ['confirmed', 'unavailable', 'unknown', 'not_applicable'];

export function Planner() {
  const state = useAppState();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [step, setStep] = useState(state.plannerDraft ? 1 : 0);
  const [draft, setDraftLocal] = useState<Journey | null>(state.plannerDraft);
  const [draftProfile, setDraftProfile] = useState(state.profile);
  const [error, setError] = useState<string | null>(null);
  const setDraft = (j: Journey) => { setDraftLocal(j); dispatch({ type: 'SET_PLANNER_DRAFT', draft: j }); };
  const editStage = (i: number, patch: Partial<JourneyStage>) => draft && setDraft({ ...draft, stages: draft.stages.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const setAttr = (i: number, r: RequirementId, status: EvidenceStatus | 'not_applicable') => {
    if (!draft) return;
    const s = draft.stages[i];
    const others = s.attributes.filter((a) => a.requirementId !== r);
    editStage(i, { attributes: status === 'unknown' ? others : [...others, { requirementId: r, status, source: 'Entered in Journey Planner' }] });
  };
  const move = (i: number, d: -1 | 1) => {
    if (!draft) return;
    const st = [...draft.stages];
    [st[i], st[i + d]] = [st[i + d], st[i]];
    setDraft({ ...draft, stages: st });
  };
  const choose = (j: Journey) => {
    const c = cloneJourney(j);
    c.id = `${c.id}-${uid()}`;
    c.origin = 'saved';
    setDraft(c);
    setStep(1);
  };
  const valid = () => {
    if (!draft) return 'Choose an activity first.';
    if (!draft.title.trim()) return 'Give the journey a title.';
    if (draft.stages.length === 0) return 'Add at least one stage.';
    if (draft.stages.some((s) => !s.name.trim())) return 'Every stage needs a name.';
    return null;
  };
  const go = (to: number) => { const e = to > step ? valid() : null; setError(e); if (!e) setStep(to); };
  const save = () => { const e = valid(); setError(e); if (e || !draft) return; dispatch({ type: 'SAVE_JOURNEY', journey: { ...draft, updatedAt: new Date().toISOString() }, activate: true }); notify(`Saved "${draft.title}" and made it the active journey.`); };
  const sum = profileSummary(draftProfile);
  const result = draft && step === 3 ? analyzeJourney(draft, draftProfile) : null;

  return (
    <>
      <PageHeader title="Journey planner" subtitle="Create or edit an activity journey, confirm your requirements and analyze it." actions={<><ImportJourneyButton /><Button icon={Save} onClick={save} disabled={!draft}>Save</Button></>} />
      <nav aria-label="Planner progress" className="mb-4">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" onClick={() => go(i)} disabled={i > 0 && !draft} aria-current={i === step ? 'step' : undefined} className={cx('flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm', i === step ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line bg-surface text-ink-2', i > 0 && !draft && 'opacity-60')}>
                <span className={cx('grid size-5 shrink-0 place-items-center rounded-full text-xs', i < step ? 'bg-ok-bg text-ok' : 'bg-subtle')}>{i < step ? <Check className="size-3" aria-hidden="true" /> : i + 1}</span>
                {s}{i < step && <span className="sr-only"> (completed)</span>}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {error && <Notice tone="crit" role="alert" className="mb-4">{error}</Notice>}

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[...ACTIVITY_TEMPLATES.filter((t) => t.type !== 'custom'), { type: 'custom', label: 'Custom activity', description: 'Start from a blank three-stage template.', journey: CUSTOM_TEMPLATE }].map((t) => (
            <button key={t.label} type="button" onClick={() => choose(t.journey)} className="rounded-lg border border-line bg-surface p-4 text-left hover:border-brand">
              <span className="block text-md font-semibold text-ink">{t.label}</span>
              <span className="mt-1 block text-sm text-ink-2">{t.description}</span>
              <span className="mt-2 block text-xs text-muted">{t.journey.stages.length} stages · {t.journey.isDemo ? 'fictional demo data' : 'template'}</span>
            </button>
          ))}
          {state.savedJourneys.map((j) => (
            <div key={j.id} className="rounded-lg border border-line bg-surface p-4">
              <p className="text-md font-semibold text-ink">{j.title}</p>
              <p className="text-xs text-muted">Saved · {j.stages.length} stages</p>
              <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => { setDraft(cloneJourney(j)); setStep(1); }}>Reopen</Button><Button size="sm" variant="danger" icon={Trash2} onClick={() => dispatch({ type: 'DELETE_JOURNEY', id: j.id })}>Delete</Button></div>
            </div>
          ))}
        </div>
      )}

      {step === 1 && draft && (
        <div className="space-y-4">
          <Card title="Journey details">
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <TextField label="Organization" value={draft.organization} onChange={(e) => setDraft({ ...draft, organization: e.target.value })} />
              <TextField label="Location" value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
            </div>
          </Card>
          {draft.stages.map((s, i) => {
            const accs = draft.accommodations.filter((a) => a.stageIds.includes(s.id));
            return (
              <Card key={s.id} title={`Stage ${i + 1}: ${s.name || 'Untitled'}`} actions={<>
                <IconButton icon={ArrowUp} label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label={`Move ${s.name} down`} disabled={i === draft.stages.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon={Trash2} label={`Remove ${s.name}`} onClick={() => setDraft({ ...draft, stages: draft.stages.filter((x) => x.id !== s.id).map((x) => ({ ...x, dependsOn: x.dependsOn.filter((d) => d !== s.id) })), accommodations: draft.accommodations.map((a) => ({ ...a, stageIds: a.stageIds.filter((x) => x !== s.id) })) })} />
              </>}>
                <div className="grid gap-3 sm:grid-cols-4">
                  <TextField label="Stage name" value={s.name} onChange={(e) => editStage(i, { name: e.target.value })} />
                  <label className="text-xs font-medium text-ink-2">Stage type
                    <select className="ap-control mt-1" value={s.kind} onChange={(e) => editStage(i, { kind: e.target.value as StageKind })}>{STAGE_KINDS.map((k) => <option key={k} value={k}>{STAGE_KIND_LABELS[k]}</option>)}</select>
                  </label>
                  <TextField label="Waiting time (min)" type="number" min={0} value={s.waitMinutes ?? ''} placeholder="unknown" onChange={(e) => editStage(i, { waitMinutes: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} />
                  <TextField label="Walking distance (m)" type="number" min={0} value={s.walkMeters ?? ''} placeholder="unknown" onChange={(e) => editStage(i, { walkMeters: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} />
                </div>
                <Checkbox className="mt-2" label="Required to complete the activity" checked={s.required} onChange={(v) => editStage(i, { required: v })} />
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-medium text-brand">Accessibility characteristics ({s.attributes.length} known)</summary>
                  <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                    {REQUIREMENTS.filter((r) => !r.numeric).map((r) => {
                      const cur = s.attributes.find((a) => a.requirementId === r.id)?.status ?? 'unknown';
                      return (
                        <label key={r.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="min-w-0 truncate" title={r.label}>{r.shortLabel}</span>
                          <select className="ap-control ap-control-sm w-40" value={cur} onChange={(e) => setAttr(i, r.id, e.target.value as EvidenceStatus)}>{EVIDENCE.map((ev) => <option key={ev} value={ev}>{ev === 'not_applicable' ? 'Not applicable' : EVIDENCE_LABELS[ev as EvidenceStatus]}</option>)}</select>
                        </label>
                      );
                    })}
                  </div>
                </details>
                {accs.length > 0 && (
                  <div className="mt-3 border-t border-line pt-3">
                    <p className="mb-1.5 text-xs font-medium text-ink-2">Alternative accommodations</p>
                    <ul className="space-y-1.5">{accs.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{a.label} <span className="text-xs text-muted">({a.timeCostMinutes >= 0 ? '+' : ''}{a.timeCostMinutes} min modeled)</span></span>
                        <select aria-label={`Availability of ${a.label}`} className="ap-control ap-control-sm w-40" value={a.availability} onChange={(e) => setDraft({ ...draft, accommodations: draft.accommodations.map((x) => (x.id === a.id ? { ...x, availability: e.target.value as AccommodationAvailability } : x)) })}>
                          {(Object.keys(AVAILABILITY_LABELS) as AccommodationAvailability[]).map((k) => <option key={k} value={k}>{AVAILABILITY_LABELS[k]}</option>)}
                        </select>
                      </li>
                    ))}</ul>
                  </div>
                )}
              </Card>
            );
          })}
          <Button icon={Plus} onClick={() => { const prev = draft.stages[draft.stages.length - 1]; setDraft({ ...draft, stages: [...draft.stages, { id: `st-${uid()}`, name: 'New stage', kind: 'activity', description: '', waitMinutes: null, walkMeters: null, required: true, dependsOn: prev ? [prev.id] : [], attributes: [] }] }); }}>Add stage</Button>
        </div>
      )}

      {step === 2 && (
        <Card title="Requirements for this analysis" description="Changes here apply to this analysis. Save them to your profile if you want to keep them.">
          <ul className="divide-y divide-line">
            {[...sum.essential, ...sum.preferred].map((r) => (
              <li key={r} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-medium text-ink">{REQUIREMENT_MAP[r].label}</span>
                <ImportancePicker label={REQUIREMENT_MAP[r].label} value={draftProfile.preferences[r] ?? 'not_required'} onChange={(v) => setDraftProfile({ ...draftProfile, preferences: { ...draftProfile.preferences, [r]: v } })} />
              </li>
            ))}
            {sum.essential.length + sum.preferred.length === 0 && <li className="py-2 text-sm text-ink-2">No requirements selected. Edit your accessibility profile to add some.</li>}
          </ul>
          <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => { dispatch({ type: 'SET_PROFILE', profile: draftProfile }); notify('Requirements saved to your profile.'); }}>Save to profile</Button><Button size="sm" variant="ghost" onClick={() => navigate('/profile')}>Open full profile</Button></div>
        </Card>
      )}

      {step === 3 && result && draft && (
        <div className="space-y-4">
          <Card title={draft.title} actions={<StatusBadge status={result.status} />}>
            <p className="text-sm text-ink-2">Compatibility {formatPercent(result.compatibility)} · Evidence coverage {formatPercent(result.evidenceCoverage)} · {result.barriers.length} barriers · {result.counts.criticalFailurePoints} critical failure points.</p>
            <ul className="mt-3 divide-y divide-line">
              {result.stages.map((s) => (
                <li key={s.stageId} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{s.stageName}</span><span className="flex items-center gap-2"><span className="text-xs text-ink-2">{formatPercent(s.compatibility)}</span><StatusBadge status={s.status} /></span></li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap gap-1">{sum.essential.map((r) => <ImportanceBadge key={r} importance="essential" />).slice(0, 0)}<Badge>{STATUS_LABELS[result.status]}</Badge></div>
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Play} onClick={() => { const e = valid(); if (e) return setError(e); dispatch({ type: 'SET_PROFILE', profile: draftProfile }); dispatch({ type: 'SAVE_JOURNEY', journey: draft, activate: true }); navigate('/barriers'); }}>Save and open barrier analysis</Button>
            <Button icon={Download} onClick={() => downloadBlob(`${draft.id}.json`, exportJourneyJson(draft), 'application/json')}>Export JSON</Button>
          </div>
        </div>
      )}

      <div className="mt-4 flex justify-between border-t border-line pt-4">
        <Button icon={ArrowLeft} onClick={() => go(step - 1)} disabled={step === 0}>Back</Button>
        {step < 3 ? <Button variant="primary" onClick={() => go(step + 1)} disabled={!draft}>{step === 2 ? 'Analyze' : 'Next'} <ArrowRight className="size-4" aria-hidden="true" /></Button> : <Button onClick={save} icon={Save}>Save</Button>}
      </div>
    </>
  );
}
