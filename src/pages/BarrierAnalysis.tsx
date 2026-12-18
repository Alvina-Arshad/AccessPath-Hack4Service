import { useState } from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CATEGORY_LABELS, CATEGORY_ORDER, REQUIREMENT_MAP } from '../engine/requirements';
import { SEVERITY_LABELS } from '../engine/explanationEngine';
import type { Barrier } from '../engine/types';
import { useDerived } from '../state/AppContext';
import { Button, ButtonLink } from '../components/ui/Button';
import { Card, Kpi, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { BarrierDrawer, BarrierTable, RequestDialog } from '../components/Barriers';
import { CriticalBanner } from './Overview';
import { cx } from '../lib/cx';

function ChartWithTable({ title, data, color, summary }: { title: string; data: { name: string; value: number }[]; color: string; summary: string }) {
  return (
    <figure>
      <div aria-hidden="true" className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} accessibilityLayer={false}>
            <CartesianGrid horizontal={false} stroke="var(--ap-border)" />
            <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--ap-text-2)', fontSize: 12 }} />
            <YAxis type="category" dataKey="name" width={150} tick={{ fill: 'var(--ap-text-2)', fontSize: 12 }} />
            <Tooltip cursor={{ fill: 'var(--ap-surface-2)' }} contentStyle={{ background: 'var(--ap-surface)', border: '1px solid var(--ap-border)', fontSize: 12 }} />
            <Bar dataKey="value" name="Barriers" fill={color} radius={[0, 3, 3, 0]} barSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-1 text-xs text-ink-2">{summary}</figcaption>
      <details className="mt-2 text-sm">
        <summary className="text-xs font-medium text-brand">Show data table: {title}</summary>
        <table className="ap-table mt-2">
          <thead><tr><th scope="col">Group</th><th scope="col" className="text-right">Barriers</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.name}><td>{d.name}</td><td className="text-right">{d.value}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

export function BarrierAnalysis() {
  const { analysis, journey } = useDerived();
  const [selected, setSelected] = useState<Barrier | null>(null);
  const [request, setRequest] = useState<Barrier[] | null>(null);
  const c = analysis.counts;
  const cat = CATEGORY_ORDER.map((k) => ({ name: CATEGORY_LABELS[k], value: analysis.barriers.filter((b) => REQUIREMENT_MAP[b.requirementId].category === k).length })).filter((d) => d.value > 0);
  const sev = (['critical', 'high', 'medium', 'low'] as const).map((s) => ({ name: SEVERITY_LABELS[s], value: analysis.barriers.filter((b) => b.severity === s).length }));
  const critical = analysis.barriers.filter((b) => b.criticalFailurePoint);
  const top = (d: { name: string; value: number }[]) => [...d].sort((a, b) => b.value - a.value)[0];

  return (
    <>
      <PageHeader
        title="Barrier analysis"
        subtitle="Where the journey breaks down for your selected requirements, and why."
        actions={
          <>
            <Button icon={FileText} onClick={() => setRequest(analysis.barriers)} disabled={!analysis.barriers.length}>Generate accommodation request</Button>
            <ButtonLink to="/simulator" variant="primary" iconRight={ArrowRight}>Optimize accommodations</ButtonLink>
          </>
        }
      />
      <CriticalBanner />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Total barriers" value={c.total} />
        <Kpi label="Blocking barriers" value={c.blocking} tone={c.blocking ? 'crit' : 'ok'} />
        <Kpi label="Preference conflicts" value={c.preferenceConflicts} />
        <Kpi label="Unverified requirements" value={c.unknownRequirements} tone={c.unverifiedEssential ? 'warn' : 'neutral'} sub={`${c.unverifiedEssential} essential`} />
        <Kpi label="Resolvable barriers" value={c.resolvable} tone="ok" sub="Confirmed alternative exists" />
      </div>

      <Card title="Critical failure points" className="mb-4" description="Stages depend on each other: a blocker upstream makes every later stage unreachable.">
        <ol className="flex flex-wrap items-stretch gap-2" aria-label="Stage dependency chain">
          {analysis.stages.map((s, i) => (
            <li key={s.stageId} className="flex items-center gap-2">
              <div className={cx('w-[150px] rounded-md border px-2.5 py-2', s.status === 'blocking' ? 'border-crit/50 bg-crit-bg' : 'border-line', !s.reachable && 'ap-hatch')}>
                <div className="text-xs text-muted">Stage {i + 1}{s.required ? '' : ' · optional'}</div>
                <div className="line-clamp-2 text-sm font-medium text-ink">{s.stageName}</div>
                <div className="mt-1"><StatusBadge status={s.status} /></div>
                {!s.reachable && <div className="mt-1 text-xs font-medium text-crit">Unreachable — blocked upstream</div>}
              </div>
              {i < analysis.stages.length - 1 && <ArrowRight aria-hidden="true" className="size-4 text-muted" />}
            </li>
          ))}
        </ol>
        {critical.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm">
            {critical.map((b) => (
              <li key={b.id}>
                <button type="button" className="font-medium text-crit hover:underline" onClick={() => setSelected(b)}>{b.title}</button>
                <span className="text-ink-2"> at “{b.stageName}” — blocks {b.downstreamStageIds.length} later stage{b.downstreamStageIds.length === 1 ? '' : 's'}.</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ok">No critical failure points with the supplied information.</p>
        )}
      </Card>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Barriers by category">
          {cat.length ? <ChartWithTable title="category" data={cat} color="var(--ap-brand)" summary={`Most barriers are in ${top(cat).name} (${top(cat).value}).`} /> : <p className="text-sm text-ink-2">No barriers.</p>}
        </Card>
        <Card title="Barriers by severity">
          <ChartWithTable title="severity" data={sev} color="var(--ap-crit)" summary={sev.map((s) => `${s.name}: ${s.value}`).join(', ')} />
        </Card>
      </div>

      <Card title="All barriers" description={`${journey.title} · ${journey.isDemo ? 'fictional demonstration data' : 'user-supplied data'}`}>
        <BarrierTable barriers={analysis.barriers} onOpen={setSelected} />
      </Card>
      <BarrierDrawer barrier={selected} onClose={() => setSelected(null)} onRequest={(b) => { setSelected(null); setRequest([b]); }} />
      <RequestDialog open={Boolean(request)} onClose={() => setRequest(null)} barriers={request ?? []} journey={journey} />
    </>
  );
}
