import { useMemo, useState } from 'react';
import { Copy, Download, Eye, Printer, Save, Trash2 } from 'lucide-react';
import { REQUIREMENT_MAP } from '../engine/requirements';
import { generateAccommodationRequest, profileSummary, providerQuestions } from '../engine/explanationEngine';
import type { RequirementId } from '../engine/types';
import { useAppState, useDerived, useDispatch } from '../state/AppContext';
import type { PassportSettings } from '../state/reducer';
import { Button } from '../components/ui/Button';
import { Card, Notice, PageHeader } from '../components/ui/Primitives';
import { Checkbox, TextAreaField, TextField } from '../components/ui/Forms';
import { ConfirmDialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { copyText, downloadBlob } from '../lib/download';

const COMM: RequirementId[] = ['written_announcements', 'captioned_instructions', 'plain_language', 'visual_guidance', 'text_communication'];

export function Passport() {
  const state = useAppState();
  const { profile } = state;
  const { journey, analysis, optimization } = useDerived();
  const dispatch = useDispatch();
  const { notify } = useToast();
  const [p, setP] = useState<PassportSettings>(state.passport);
  const [reviewed, setReviewed] = useState(false);
  const [clear, setClear] = useState(false);
  const sum = profileSummary(profile);
  const keep = (r: RequirementId) => !p.excludedRequirements.includes(r);
  const essential = sum.essential.filter(keep);
  const preferred = sum.preferred.filter(keep);
  const questions = providerQuestions(journey, analysis, 6);
  const generated = useMemo(() => generateAccommodationRequest(journey, { displayName: p.displayName, barriers: optimization.original.barriers.filter((b) => keep(b.requirementId)), questions: p.include.questions ? questions : [], preferWritten: sum.essential.includes('text_communication') || sum.preferred.includes('text_communication') }), [journey, p, optimization, questions]); // eslint-disable-line react-hooks/exhaustive-deps
  const request = p.requestText ?? generated;
  const recLabels = optimization.recommended.accommodationIds.map((id) => journey.accommodations.find((a) => a.id === id)?.label).filter(Boolean) as string[];
  const limitText = (r: RequirementId) => (r === 'limit_wait' ? ` — at most ${profile.limits.maxWaitMinutes} min` : r === 'limit_walk' ? ` — at most ${profile.limits.maxWalkMeters} m` : '');
  const blocked = !reviewed;

  const asText = () => {
    const L: string[] = ['ACCESS PASSPORT', p.displayName ? `Name: ${p.displayName}` : '', 'Accessibility preferences — not medical information.', ''];
    if (p.include.essential && essential.length) L.push('Essential:', ...essential.map((r) => `- ${REQUIREMENT_MAP[r].label}${limitText(r)}`), '');
    if (p.include.preferred && preferred.length) L.push('Preferred:', ...preferred.map((r) => `- ${REQUIREMENT_MAP[r].label}${limitText(r)}`), '');
    if (p.include.communication) L.push('Communication:', ...[...essential, ...preferred].filter((r) => COMM.includes(r)).map((r) => `- ${REQUIREMENT_MAP[r].label}`), '');
    if (p.include.journey) L.push(`For: ${journey.title} (${journey.organization})`, ...recLabels.map((l) => `- ${l}`), '', request, '');
    if (p.include.notes && p.notes.trim()) L.push('Notes:', p.notes.trim());
    return L.filter((x, i) => x !== '' || L[i - 1] !== '').join('\n');
  };
  const set = (patch: Partial<PassportSettings>) => setP((x) => ({ ...x, ...patch }));

  return (
    <>
      <PageHeader
        title="Access Passport"
        subtitle="A portable summary of your accessibility preferences that you control. You choose what to include and whether to share it."
        actions={
          <>
            <Button icon={Trash2} variant="danger" onClick={() => setClear(true)}>Clear Passport</Button>
            <Button icon={Save} onClick={() => { dispatch({ type: 'SET_PASSPORT', passport: p }); notify('Passport details saved on this device.'); }}>Save details</Button>
            <Button icon={Eye} onClick={() => document.getElementById('passport-doc')?.scrollIntoView({ behavior: 'smooth' })}>Preview Passport</Button>
            <Button icon={Copy} disabled={blocked} onClick={async () => notify((await copyText(asText())) ? 'Passport copied as text.' : 'Copy failed.', 'success')}>Copy as Text</Button>
            <Button icon={Download} disabled={blocked} onClick={() => { downloadBlob('access-passport.json', JSON.stringify({ format: 'accesspath.passport', version: 1, displayName: p.displayName || undefined, essential: p.include.essential ? essential : [], preferred: p.include.preferred ? preferred : [], limits: p.include.limits ? profile.limits : undefined, journey: p.include.journey ? { title: journey.title, requests: recLabels, requestText: request } : undefined, notes: p.include.notes ? p.notes : undefined }, null, 2), 'application/json'); notify('Passport exported as JSON.'); }}>Export JSON</Button>
            <Button icon={Printer} variant="primary" disabled={blocked} onClick={() => window.print()}>Print / Save PDF</Button>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="print-hide space-y-4">
          <Card title="What to include">
            <TextField label="Display name (optional)" value={p.displayName} onChange={(e) => set({ displayName: e.target.value })} />
            <div className="mt-3 space-y-2">
              <Checkbox label="Essential accommodations" checked={p.include.essential} onChange={(v) => set({ include: { ...p.include, essential: v } })} />
              <Checkbox label="Preferred accommodations" checked={p.include.preferred} onChange={(v) => set({ include: { ...p.include, preferred: v } })} />
              <Checkbox label="Communication preferences" checked={p.include.communication} onChange={(v) => set({ include: { ...p.include, communication: v } })} />
              <Checkbox label="Journey-specific requests" checked={p.include.journey} onChange={(v) => set({ include: { ...p.include, journey: v } })} />
              <Checkbox label="Questions for the provider" checked={p.include.questions} onChange={(v) => set({ include: { ...p.include, questions: v } })} />
              <Checkbox label="My notes" checked={p.include.notes} onChange={(v) => set({ include: { ...p.include, notes: v } })} />
            </div>
            <fieldset className="mt-3">
              <legend className="mb-1 text-xs font-medium text-ink-2">Individual requirements</legend>
              <div className="space-y-1">{[...sum.essential, ...sum.preferred].map((r) => <Checkbox key={r} label={REQUIREMENT_MAP[r].label} checked={keep(r)} onChange={(v) => set({ excludedRequirements: v ? p.excludedRequirements.filter((x) => x !== r) : [...p.excludedRequirements, r] })} />)}</div>
            </fieldset>
          </Card>
          <Card title="Notes and request">
            <TextAreaField label="Notes (optional — no medical details needed)" rows={3} value={p.notes} onChange={(e) => set({ notes: e.target.value })} />
            <TextAreaField className="mt-3" label="Accommodation request (editable)" rows={10} value={request} onChange={(e) => set({ requestText: e.target.value })} />
            {p.requestText !== null && <Button size="sm" className="mt-2" onClick={() => set({ requestText: null })}>Regenerate from analysis</Button>}
          </Card>
          <Notice tone="info" title="You decide what to share">
            <Checkbox label="I have reviewed this passport and choose to share the selected information." checked={reviewed} onChange={setReviewed} />
            {!reviewed && <p className="mt-1 text-xs">Copy, export and print are available after review.</p>}
          </Notice>
        </div>

        <article id="passport-doc" aria-label="Passport preview" className="print-area rounded-lg border border-line bg-surface p-8 shadow-card">
          <header className="flex items-start justify-between gap-4 border-b-2 border-ink pb-3">
            <div>
              <p className="text-xs font-semibold tracking-widest text-ink-2 uppercase">Access Passport</p>
              <h2 className="text-xl font-semibold text-ink">{p.displayName || 'Accessibility preferences'}</h2>
              <p className="text-sm text-ink-2">Practical accessibility preferences — not medical information.</p>
            </div>
            <p className="text-right text-xs text-ink-2">Prepared with AccessPath<br />{new Date().toLocaleDateString()}</p>
          </header>
          {p.include.essential && essential.length > 0 && <section className="mt-4"><h3 className="text-md font-semibold">Essential</h3><ul className="mt-1 list-disc pl-5 text-sm">{essential.map((r) => <li key={r}>{REQUIREMENT_MAP[r].label}{limitText(r)}</li>)}</ul></section>}
          {p.include.preferred && preferred.length > 0 && <section className="mt-4"><h3 className="text-md font-semibold">Preferred</h3><ul className="mt-1 list-disc pl-5 text-sm">{preferred.map((r) => <li key={r}>{REQUIREMENT_MAP[r].label}{limitText(r)}</li>)}</ul></section>}
          {p.include.communication && <section className="mt-4"><h3 className="text-md font-semibold">Communication</h3><p className="text-sm">{[...essential, ...preferred].filter((r) => COMM.includes(r)).map((r) => REQUIREMENT_MAP[r].label).join('; ') || 'No specific communication preferences selected.'}</p></section>}
          {p.include.journey && <section className="mt-4"><h3 className="text-md font-semibold">For: {journey.title}</h3><p className="text-xs text-ink-2">{journey.organization}{journey.isDemo && ' · fictional demonstration'}</p>{recLabels.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm">{recLabels.map((l) => <li key={l}>{l}</li>)}</ul>}<pre className="mt-3 whitespace-pre-wrap rounded-md border border-line p-3 font-sans text-sm">{request}</pre></section>}
          {p.include.notes && p.notes.trim() && <section className="mt-4"><h3 className="text-md font-semibold">Notes</h3><p className="whitespace-pre-wrap text-sm">{p.notes}</p></section>}
        </article>
      </div>
      <ConfirmDialog open={clear} title="Clear passport?" tone="danger" confirmLabel="Clear passport" onCancel={() => setClear(false)} onConfirm={() => { dispatch({ type: 'CLEAR_PASSPORT' }); setP(structuredClone({ displayName: '', notes: '', include: { essential: true, preferred: true, communication: true, limits: true, journey: true, questions: true, notes: true }, excludedRequirements: [], requestText: null })); setClear(false); notify('Passport cleared.'); }}>
        This removes your display name, notes and edited request from this device.
      </ConfirmDialog>
    </>
  );
}
