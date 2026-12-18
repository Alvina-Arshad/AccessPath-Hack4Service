import { useMemo, useState } from 'react';
import { Eye, RotateCcw, Save, Sparkles, Wand2 } from 'lucide-react';
import { analyzeJourney, withDependencies, withoutDependents } from '../engine/accessibilityEngine';
import { minimumAccommodations } from '../engine/minimumAccommodation';
import { STRATEGY_DESCRIPTIONS, STRATEGY_LABELS, formatMinutes, formatPercent, impactNarrative, plural, providerQuestions } from '../engine/explanationEngine';
import { REQUIREMENT_MAP } from '../engine/requirements';
import type { OptimizationStrategy } from '../engine/types';
import { relevantAccommodations } from '../engine/accessibilityEngine';
import { useAppState, useDerived, useDispatch } from '../state/AppContext';
import { Button } from '../components/ui/Button';
import { AvailabilityBadge, Badge, Card, Notice, PageHeader, ScoreBar, StatusBadge } from '../components/ui/Primitives';
import { Segmented, Switch } from '../components/ui/Forms';
import { Tabs } from '../components/ui/Tabs';
import { useToast } from '../components/ui/Toast';
import { uid } from '../lib/cx';

export function Simulator() {
  const { journey, analysis, simulated, simulationIds, optimization } = useDerived();
  const { profile } = useAppState();
  const dispatch = useDispatch();
  const { notify } = useToast();
  const [compare, setCompare] = useState(true);
  const [tab, setTab] = useState<'pathways' | 'minimum'>('minimum');
  const [strategy, setStrategy] = useState<OptimizationStrategy>('min_interventions');
  const relevant = useMemo(() => relevantAccommodations(journey, profile), [journey, profile]);
  const minimum = useMemo(() => minimumAccommodations(journey, [profile], { strategy }), [journey, profile, strategy]);
  const minAnalysis = useMemo(() => analyzeJourney(journey, profile, { apply: minimum.recommended.accommodationIds }), [journey, profile, minimum]);
  const narrative = impactNarrative(journey, analysis, simulated);
  const label = (id: string) => journey.accommodations.find((a) => a.id === id)?.label ?? id;

  const setEnabled = (ids: string[], msg?: string) => {
    dispatch({ type: 'SET_SIMULATION', enabled: ids });
    if (msg) notify(msg, 'info');
  };
  const toggle = (id: string, on: boolean) => {
    if (on) {
      const next = withDependencies(journey, [...simulationIds, id]);
      const added = next.filter((x) => x !== id && !simulationIds.includes(x));
      setEnabled(next, added.length ? `Also enabled the prerequisite: ${added.map(label).join(', ')}.` : undefined);
    } else {
      const next = withoutDependents(journey, simulationIds, [id]);
      const removed = simulationIds.filter((x) => x !== id && !next.includes(x));
      setEnabled(next, removed.length ? `Also disabled dependent accommodations: ${removed.map(label).join(', ')}.` : undefined);
    }
  };
  const s = simulated;

  return (
    <>
      <PageHeader
        title="What-if simulator"
        subtitle="Toggle hypothetical accommodations and see the whole journey recalculate instantly."
        actions={
          <>
            <Button icon={RotateCcw} onClick={() => setEnabled([], 'Simulation reset.')}>Reset Simulation</Button>
            <Button icon={Eye} aria-pressed={compare} onClick={() => setCompare((c) => !c)}>{compare ? 'Hide original journey' : 'Compare Original Journey'}</Button>
            <Button icon={Save} onClick={() => { dispatch({ type: 'SAVE_PLAN', plan: { id: uid('plan'), journeyId: journey.id, journeyTitle: journey.title, name: `${journey.title} — ${simulationIds.length} accommodations`, accommodationIds: simulationIds, createdAt: new Date().toISOString(), compatibility: s.compatibility, blocking: s.counts.blocking } }); notify('Simulated plan saved on this device.'); }} disabled={!simulationIds.length}>Save Simulated Plan</Button>
            <Button variant="primary" icon={Sparkles} onClick={() => setEnabled(optimization.recommended.accommodationIds, 'Recommended alternatives applied.')}>Apply Recommended Alternatives</Button>
          </>
        }
      />
      <Notice tone="warn" className="mb-4" title="Hypothetical simulation">
        Switching an accommodation on does not mean the provider offers it. Unconfirmed accommodations are <strong>assumed for simulation only</strong> and labeled as such.
      </Notice>

      <div className="mb-4 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_280px]">
        <Card title="Accommodations" description={`${relevant.length} relevant to this journey`} bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {relevant.map((a) => (
              <li key={a.id} className="px-4 py-2.5">
                <Switch label={a.label} checked={simulationIds.includes(a.id)} onChange={(v) => toggle(a.id, v)} description={<span>{formatMinutes(a.timeCostMinutes)}{a.dependsOn.length > 0 && ` · requires ${a.dependsOn.map(label).join(', ')}`}</span>} />
                <div className="mt-1 pl-[46px]"><AvailabilityBadge availability={a.availability} /></div>
              </li>
            ))}
            {relevant.length === 0 && <li className="px-4 py-3 text-sm text-ink-2">No accommodations in this journey address your requirements.</li>}
          </ul>
        </Card>

        <Card title="Journey comparison" description={compare ? 'Original (left) vs. simulated (right), stage by stage.' : 'Simulated journey.'}>
          <ul className="space-y-2.5">
            {s.stages.map((st, i) => {
              const o = analysis.stages[i];
              return (
                <li key={st.stageId} className="rounded-md border border-line px-3 py-2">
                  <div className="mb-1.5 text-sm font-medium text-ink">{i + 1}. {st.stageName}</div>
                  <div className={compare ? 'grid gap-3 sm:grid-cols-2' : ''}>
                    {compare && (
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted"><span>Original</span><span className="tabular-nums">{formatPercent(o.compatibility)}</span></div>
                        <ScoreBar value={o.compatibility} />
                        <div className="mt-1"><StatusBadge status={o.status} /></div>
                      </div>
                    )}
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted"><span>Simulated</span><span className="font-semibold text-ink tabular-nums">{formatPercent(st.compatibility)}</span></div>
                      <ScoreBar value={st.compatibility} />
                      <div className="mt-1 flex flex-wrap gap-1"><StatusBadge status={st.status} />{st.checks.some((c) => c.simulated) && <Badge tone="info">Includes assumptions</Badge>}</div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <h3 className="mt-4 mb-1 text-sm font-semibold text-ink">Impact explanation</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2" aria-live="polite">
            {narrative.length ? narrative.map((n) => <li key={n}>{n}</li>) : <li>Turn on an accommodation to see its effect.</li>}
          </ul>
        </Card>

        <Card title="Impact summary" as="aside">
          <dl className="space-y-3 text-sm">
            {[
              ['Compatibility', `${formatPercent(analysis.compatibility)} → ${formatPercent(s.compatibility)}`],
              ['Blocking barriers', `${analysis.counts.blocking} → ${s.counts.blocking}`],
              ['Unverified essential', `${analysis.counts.unverifiedEssential} → ${s.counts.unverifiedEssential}`],
              ['Preference conflicts', `${analysis.counts.preferenceConflicts} → ${s.counts.preferenceConflicts}`],
              ['Evidence coverage', `${formatPercent(analysis.evidenceCoverage)} → ${formatPercent(s.evidenceCoverage)}`],
              ['Modeled added time', formatMinutes(s.addedMinutes)],
              ['Simulation assumptions', String(s.counts.simulatedAssumptions)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-ink-2">{k}</dt><dd className="font-semibold tabular-nums text-ink">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-3"><StatusBadge status={s.status} long /></div>
          {s.counts.simulatedAssumptions > 0 && <p className="mt-2 text-xs text-ink-2">{plural(s.counts.simulatedAssumptions, 'result')} rely on accommodations assumed for simulation only.</p>}
        </Card>
      </div>

      <Card title="Optimizers">
        <Tabs
          label="Optimizer type"
          value={tab}
          onChange={setTab}
          tabs={[
            {
              value: 'minimum',
              label: 'Minimum accommodations',
              panel: (
                <div>
                  <Segmented legend="Optimization strategy" value={strategy} onChange={setStrategy} options={(Object.keys(STRATEGY_LABELS) as OptimizationStrategy[]).map((k) => ({ value: k, label: STRATEGY_LABELS[k], description: STRATEGY_DESCRIPTIONS[k] }))} />
                  <p className="mt-2 text-sm text-ink-2">{STRATEGY_DESCRIPTIONS[strategy]}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="min-summary">
                    {[
                      ['Essential conflicts', `${minimum.essentialConflictsBefore} → ${minimum.recommended.unmetEssential + minimum.recommended.unknownEssential}`],
                      ['Journey status', <span key="s" className="flex flex-wrap items-center gap-1"><StatusBadge status={analysis.status} /> → <StatusBadge status={minAnalysis.status} /></span>],
                      ['Evidence coverage', `${formatPercent(analysis.evidenceCoverage)} → ${formatPercent(minAnalysis.evidenceCoverage)}`],
                      ['Modeled cost / time', `${minimum.recommended.costUnits} units · ${formatMinutes(minimum.recommended.addedMinutes)}`],
                    ].map(([k, v]) => <div key={String(k)} className="rounded-md border border-line px-3 py-2"><p className="text-xs text-ink-2">{k}</p><div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{v}</div></div>)}
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Selected interventions ({minimum.recommended.interventions} of {relevant.length} relevant)</h3>
                      <ul className="mt-1 space-y-1.5 text-sm">{minimum.recommended.accommodationIds.map((id) => {
                        const acc = journey.accommodations.find((a) => a.id === id)!;
                        const why = minimum.necessity.find((n) => n.accommodationId === id)?.reason;
                        return (
                          <li key={id} className="rounded-md border border-line px-2.5 py-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-ink">{acc.label}</span><AvailabilityBadge availability={acc.availability} /></div>
                            {why && <p className="mt-0.5 text-xs text-ink-2">{why}</p>}
                            <p className="mt-0.5 text-xs text-muted">{acc.costUnits} cost units (modeled) · {acc.timeCostMinutes >= 0 ? '+' : ''}{acc.timeCostMinutes} min{acc.dependsOn.length > 0 && ` · requires ${acc.dependsOn.map(label).join(', ')}`}</p>
                          </li>
                        );
                      })}</ul>
                      <Button className="mt-2" size="sm" variant="primary" icon={Wand2} onClick={() => setEnabled(minimum.recommended.accommodationIds, 'Minimum combination applied to the simulation.')}>Apply this combination</Button>
                      {(() => {
                        const notNeeded = relevant.filter((a) => !minimum.recommended.accommodationIds.includes(a.id) && !minimum.excluded.some((e) => e.accommodationId === a.id));
                        return notNeeded.length > 0 && (<><h3 className="mt-4 text-sm font-semibold text-ink">Not required by this strategy</h3><p className="mt-1 text-xs text-ink-2">{notNeeded.map((a) => a.label).join(' · ')}</p></>);
                      })()}
                      {minimum.excluded.length > 0 && (<><h3 className="mt-4 text-sm font-semibold text-ink">Excluded</h3><ul className="mt-1 space-y-0.5 text-xs text-ink-2">{minimum.excluded.map((e) => <li key={e.accommodationId}><span className="font-medium text-ink">{label(e.accommodationId)}</span>: {e.reason}</li>)}</ul></>)}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Why this result</h3>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-2">{minimum.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
                      {minimum.recommended.remaining.length > 0 ? (
                        <Notice tone="crit" className="mt-3" title={`${plural(minimum.recommended.remaining.length, 'essential conflict')} cannot be resolved with the accommodations offered`}>
                          <ul className="list-disc pl-4">{[...new Set(minimum.recommended.remaining.map((r) => REQUIREMENT_MAP[r.requirementId].label))].map((l) => <li key={l}>{l}</li>)}</ul>
                          <p className="mt-1 font-medium text-ink">Ask the provider:</p>
                          <ul className="list-disc pl-4">{providerQuestions(journey, minAnalysis, 3).map((q) => <li key={q}>{q}</li>)}</ul>
                        </Notice>
                      ) : (
                        <Notice tone={minimum.recommended.conditional ? 'warn' : 'ok'} className="mt-3">{minimum.recommended.conditional ? 'This combination includes accommodations whose availability is unknown. Treat it as conditional and confirm each one with the provider.' : 'This combination resolves every essential conflict on paper. Confirm each accommodation with the provider before you attend.'}</Notice>
                      )}
                      {minimum.alternatives.length > 0 && (
                        <>
                          <h3 className="mt-4 text-sm font-semibold text-ink">Alternative feasible combinations</h3>
                          <ul className="mt-1 space-y-1 text-xs text-ink-2">{minimum.alternatives.map((a, i) => <li key={i}><button type="button" className="text-left hover:text-brand hover:underline" onClick={() => setEnabled(a.accommodationIds, 'Alternative applied.')}>{a.interventions} items, {a.costUnits} units, {formatMinutes(a.addedMinutes)}, {a.unmetEssential + a.unknownEssential} essential left: {a.accommodationIds.map(label).join(', ')}</button></li>)}</ul>
                        </>
                      )}
                    </div>
                  </div>
                  <details className="mt-4 rounded-md border border-line px-3 py-2 text-sm">
                    <summary className="cursor-pointer font-medium text-brand">Optimization details</summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-2">
                      <li>Method: {minimum.method === 'exhaustive' ? `exhaustive search over dependency-closed subsets of ${minimum.candidatesConsidered} candidates. ${minimum.combinationsEvaluated} combinations evaluated, so the result is optimal for the chosen strategy and model.` : `greedy fallback (${minimum.candidatesConsidered} candidates is above the exact-search limit). ${minimum.combinationsEvaluated} combinations evaluated. The result is not guaranteed optimal.`}</li>
                      <li>Constraints: your essential requirements are never removed; unavailable accommodations are excluded; prerequisites are added automatically; unknown availability makes a result conditional.</li>
                      <li>Ranking ({STRATEGY_LABELS[strategy]}): first fewest unresolved essential conflicts, then the strategy objective, then tie-breakers.</li>
                    </ul>
                    <div className="mt-2 overflow-x-auto">
                      <table className="ap-table">
                        <caption className="sr-only">Results for each optimization strategy</caption>
                        <thead><tr><th scope="col">Strategy</th><th scope="col" className="text-right">Items</th><th scope="col" className="text-right">Cost units</th><th scope="col" className="text-right">Time</th><th scope="col" className="text-right">Essential left</th></tr></thead>
                        <tbody>{(Object.keys(minimum.strategyComparison) as OptimizationStrategy[]).map((k) => { const c = minimum.strategyComparison[k]; return <tr key={k}><th scope="row" className="!bg-transparent !font-normal !text-ink">{STRATEGY_LABELS[k]}{k === strategy && ' (selected)'}</th><td className="text-right tabular-nums">{c.interventions}</td><td className="text-right tabular-nums">{c.costUnits}</td><td className="text-right tabular-nums">{formatMinutes(c.addedMinutes)}</td><td className="text-right tabular-nums">{c.unmetEssential + c.unknownEssential}</td></tr>; })}</tbody>
                      </table>
                    </div>
                  </details>
                </div>
              ),
            },
            {
              value: 'pathways',
              label: 'Optimized pathways (graph)',
              panel: (
                <div className="grid gap-4 lg:grid-cols-2">
                  <ol className="space-y-2">
                    {[optimization.recommended, ...optimization.alternatives].map((p) => (
                      <li key={p.rank} className="rounded-md border border-line px-3 py-2 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-ink">{p.rank === 1 ? 'Recommended pathway' : `Alternative ${p.rank}`}</span><StatusBadge status={p.analysis.status} /></div>
                        <p className="text-xs text-ink-2">{p.cost[0]} blocking · {p.cost[1]} unverified · {p.cost[2]} unmet preferences · {formatMinutes(p.cost[3])} · {p.cost[4]} accommodations{p.conditional && ' · conditional'}</p>
                        <Button className="mt-1.5" size="sm" onClick={() => setEnabled(p.accommodationIds, `Pathway ${p.rank} applied.`)}>Apply</Button>
                      </li>
                    ))}
                  </ol>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">{optimization.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
                </div>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
