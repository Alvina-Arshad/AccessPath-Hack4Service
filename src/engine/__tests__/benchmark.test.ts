import { writeFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runBenchmark } from '../benchmark/runBenchmark';

describe('benchmark dataset', () => {
  const report = runBenchmark({ randomScenarios: 150 });
  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/benchmark-results.json', JSON.stringify(report, null, 2));

  it('classifies every synthetic case as expected', () => {
    const failed = report.classification.cases.filter((c) => !c.passed);
    expect(failed, failed.map((f) => `${f.id}: ${f.detail}`).join('\n')).toHaveLength(0);
  });

  it('detects critical failure points and handles unknown information', () => {
    expect(report.criticalFailure.passed).toBe(report.criticalFailure.total);
    expect(report.unknownHandling.passed).toBe(report.unknownHandling.total);
  });

  it('both optimizers match brute-force optima', () => {
    expect(report.optimizer.failures).toEqual([]);
    expect(report.optimizer.dpOptimal).toBe(report.optimizer.dpTotal);
    expect(report.optimizer.minimumOptimal).toBe(report.optimizer.minimumTotal);
    expect(report.optimizer.neverUnavailable).toBe(true);
    expect(report.optimizer.dependenciesSatisfied).toBe(true);
    expect(report.optimizer.requirementsUnchanged).toBe(true);
  });

  it('reports text extraction precision and recall (development and held-out sets)', () => {
    // Measured, not asserted to a target: the held-out score is reported as-is.
    expect(report.extraction.cases).toBeGreaterThan(0);
    expect(report.extractionHeldOut.cases).toBeGreaterThan(0);
    expect(report.extractionIndependent.cases).toBe(30);
    expect(report.extractionHeldOut.precision).toBeGreaterThanOrEqual(0);
  });
});
