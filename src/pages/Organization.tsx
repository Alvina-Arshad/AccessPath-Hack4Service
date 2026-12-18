import { useMemo, useState } from 'react';
import { Download, RotateCcw, Wand2 } from 'lucide-react';
import { SYNTHETIC_PROFILES } from '../engine/requirements';
import { analyzeOrganization } from '../engine/organization';
import { minimumAccommodations } from '../engine/minimumAccommodation';
import { STATUS_LABELS, STRATEGY_LABELS, formatPercent } from '../engine/explanationEngine';
import type { OptimizationStrategy } from '../engine/types';
import { useAppState, useDerived, useDispatch } from '../state/AppContext';
import { Button } from '../components/ui/Button';
import { Badge, Card, Kpi, Notice, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { SelectField, Switch } from '../components/ui/Forms';
import { TableWrap } from '../components/ui/Table';
import { useToast } from '../components/ui/Toast';
import { downloadBlob, toCsv } from '../lib/download';

export function Organization() {
  const { orgEnabled } = useAppState();
  const { journey } = useDerived();
  const dispatch = useDispatch();
  const { notify } = useToast();
  const [strategy, setStrategy] = useState<OptimizationStrategy>('min_cost');
  const org = useMemo(() => analyzeOrganization(journey, SYNTHETIC_PROFILES, orgEnabled), [journey, orgEnabled]);
  const minimum = useMemo(() => minimumAccommodations(journey, SYNTHETIC_PROFILES, { strategy, mode: 'simulation', allowUnavailable: true }), [journey, strategy]);
  const ranked = [...org.impacts].sort((a, b) => b.score - a.score);
  const label = (id: string) => journey.accommodations.find((a) => a.id === id)?.label ?? id;
  const toggle = (id: string, on: boolean) => dispatch({ type: 'SET_ORG', enabled: on ? [...orgEnabled, id] : orgEnabled.filter((x) => x !== id) });

  const exportCsv = () => {
    const rows = ranked.map((i) => [i.accommodation.label, i.profilesAffected, i.essentialResolved, i.preferredResolved, i.effort, i.costUnits, i.score.toFixed(2), i.priority, i.enabled ? 'yes' : 'no']);
    downloadBlob('improvement-plan.csv', toCsv([['Improvement', 'Synthetic profiles affected', 'Essential conflicts resolved', 'Preferred resolved', 'Effort (modeled)', 'Cost units (modeled)', 'Score', 'Priority', 'Simulated on'], ...rows]), 'text/csv');
    notify('Improvement plan exported as CSV.');
  };

  return (
    <>
      <PageHeader
        title="Organization simulation"
        subtitle={`How ${journey.organization} could improve "${journey.title}" for ${SYNTHETIC_PROFILES.length} synthetic requirement profiles.`}
        actions={<>
          <Button icon={RotateCcw} onClick={() => dispatch({ type: 'SET_ORG', enabled: [] })}>Reset toggles</Button>
          <Button icon={Wand2} onClick={() => { dispatch({ type: 'SET_ORG', enabled: minimum.recommended.accommodationIds }); notify('Applied the optimized improvement set (simulated).'); }}>Apply optimized set</Button>
          <Button variant="primary" icon={Download} onClick={exportCsv}>Export CSV</Button>
        </>}
      />
      <Notice tone="warn" className="mb-4" title="Synthetic data only">These are {SYNTHETIC_PROFILES.length} modeled requirement profiles, not real people. No user analytics or personal data are collected. Costs and efforts are modeled estimates. Toggling an improvement is a simulation — it does not mean the service offers it.</Notice>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Profiles with barriers" value={`${org.profilesAffectedBefore} / ${SYNTHETIC_PROFILES.length}`} info="Synthetic profiles with at least one barrier in the current journey." />
        <Kpi label="Blocked profiles" value={`${org.profilesBlockedBefore} → ${org.profilesBlockedAfter}`} info="Profiles with an activity-blocking barrier, before and after the simulated improvements." />
        <Kpi label="Blocking barriers" value={`${org.blockingBefore} → ${org.blockingAfter}`} info="Total activity-blocking barriers across all synthetic profiles." />
        <Kpi label="Potential improvements" value={String(org.potentialImprovements)} info="Improvements with modeled positive impact on at least one profile." />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Improvement priority" description="Ranked by (5 × essential + 2 × preferred conflicts resolved) per modeled cost unit." bodyClassName="p-0">
          <TableWrap label="Improvement priority">
            <table className="ap-table">
              <thead><tr><th scope="col">Simulate</th><th scope="col">Proposed improvement</th><th scope="col" className="text-right">Profiles</th><th scope="col" className="text-right">Essential resolved</th><th scope="col">Effort</th><th scope="col">Priority</th></tr></thead>
              <tbody>
                {ranked.map((i) => (
                  <tr key={i.accommodation.id}>
                    <td><Switch label={<span className="sr-only">Simulate {i.accommodation.label}</span>} checked={i.enabled} onChange={(v) => toggle(i.accommodation.id, v)} /></td>
                    <td><span className="font-medium text-ink">{i.accommodation.label}</span>{i.accommodation.availability === 'unavailable' && <Badge className="ml-1.5" tone="warn">not offered today</Badge>}</td>
                    <td className="text-right tabular-nums">{i.profilesAffected}</td>
                    <td className="text-right tabular-nums">{i.essentialResolved}</td>
                    <td className="capitalize">{i.effort} · {i.costUnits}u</td>
                    <td><Badge tone={i.priority === 'High' ? 'crit' : i.priority === 'Medium' ? 'warn' : 'neutral'}>{i.priority}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
        <div className="space-y-4">
          <Card title="Minimum improvement set" description="Constrained optimizer across all synthetic profiles.">
            <SelectField label="Strategy" size="sm" value={strategy} onChange={(e) => setStrategy(e.target.value as OptimizationStrategy)} options={(Object.keys(STRATEGY_LABELS) as OptimizationStrategy[]).map((s) => ({ value: s, label: STRATEGY_LABELS[s] }))} />
            <ol className="mt-3 list-decimal space-y-0.5 pl-5 text-sm">{minimum.recommended.accommodationIds.map((id) => <li key={id}>{label(id)}</li>)}</ol>
            <p className="mt-2 text-xs text-ink-2">{minimum.recommended.interventions} interventions · {minimum.recommended.costUnits} cost units (modeled) · essential conflicts {minimum.essentialConflictsBefore} → {minimum.recommended.unmetEssential} · {minimum.recommended.profilesFullyIncluded}/{minimum.recommended.profilesCount} profiles without essential conflicts · {minimum.method}, {minimum.combinationsEvaluated} combinations evaluated.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-2">{minimum.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
          </Card>
          <Card title="Synthetic profile outcomes" bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {org.outcomes.map((o) => (
                <li key={o.profile.id} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                  <span className="min-w-0 truncate" title={o.profile.name}>{o.profile.name}</span>
                  <span className="flex items-center gap-1.5 text-xs"><span className="tabular-nums text-ink-2">{formatPercent(o.before.compatibility)} → {formatPercent(o.after.compatibility)}</span><StatusBadge status={o.after.status} /></span>
                </li>
              ))}
            </ul>
            <p className="sr-only">Statuses: {Object.values(STATUS_LABELS).join(', ')}</p>
          </Card>
        </div>
      </div>
    </>
  );
}
