import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { runBenchmark } from '../engine/benchmark/runBenchmark';
import type { BenchmarkReport } from '../engine/benchmark/runBenchmark';
import { WEIGHTS } from '../engine/requirements';
import { STATUS_DESCRIPTIONS, STATUS_LABELS } from '../engine/explanationEngine';
import { Button } from '../components/ui/Button';
import { Card, Notice, PageHeader } from '../components/ui/Primitives';
import { TableWrap } from '../components/ui/Table';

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
          <p className="text-sm text-ink-2">Pasted instructions are analyzed locally with about 45 transparent pattern rules plus synonym extensions, negation before and after a phrase, and hedged-availability detection ("may be available" stays unknown). Each finding links to its source sentence and can be corrected. Anything not mentioned stays unknown and becomes a question for the provider. This is pattern matching, not artificial intelligence, and it will miss phrasings it has no rule for.</p>
        </Card>
        <Card title="Measured evaluation" className="lg:col-span-2" actions={<Button size="sm" variant="primary" icon={FlaskConical} onClick={() => setReport(runBenchmark({ randomScenarios: 150 }))}>Run evaluation in browser</Button>}>
          <Notice tone="info" className="mb-3">All benchmarks use synthetic, author-written cases. They check that the engine behaves as specified. They are <strong>not</strong> real-world validation and not a user study.</Notice>
          <TableWrap label="Benchmark results">
            <table className="ap-table">
              <thead><tr><th scope="col">Benchmark</th><th scope="col">What it measures</th><th scope="col" className="text-right">Result</th></tr></thead>
              <tbody>
                {[
                  ['Barrier classification', 'Correct status and barrier type for small hand-built journeys', report ? `${report.classification.passed}/${report.classification.total}` : '—'],
                  ['Critical failure detection', 'Essential blockers at or upstream of required stages are flagged', report ? `${report.criticalFailure.passed}/${report.criticalFailure.total}` : '—'],
                  ['Unknown handling', 'Unknown evidence never counts as satisfied', report ? `${report.unknownHandling.passed}/${report.unknownHandling.total}` : '—'],
                  ['Pathway optimizer', 'DP result equals brute force (demo + seeded random scenarios)', report ? `${report.optimizer.dpOptimal}/${report.optimizer.dpTotal} optimal` : '—'],
                  ['Minimum-set optimizer', 'Exhaustive search result equals brute force', report ? `${report.optimizer.minimumOptimal}/${report.optimizer.minimumTotal} optimal` : '—'],
                  ['Extraction: development set', `${report?.extraction.cases ?? 30} texts used to write the rules`, report ? `P ${pct(report.extraction.precision)} · R ${pct(report.extraction.recall)}` : '—'],
                  ['Extraction: original held-out set', 'v1 baseline P 90% · R 41% · F1 0.56. Used for v2 development afterwards, so no longer held out', report ? `v2: P ${pct(report.extractionHeldOut.precision)} · R ${pct(report.extractionHeldOut.recall)}` : '—'],
                  ['Extraction: independent set', '30 texts written before v2 rules (v1 on it: P 92% · R 69% · F1 0.79). Same author, not blind', report ? `v2: P ${pct(report.extractionIndependent.precision)} · R ${pct(report.extractionIndependent.recall)} · F1 ${report.extractionIndependent.f1.toFixed(2)}` : '—'],
                ].map(([a, b, c]) => <tr key={a}><th scope="row" className="!bg-transparent !font-medium !text-ink">{a}</th><td className="text-ink-2">{b}</td><td className="text-right tabular-nums whitespace-nowrap">{c}</td></tr>)}
              </tbody>
            </table>
          </TableWrap>
          <p className="mt-2 text-xs text-ink-2">{report ? `Ran in ${report.durationMs.toFixed(0)} ms in this browser.` : 'Press "Run evaluation in browser" to compute the results live.'} Last recorded repository run: 57 unit tests and 71 browser tests passed (see docs/TEST_REPORT.md). Perfect scores on author-written sets mostly show the rules cover the phrasings the author anticipated; real appointment letters will contain wording they miss.</p>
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
