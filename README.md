# AccessPath — Accessibility Journey Intelligence

*Different abilities. Equal opportunities.*

AccessPath checks whether someone can actually **complete** an experience, such as an exam, a job interview or a public appointment. A building that merely claims to be "accessible" is not enough. You select your accessibility preferences (no diagnosis needed), and AccessPath:

- finds barriers stage by stage;
- flags critical failure points that would block the whole activity;
- computes the smallest set of accommodations that resolves them;
- produces an Access Passport you control.

> All scenarios, institutions and synthetic profiles are **fictional demonstration data**. AccessPath does not inspect real places or verify live information.

![Overview](docs/screenshots/01-overview.png)

## Main features
- **Analyze Instructions:** paste or upload (TXT/PDF) an appointment letter. Local pattern rules extract stated conditions and link each one to its source sentence. They also flag missing information and generate questions for the provider. Missing information is never treated as accessible.
- **Accessibility Profile:** about 25 preferences, each marked essential, preferred or not required, plus wait and walk limits and presets.
- **Journey Planner:** a 4-step wizard. Add, remove and reorder stages; edit evidence and accommodation availability; import and export validated JSON.
- **Barrier Analysis:** KPIs, dependency chain, critical failure points, charts with data tables, filters, a detail drawer and an editable accommodation request (never sent automatically).
- **What-if Simulator:** toggle hypothetical accommodations for instant recalculation. Includes the minimum-accommodation optimizer (4 strategies) and DAG pathway alternatives.
- **Access Passport:** choose what to share, then copy, export JSON or print to PDF.
- **Organization simulation:** 7 synthetic profiles, an improvement ranking, toggles and CSV export.
- **Settings:** high-contrast and dark themes, text size up to 150%, reduced motion, line spacing and plain-language mode.

## Architecture
```mermaid
flowchart LR
  T[Pasted text / PDF] --> X[textIntelligence]
  X --> J[Journey DAG]
  P[Profile] --> E[accessibilityEngine]
  J --> E --> A[AnalysisResult]
  A --> O[journeyOptimizer DP]
  A --> M[minimumAccommodation]
  A --> R[explanationEngine]
  R --> UI[React pages]
  O --> UI
  M --> UI
```
The engine (`src/engine`) is plain TypeScript that does not depend on the UI. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Decision engine
- **Weights:** essential = 5, preferred = 2.
- **Compatibility** = satisfied known weight ÷ known weight × 100.
- **Evidence coverage** = known weight ÷ total weight × 100.
- Unknown evidence is excluded from compatibility and reported separately.
- An unmet essential requirement always marks the journey **Blocking**, whatever the score.
- An unknown essential requirement marks it **Verification required**.

This is a transparent heuristic. It is not machine learning, and it is not clinically or legally validated.

## Optimization
- **Pathways:** dynamic programming over the stage DAG, ranked lexicographically by (unresolved essential, unverified essential, unmet preferred, added minutes).
- **Minimum accommodation set:** exhaustive search over dependency-closed subsets (greedy fallback above 16 candidates). Strategies: fewest interventions, lowest modeled cost, least time, maximum inclusion.
- Unavailable accommodations are never chosen, and unknown ones are only ever conditional.

## Measured results (actual runs)
| Check | Result |
|---|---|
| Unit tests (`npx vitest run`) | 53 / 53 passed |
| Barrier classification benchmark | 20 / 20 |
| Critical failure detection | 8 / 8 |
| Unknown-information handling | 32 / 32 |
| Pathway optimizer vs brute force (32 demo + 150 random scenarios) | 182 / 182 optimal |
| Minimum-set optimizer vs brute force | 182 / 182 optimal |
| Text extraction, development set (30 texts) | P 1.00 / R 1.00 (rules were tuned on this set) |
| **Text extraction, held-out set (20 texts, written after rules were frozen)** | **P 0.90 / R 0.41 / F1 0.56** |
| Playwright + axe-core (WCAG 2.2 A/AA tags), 10 pages at 1440×900 | 0 violations, 0 console errors |
| Intake → barriers end-to-end flow | passed |
| 320 px mobile overflow check | **failing** (page is ~258 px too wide on Overview), see Limitations |

Held-out recall is low: the rules miss phrasings they were not written for. Re-run the benchmark in the app (Help → Run evaluation) or with `npx vitest run`.

## Run locally
```bash
npm install
npm run dev        # development server
npm run build      # production build to dist/
npx vitest run     # unit tests + benchmark
npx playwright test  # browser smoke + axe (uses installed Chrome)
```

## Deployment
GitHub Pages via `.github/workflows/deploy.yml`, which runs on push to `main`. The app uses hash routing and relative asset paths, so it works under any subpath and survives page refreshes. No API keys are needed.

## Accessibility & privacy
- Skip link, landmarks, visible focus and full keyboard operation.
- Native dialogs with focus trap and restore; aria-live announcements.
- Charts come with data tables, and status is never shown by colour alone.
- WCAG 2.2 AA practices were followed. This is **not** a formal audit, and no compliance is claimed.
- All data stays in localStorage. There is no tracking, account or server. Imported JSON is validated and never executed.

## Limitations
- The heuristic scores have not been validated with users.
- The text rules are English-only and have low held-out recall.
- Scanned PDFs are not supported.
- The mobile layout at 320 px still has a horizontal overflow on the Overview page.
- Costs and time estimates are modeled.

## Roadmap
- Co-design sessions with disabled people.
- Multilingual rules.
- Provider-verified data feeds.
- Shared passports with consent controls.

## AI-assisted development disclosure
This project was built with substantial help from Claude (an AI coding assistant), under the author's direction. The product itself uses no AI or external APIs.
