# Architecture
- **`src/engine`:** pure TypeScript with no React.
  - `types.ts`: data model.
  - `requirements.ts`: catalog, presets, synthetic profiles.
  - `scenarios.ts`: four fictional journeys.
  - `accessibilityEngine.ts`: per-stage checks, statuses, barriers, critical failure points.
  - `journeyOptimizer.ts`: DAG dynamic programming.
  - `minimumAccommodation.ts`: constrained subset search.
  - `organization.ts`: multi-profile impact.
  - `explanationEngine.ts`: human-readable text.
  - `textIntelligence.ts`: text extraction.
  - `validation.ts`: import validation.
  - `benchmark/`: cases and runner.
- **`src/state`:** React Context and a reducer. A versioned localStorage key (`accesspath:v1`) holds sanitized data and survives corrupted values. All metrics are derived with `useMemo` and never stored.
- **`src/components`:** a shared UI kit (buttons, badges, cards, native dialogs, tabs, toasts, tables) and the app shell.
- **`src/pages`:** one file per route.

## Scoring
- Weights: essential 5, preferred 2.
- Compatibility = satisfied known weight ÷ known weight. Coverage = known weight ÷ total weight. Both are null when the divisor is 0.
- Status precedence: blocking > verification > accommodation > compatible.

## Optimization
- **DP:** layered over stages. The state is the set of chosen multi-stage accommodations. Cost is the lexicographic tuple [unmetEssential, unknownEssential, unmetPreferred, minutes, count], and the top 6 paths are kept.
- **Minimum set:** exhaustive over dependency-closed subsets when there are 16 or fewer candidates, otherwise greedy.

## Privacy
- Everything runs in the browser.
- Nothing is sent over the network.
- Exports happen only when the user acts.
