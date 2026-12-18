import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { runBenchmark } from '../engine/benchmark/runBenchmark';
import type { BenchmarkReport } from '../engine/benchmark/runBenchmark';
import { WEIGHTS } from '../engine/requirements';
import { STATUS_DESCRIPTIONS, STATUS_LABELS } from '../engine/explanationEngine';
import { Button } from '../components/ui/Button';
import { Card, Notice, PageHeader } from '../components/ui/Primitives';

const pct = (n: number) => `${(n * 100).toFixed(0)}%`;

export function Help() {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  return (
    <>
      <PageHeader title="Help & methodology" subtitle="How AccessPath reaches its results, what it cannot do, and how the interface supports accessibility." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="How scoring works">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
            <li>Each requirement you select is checked at every stage where it applies. Essential weight {WEIGHTS.essential}, preferred weight {WEIGHTS.preferred}.</li>
            <li><strong className="text-ink">Compatibility</strong> = satisfied known weight ÷ known weight × 100. Unknown evidence is excluded and reported separately.</li>
            <li><strong className="text-ink">Evidence coverage</strong> = known weight ÷ all applicable weight × 100.</li>
            <li>Any unmet essential requirement makes the journey <em>blocking</em>, whatever the score. An unknown essential requirement means <em>verification required</em>.</li>
            <li>A critical failure point is an essential blocker at a required stage, or upstream of one in the stage dependency graph.</li>
          </ul>
          <dl className="mt-3 space-y-1.5 text-sm">{(Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[]).map((k) => <div key={k}><dt className="inline font-medium text-ink">{STATUS_LABELS[k]}: </dt><dd className="inline text-ink-2">{STATUS_DESCRIPTIONS[k]}</dd></div>)}</dl>
        </Card>
        <Card title="Optimization">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
            <li><strong className="text-ink">Journey pathways:</strong> stages form a directed acyclic graph. Dynamic programming finds pathways ranked lexicographically by unresolved essential barriers, unverified essential requirements, unmet preferences, then added time.</li>
            <li><strong className="text-ink">Minimum accommodations:</strong> exhaustive search over dependency-closed accommodation sets (up to 16 candidates; greedy fallback above) with four strategies: fewest interventions, lowest modeled cost, least added time, maximum modeled inclusion.</li>
            <li>Unavailable accommodations are never chosen for individuals. Unknown ones appear only as conditional options. Your essential requirements are never removed.</li>
          </ul>
        </Card>
        <Card title="Text analysis">
          <p className="text-sm text-ink-2">Pasted instructions are analyzed locally with about 45 transparent pattern rules (with negation handling). Each finding links to its source sentence and can be corrected. Anything not mentioned stays unknown and becomes a question for the provider. This is pattern matching, not artificial intelligence, and it will miss phrasings it has no rule for.</p>
        </Card>
        <Card title="Measured evaluation" actions={<Button size="sm" icon={FlaskConical} onClick={() => setReport(runBenchmark({ randomScenarios: 150 }))}>Run evaluation</Button>}>
          {!report ? <p className="text-sm text-ink-2">Runs the synthetic benchmark in your browser: classification cases, critical-failure cases, unknown handling, extraction (development and held-out sets) and optimizer correctness against brute force.</p> : (
            <ul className="space-y-1 text-sm">
              <li>Barrier classification: {report.classification.passed}/{report.classification.total}</li>
              <li>Critical failure detection: {report.criticalFailure.passed}/{report.criticalFailure.total}</li>
              <li>Unknown handling: {report.unknownHandling.passed}/{report.unknownHandling.total}</li>
              <li>Extraction, development set ({report.extraction.cases} texts): precision {pct(report.extraction.precision)}, recall {pct(report.extraction.recall)}</li>
              <li>Extraction, held-out set ({report.extractionHeldOut.cases} texts, written after rules were frozen): precision {pct(report.extractionHeldOut.precision)}, recall {pct(report.extractionHeldOut.recall)}, F1 {report.extractionHeldOut.f1.toFixed(2)}</li>
              <li>Pathway optimizer optimal vs brute force: {report.optimizer.dpOptimal}/{report.optimizer.dpTotal}</li>
              <li>Minimum-set optimizer optimal vs brute force: {report.optimizer.minimumOptimal}/{report.optimizer.minimumTotal}</li>
              <li className="text-xs text-ink-2">Ran in {report.durationMs.toFixed(0)} ms. Synthetic data only; this is not a user study.</li>
            </ul>
          )}
        </Card>
        <Card title="Accessibility of this app">
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
            <li>Skip link, semantic landmarks, visible focus, full keyboard operation.</li>
            <li>Light, high-contrast and dark themes; text size up to 150%; reduced motion; increased line spacing; plain-language mode.</li>
            <li>Charts have equivalent data tables; statuses use text and icons, never colour alone.</li>
            <li>Native dialogs with focus trapping and focus return; live-region announcements.</li>
            <li>Designed following WCAG 2.2 AA practices. Automated checks are not a formal audit; no compliance is claimed.</li>
          </ul>
        </Card>
        <Card title="Limitations and privacy">
          <Notice tone="warn">Scores describe compatibility between the requirements you select and the information supplied — not your abilities, health or rights. The weights are a transparent heuristic, not a clinically, legally or empirically validated measure. All scenarios and institutions are fictional. AccessPath does not inspect real places or verify live information.</Notice>
          <p className="mt-3 text-sm text-ink-2">Data stays in this browser (localStorage) unless you export it. Nothing is sent anywhere. No account, no tracking.</p>
        </Card>
      </div>
    </>
  );
}
