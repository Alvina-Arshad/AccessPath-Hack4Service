import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, CircleCheck, FileSearch, FlaskConical, Gauge, IdCard, Layers, ListChecks, PlayCircle, Plus, RotateCcw, ScanSearch, UserRoundCog } from 'lucide-react';
import { REQUIREMENT_MAP } from '../engine/requirements';
import { formatMinutes, formatPercent, plural, profileSummary } from '../engine/explanationEngine';
import type { Barrier } from '../engine/types';
import { useTour } from '../components/DemoTour';
import { useAppState, useDerived, useDispatch, useWording } from '../state/AppContext';
import { Button, ButtonLink } from '../components/ui/Button';
import { Badge, Card, Kpi, Notice, PageHeader, ScoreBar, StatusBadge } from '../components/ui/Primitives';
import { BarrierDrawer, BarrierTable, RequestDialog } from '../components/Barriers';
import { useToast } from '../components/ui/Toast';
import { cx } from '../lib/cx';

export function CriticalBanner() {
  const { analysis } = useDerived();
  const w = useWording();
  if (analysis.emptyReason === 'no_requirements') return <Notice tone="info" className="mb-4" title="No requirements selected">Select requirements in your Accessibility Profile to analyze this journey.</Notice>;
  if (!analysis.completable)
    return (
      <Notice tone="crit" role="status" className="mb-4" title={w('This activity cannot be completed as described', 'You may not be able to finish this activity')}>
        {plural(analysis.counts.criticalFailurePoints, 'critical failure point')} block the journey. The compatibility score covers known information only
        {analysis.counts.unverifiedEssential > 0 && <> — {plural(analysis.counts.unverifiedEssential, 'essential requirement')} are not confirmed</>}.
      </Notice>
    );
  if (analysis.counts.unverifiedEssential > 0)
    return <Notice tone="warn" className="mb-4" title="Verification required">{plural(analysis.counts.unverifiedEssential, 'essential requirement')} are not confirmed by the supplied information. Ask the provider before relying on this result.</Notice>;
  return null;
}

const STEPS = [
  { to: '/intake', label: 'Paste instructions', icon: FileSearch },
  { to: '/profile', label: 'Your requirements', icon: UserRoundCog },
  { to: '/barriers', label: 'Critical barriers', icon: ScanSearch },
  { to: '/simulator', label: 'Optimize accommodations', icon: FlaskConical },
  { to: '/passport', label: 'Access Passport', icon: IdCard },
];

