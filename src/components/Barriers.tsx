import { useMemo, useState } from 'react';
import { Copy, Download, FileText, ScanSearch } from 'lucide-react';
import type { Barrier, Journey } from '../engine/types';
import { REQUIREMENT_MAP } from '../engine/requirements';
import { BARRIER_TYPE_LABELS, RESOLUTION_LABELS, RESOLUTION_SHORT, SEVERITY_LABELS, generateAccommodationRequest, providerQuestions } from '../engine/explanationEngine';
import { SEVERITY_ORDER } from '../engine/accessibilityEngine';
import { useAppState, useDerived } from '../state/AppContext';
import { copyText, downloadBlob } from '../lib/download';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { AvailabilityBadge, Badge, EmptyState, EvidenceBadge, ImportanceBadge, SeverityBadge } from './ui/Primitives';
import { SelectField, TextAreaField } from './ui/Forms';
import { SortTh, TableWrap, nextSort } from './ui/Table';
import type { SortDir } from './ui/Table';
import { useToast } from './ui/Toast';

type Key = 'severity' | 'stage' | 'title' | 'requirement' | 'resolution';

export function BarrierTable({ barriers, onOpen, compact = false, filters = true }: { barriers: Barrier[]; onOpen: (b: Barrier) => void; compact?: boolean; filters?: boolean }) {
  const { journey } = useDerived();
  const [sort, setSort] = useState<{ key: Key; dir: SortDir }>({ key: 'severity', dir: 'asc' });
  const [sev, setSev] = useState('all');
  const [stage, setStage] = useState('all');
  const [req, setReq] = useState('all');
  const [avail, setAvail] = useState('all');
  const [res, setRes] = useState('all');
  const reqs = [...new Set(barriers.map((b) => b.requirementId))];
  const rows = useMemo(() => {
    const f = barriers.filter(
      (b) =>
        (sev === 'all' || b.severity === sev) &&
        (stage === 'all' || b.stageId === stage) &&
        (req === 'all' || b.requirementId === req) &&
        (res === 'all' || b.resolution === res) &&
        (avail === 'all' || (avail === 'none' ? b.alternatives.length === 0 : b.alternatives.some((a) => a.availability === avail))),
    );
    const val = (b: Barrier): string | number =>
      sort.key === 'severity' ? SEVERITY_ORDER[b.severity] * 100 + b.stageIndex : sort.key === 'stage' ? b.stageIndex : sort.key === 'title' ? b.title : sort.key === 'requirement' ? REQUIREMENT_MAP[b.requirementId].label : b.resolution;
    return [...f].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'asc' ? c : -c;
    });
  }, [barriers, sev, stage, req, res, avail, sort]);
  const onSort = (k: Key) => setSort((s) => nextSort(s, k));

  return (
    <div>
      {filters && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          <SelectField label="Severity" size="sm" value={sev} onChange={(e) => setSev(e.target.value)} options={[{ value: 'all', label: 'All severities' }, ...(['critical', 'high', 'medium', 'low'] as const).map((s) => ({ value: s, label: SEVERITY_LABELS[s] }))]} />
          <SelectField label="Journey stage" size="sm" value={stage} onChange={(e) => setStage(e.target.value)} options={[{ value: 'all', label: 'All stages' }, ...journey.stages.map((s) => ({ value: s.id, label: s.name }))]} />
          {!compact && <SelectField label="Requirement" size="sm" value={req} onChange={(e) => setReq(e.target.value)} options={[{ value: 'all', label: 'All requirements' }, ...reqs.map((r) => ({ value: r, label: REQUIREMENT_MAP[r].label }))]} />}
          {!compact && <SelectField label="Accommodation availability" size="sm" value={avail} onChange={(e) => setAvail(e.target.value)} options={[{ value: 'all', label: 'Any' }, { value: 'available', label: 'Available' }, { value: 'on_request', label: 'On request' }, { value: 'unknown', label: 'Availability unknown' }, { value: 'unavailable', label: 'Unavailable' }, { value: 'none', label: 'No alternative listed' }]} />}
          <SelectField label="Resolution status" size="sm" value={res} onChange={(e) => setRes(e.target.value)} options={[{ value: 'all', label: 'All' }, ...(['resolvable', 'conditional', 'verify', 'unresolved'] as const).map((r) => ({ value: r, label: RESOLUTION_SHORT[r] }))]} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">{`${rows.length} barriers shown`}</p>
      {rows.length === 0 ? (
        <EmptyState icon={ScanSearch} title={barriers.length ? 'No barriers match these filters' : 'No barriers found'}>
          {barriers.length ? 'Change or clear the filters to see more.' : 'Every selected requirement is met according to the supplied information.'}
        </EmptyState>
      ) : (
        <TableWrap label="Barriers">
          <table className="ap-table min-w-[760px]">
            <thead>
              <tr>
                <SortTh label="Barrier" sortKey="title" sort={sort} onSort={onSort} />
                <SortTh label="Journey stage" sortKey="stage" sort={sort} onSort={onSort} />
                <SortTh label="Affected requirement" sortKey="requirement" sort={sort} onSort={onSort} />
                <SortTh label="Severity" sortKey="severity" sort={sort} onSort={onSort} />
                <SortTh label="Resolution" sortKey="resolution" sort={sort} onSort={onSort} />
                <th scope="col">Available action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="cursor-pointer" onClick={() => onOpen(b)}>
                  <td className="max-w-[260px]">
                    <button type="button" className="text-left font-medium text-ink hover:text-brand hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(b); }}>
                      {b.title}
                    </button>
                    {b.criticalFailurePoint && <div className="mt-0.5 text-xs font-medium text-crit">Critical failure point</div>}
                  </td>
                  <td className="text-ink-2">{b.stageName}</td>
                  <td className="text-ink-2">
                    {REQUIREMENT_MAP[b.requirementId].shortLabel} <span className="text-xs text-muted">({b.importance})</span>
                  </td>
                  <td><SeverityBadge severity={b.severity} /></td>
                  <td><Badge tone={b.resolution === 'resolvable' ? 'ok' : b.resolution === 'unresolved' ? 'crit' : 'warn'}>{RESOLUTION_SHORT[b.resolution]}</Badge></td>
                  <td className="max-w-[280px] text-xs text-ink-2"><span className="line-clamp-2" title={b.nextAction}>{b.nextAction}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  );
}

export function BarrierDrawer({ barrier, onClose, onRequest }: { barrier: Barrier | null; onClose: () => void; onRequest: (b: Barrier) => void }) {
  const { journey } = useDerived();
  const b = barrier;
  const req = b ? REQUIREMENT_MAP[b.requirementId] : null;
  return (
    <Dialog
      open={Boolean(b)}
      onClose={onClose}
      variant="drawer"
      title={b?.title ?? ''}
      description={b ? `${b.stageName} · ${BARRIER_TYPE_LABELS[b.type]}` : undefined}
      footer={b && <Button variant="primary" icon={FileText} onClick={() => onRequest(b)}>Generate accommodation request</Button>}
    >
      {b && req && (
        <dl className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-1.5">
            <SeverityBadge severity={b.severity} />
            <ImportanceBadge importance={b.importance} />
            <EvidenceBadge evidence={b.evidence} />
          </div>
          {b.criticalFailurePoint && (
            <p className="rounded-md border border-crit/30 bg-crit-bg px-3 py-2 text-crit">
              Critical failure point: while unresolved, {b.downstreamStageIds.length} later stage{b.downstreamStageIds.length === 1 ? '' : 's'} cannot be reached and the activity cannot be completed.
            </p>
          )}
          <div><dt className="font-semibold text-ink">What the problem is</dt><dd className="mt-0.5 text-ink-2">{b.problem}</dd></div>
          <div><dt className="font-semibold text-ink">Where it occurs</dt><dd className="mt-0.5 text-ink-2">Stage {b.stageIndex + 1}: {b.stageName}</dd></div>
          <div><dt className="font-semibold text-ink">Which preference it affects</dt><dd className="mt-0.5 text-ink-2">{req.label} ({b.importance}) — {req.description}</dd></div>
          <div><dt className="font-semibold text-ink">Why it matters</dt><dd className="mt-0.5 text-ink-2">{b.whyItMatters}</dd></div>
          <div>
            <dt className="font-semibold text-ink">Available alternatives</dt>
            <dd className="mt-1">
              {b.alternatives.length === 0 ? (
                <span className="text-ink-2">No alternative is listed in the supplied data.</span>
              ) : (
                <ul className="space-y-1.5">
                  {b.alternatives.map((a) => (
                    <li key={a.accommodationId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-2.5 py-1.5">
                      <span className="text-ink">{a.label}{a.dependsOn.length > 0 && <span className="block text-xs text-muted">Requires: {a.dependsOn.map((d) => journey.accommodations.find((x) => x.id === d)?.label).join(', ')}</span>}</span>
                      <AvailabilityBadge availability={a.availability} />
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
          <div><dt className="font-semibold text-ink">Information source and verification</dt><dd className="mt-0.5 text-ink-2">{b.source}. {journey.isDemo && 'Fictional demonstration data — not verified.'}</dd></div>
          <div><dt className="font-semibold text-ink">Resolution status</dt><dd className="mt-0.5 text-ink-2">{RESOLUTION_LABELS[b.resolution]}</dd></div>
          <div><dt className="font-semibold text-ink">Suggested next action</dt><dd className="mt-0.5 text-ink-2">{b.nextAction}</dd></div>
        </dl>
      )}
    </Dialog>
  );
}

export function RequestDialog({ open, onClose, barriers, journey }: { open: boolean; onClose: () => void; barriers: Barrier[]; journey: Journey }) {
  const { passport, profile } = useAppState();
  const { analysis } = useDerived();
  const { notify } = useToast();
  const generated = useMemo(
    () =>
      generateAccommodationRequest(journey, {
        displayName: passport.displayName,
        barriers,
        questions: providerQuestions(journey, { ...analysis, barriers }, 5),
        preferWritten: profile.preferences.text_communication !== undefined && profile.preferences.text_communication !== 'not_required',
      }),
    [journey, passport.displayName, barriers, analysis, profile],
  );
  const [text, setText] = useState(generated);
  const [lastGen, setLastGen] = useState(generated);
  if (generated !== lastGen) {
    setLastGen(generated);
    setText(generated);
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Accommodation request"
      description="Editable plain-language text. AccessPath never sends anything — you decide whether and how to share it."
      footer={
        <>
          <Button icon={Copy} onClick={async () => notify((await copyText(text)) ? 'Request copied to clipboard.' : 'Copy failed — select the text and copy it manually.', 'success')}>Copy text</Button>
          <Button icon={Download} variant="primary" onClick={() => { downloadBlob('accommodation-request.txt', text, 'text/plain'); notify('Request downloaded as a text file.'); }}>Download .txt</Button>
        </>
      }
    >
      <TextAreaField label="Request text" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
    </Dialog>
  );
}