export function Overview() {
  const { analysis, optimization, journey } = useDerived();
  const { profile } = useAppState();
  const tour = useTour();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notify } = useToast();
  const w = useWording();
  const [selected, setSelected] = useState<Barrier | null>(null);
  const [request, setRequest] = useState<Barrier | null>(null);
  const [stageId, setStageId] = useState(journey.stages[0]?.id);
  const rec = optimization.recommended.analysis;
  const alternatives = new Set(analysis.barriers.flatMap((b) => b.alternatives.filter((a) => a.availability !== 'unavailable').map((a) => a.accommodationId)));
  const sum = profileSummary(profile);
  const stage = analysis.stages.find((s) => s.stageId === stageId) ?? analysis.stages[0];

  return (
    <>
      <PageHeader
        title="Your accessibility journey"
        subtitle={w('Understand barriers. Explore alternatives. Participate with confidence.', 'See what may stop you. Find other ways. Take part.')}
        actions={
          <>
            <Button icon={PlayCircle} variant="primary" onClick={tour.start} disabled={tour.active}>Try Interactive Demo</Button>
            <Button icon={RotateCcw} onClick={() => { dispatch({ type: 'LOAD_DEMO' }); notify('Fictional university examination demo loaded.'); }}>Load Demo</Button>
            <Button icon={Plus} onClick={() => navigate('/planner')}>New Journey</Button>
          </>
        }
      />
      <nav aria-label="Guided workflow" className="mb-4 rounded-lg border border-line bg-surface px-3 py-2.5">
        <ol className="flex flex-wrap items-center gap-x-1 gap-y-2">
          {STEPS.map((s, i) => (
            <li key={s.to} className="flex items-center gap-1">
              <ButtonLink to={s.to} size="sm" variant={i === 0 ? 'subtle' : 'ghost'} icon={s.icon}>
                <span className="text-muted">{i + 1}.</span> {s.label}
              </ButtonLink>
              {i < STEPS.length - 1 && <ArrowRight aria-hidden="true" className="size-3.5 text-muted" />}
            </li>
          ))}
        </ol>
      </nav>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <span className="font-medium text-ink">{journey.title}</span>·<span>{journey.organization}</span>
        <StatusBadge status={analysis.status} long />
        {journey.isDemo && <Badge tone="warn">Fictional demonstration data</Badge>}
      </div>
      <CriticalBanner />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="Journey Compatibility" icon={Gauge} value={formatPercent(analysis.compatibility)} tone={analysis.counts.blocking ? 'crit' : 'neutral'} sub={`Evidence coverage ${formatPercent(analysis.evidenceCoverage)}`} info="Satisfied weight ÷ known applicable weight (essential = 5, preferred = 2). Unknown requirements are excluded and shown as evidence coverage. Describes the journey, not a person." />
        <Kpi label="Identified Barriers" icon={ScanSearch} value={analysis.counts.total} tone={analysis.counts.blocking ? 'crit' : 'neutral'} sub={`${analysis.counts.blocking} blocking · ${analysis.counts.unverifiedEssential} unverified essential`} info="Every selected requirement that is unmet or not confirmed at a stage where it applies." />
        <Kpi label="Available Alternatives" icon={Layers} value={alternatives.size} sub={`${analysis.counts.resolvable} barriers resolvable with confirmed options`} info="Distinct accommodations in the scenario data that address at least one barrier, excluding unavailable ones." />
        <Kpi label="Optimized Compatibility" icon={CircleCheck} value={formatPercent(optimization.compatibilityAfter)} tone="ok" sub={`${rec.counts.blocking} blocking · ${rec.counts.unverifiedEssential} to verify · ${formatMinutes(rec.addedMinutes)}`} info="Compatibility of the pathway recommended by the graph optimizer, using real availability: unconfirmed accommodations stay conditional." />
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-12">
        <Card title="Compatibility by stage" className="self-start xl:col-span-7" description="Known information only; hatched bars have no known evidence.">
          <ul className="divide-y divide-line" data-testid="stage-bars">
            {analysis.stages.map((s) => (
              <li key={s.stageId} className="stage-row grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1.5 py-2 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_3.5rem_8.5rem]">
                <span className="stage-label text-sm leading-5 break-words text-ink">{s.stageIndex + 1}. {s.stageName}</span>
                <span className="stage-pct text-right text-sm font-semibold tabular-nums md:order-3">{formatPercent(s.compatibility)}</span>
                <span className="stage-bar col-span-2 md:order-2 md:col-span-1"><ScoreBar value={s.compatibility} /></span>
                <span className="stage-status col-span-2 flex md:order-4 md:col-span-1 md:justify-end"><StatusBadge status={s.status} className="justify-center md:w-full" /></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Before vs. after optimization" className="xl:col-span-5" actions={<ButtonLink to="/simulator" size="sm" iconRight={ArrowRight}>Open simulator</ButtonLink>}>
          <div className="overflow-x-auto"><table className="ap-table">
            <caption className="sr-only">Standard journey compared with optimized pathway</caption>
            <thead><tr><th scope="col">Measure</th><th scope="col" className="text-right">Standard</th><th scope="col" className="text-right">Optimized</th></tr></thead>
            <tbody>
              {[
                ['Compatibility', formatPercent(analysis.compatibility), formatPercent(rec.compatibility)],
                ['Blocking barriers', analysis.counts.blocking, rec.counts.blocking],
                ['Unverified essential', analysis.counts.unverifiedEssential, rec.counts.unverifiedEssential],
                ['Preference conflicts', analysis.counts.preferenceConflicts, rec.counts.preferenceConflicts],
                ['Evidence coverage', formatPercent(analysis.evidenceCoverage), formatPercent(rec.evidenceCoverage)],
                ['Accommodations', 0, rec.appliedAccommodationIds.length],
                ['Modeled added time', '—', formatMinutes(rec.addedMinutes)],
              ].map(([k, a, b]) => (
                <tr key={String(k)}><th scope="row" className="!bg-transparent !text-sm !font-normal !text-ink-2">{k}</th><td className="text-right tabular-nums">{a}</td><td className="text-right font-semibold tabular-nums">{b}</td></tr>
              ))}
            </tbody>
          </table></div>
          <div className="mt-2"><StatusBadge status={rec.status} long /></div>
        </Card>
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-12">
        <Card title="Journey timeline" className="xl:col-span-7" description="Select a stage to see each requirement check.">
          <ol className="flex gap-1 overflow-x-auto pb-1">
            {analysis.stages.map((s) => (
              <li key={s.stageId} className="min-w-[118px] flex-1">
                <button type="button" aria-pressed={stage?.stageId === s.stageId} onClick={() => setStageId(s.stageId)} className={cx('w-full rounded-md border px-2 py-2 text-left', stage?.stageId === s.stageId ? 'border-brand bg-brand-soft' : 'border-line hover:bg-subtle', !s.reachable && 'ap-hatch')}>
                  <span className="block text-xs text-muted">Stage {s.stageIndex + 1}{!s.reachable && ' · unreachable'}</span>
                  <span className="line-clamp-2 block min-h-10 text-sm font-medium text-ink">{s.stageName}</span>
                  <span className="mt-1 block"><StatusBadge status={s.status} /></span>
                </button>
              </li>
            ))}
          </ol>
          {stage && (
            <ul className="mt-3 divide-y divide-line rounded-md border border-line">
              {stage.checks.length === 0 && <li className="px-3 py-2 text-sm text-ink-2">No selected requirement applies to this stage.</li>}
              {stage.checks.map((c) => (
                <li key={c.requirementId} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0"><span className="font-medium text-ink">{REQUIREMENT_MAP[c.requirementId].label}</span> <span className="text-xs text-muted">({c.importance})</span><span className="block text-xs text-ink-2">{c.note ?? 'Not stated in the supplied information.'}</span></span>
                  <Badge tone={c.outcome === 'satisfied' ? 'ok' : c.outcome === 'unmet' ? 'crit' : 'warn'}>{c.outcome === 'satisfied' ? 'Met' : c.outcome === 'unmet' ? 'Not met' : 'Unknown'}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Accessibility requirements" className="xl:col-span-5" actions={<ButtonLink to="/profile" size="sm" icon={ListChecks}>Edit profile</ButtonLink>}>
          <p className="mb-2 text-sm text-ink-2">{sum.essential.length} essential · {sum.preferred.length} preferred · preset: {profile.name}</p>
          <h3 className="mb-1 text-xs font-semibold text-ink-2">Essential</h3>
          <div className="mb-3 flex flex-wrap gap-1.5">{sum.essential.length ? sum.essential.map((r) => <Badge key={r} tone="brand">{REQUIREMENT_MAP[r].label}</Badge>) : <span className="text-sm text-muted">None</span>}</div>
          <h3 className="mb-1 text-xs font-semibold text-ink-2">Preferred</h3>
          <div className="flex flex-wrap gap-1.5">{sum.preferred.length ? sum.preferred.map((r) => <Badge key={r}>{REQUIREMENT_MAP[r].label}{r === 'limit_wait' ? ` (${profile.limits.maxWaitMinutes} min)` : r === 'limit_walk' ? ` (${profile.limits.maxWalkMeters} m)` : ''}</Badge>) : <span className="text-sm text-muted">None</span>}</div>
        </Card>
      </div>

      <Card title="Priority barriers" description="Select a barrier for the full explanation." actions={<ButtonLink to="/barriers" size="sm" iconRight={ArrowRight}>All barrier analysis</ButtonLink>}>
        <BarrierTable barriers={analysis.barriers} onOpen={setSelected} compact />
      </Card>
      <BarrierDrawer barrier={selected} onClose={() => setSelected(null)} onRequest={(b) => { setSelected(null); setRequest(b); }} />
      <RequestDialog open={Boolean(request)} onClose={() => setRequest(null)} barriers={request ? [request] : []} journey={journey} />
    </>
  );
}
