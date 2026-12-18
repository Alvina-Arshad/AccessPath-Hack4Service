# AccessPath — Accessibility Journey Intelligence

*Different abilities. Equal opportunities.*

**▶ Live demo: https://alvina-arshad.github.io/AccessPath-Hack4Service/** (open it and press *Try Interactive Demo*)

AccessPath checks whether someone can actually **complete** an experience, such as an exam, a job interview or a public appointment. A building that merely claims to be "accessible" is not enough. You select your accessibility preferences (no diagnosis needed), and AccessPath:

- finds barriers stage by stage;
- flags critical failure points that would block the whole activity;
- computes the smallest set of accommodations that resolves them;
- produces an Access Passport you control.

> All scenarios, institutions and synthetic profiles are **fictional demonstration data**. AccessPath does not inspect real places or verify live information.

![Overview](docs/screenshots/01-overview.png)

| Minimum accommodation optimizer | Evidence extraction |
|---|---|
| ![](docs/screenshots/12-minimum-accommodation-result.png) | ![](docs/screenshots/11-document-extraction-evidence.png) |

More screenshots: [docs/SHOWCASE.md](docs/SHOWCASE.md).

## Signature feature: the minimum accommodation optimizer
AccessPath asks *what is the smallest set of changes that lets this person complete the activity?* It searches every dependency-closed combination of the accommodations on offer (exhaustively up to 16 candidates). It never drops an essential requirement and never picks an unavailable option. Unknown availability makes a result conditional, not confirmed. The Simulator shows several things side by side:
- essential conflicts before and after, and journey status before and after;
- why each selected accommodation is needed, which ones are not required, and which are excluded and why;
- alternative combinations;
- a strategy comparison (fewest interventions, lowest modeled cost, least time, maximum inclusion);
- search statistics.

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

## Measured results (actual runs, 2026-12-18)
| Check | Result |
|---|---|
| Unit tests (`npx vitest run`) | 57 / 57 passed |
| Browser tests (`npx playwright test`, Chrome) | 71 / 71 passed. Includes the full workflow, guided demo, keyboard, dependencies, impossible cases, imports, persistence, axe-core on 10 pages, overflow on 10 pages × 4 widths, stage-row overlap at 5 widths, tooltip position, sidebar branding |
| Barrier classification benchmark | 20 / 20 |
| Critical failure detection | 8 / 8 |
| Unknown-information handling | 32 / 32 |
| Pathway optimizer vs brute force (32 demo + 150 random scenarios) | 182 / 182 optimal |
| Minimum-set optimizer vs brute force | 182 / 182 optimal |

**Text extraction** (precision / recall / F1):

| Dataset | v1 rules (baseline) | v2 rules (current) |
|---|---|---|
| Development set, 30 texts (rules written on it) | 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 |
| Original held-out set, 20 texts | **0.90 / 0.41 / 0.56** | 1.00 / 1.00 / 1.00 (*used for v2 development, so no longer held out*) |
| Independent set, 30 texts, written before v2 | 0.92 / 0.69 / 0.79 | 1.00 / 1.00 / 1.00 |

The independent set was written by me, the same developer, in the same session and before the v2 rules. It is not blind, so the perfect v2 score mostly shows that the rules cover the phrasings I anticipated. **There has been no evaluation on real, unseen appointment letters.** Expect real recall to be lower. All benchmarks use synthetic data and are not real-world validation.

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
- All processing happens locally in the browser and data stays in localStorage. There is no tracking, account or server. Imported JSON is validated and never executed.
- There is no service worker, so the app needs a connection to load. It is not an offline app.
- Manual screen-reader testing (VoiceOver/NVDA) has not been done.

## Limitations
- The heuristic scores have not been validated with users.
- The text rules are English-only pattern rules and have not been tested on real letters.
- Scanned PDFs are not supported.
- Costs and time estimates are modeled.

## Roadmap
- Co-design sessions with disabled people.
- Multilingual rules.
- Provider-verified data feeds.
- Shared passports with consent controls.

## AI-assisted development disclosure
This project was built with substantial help from Claude (an AI coding assistant), under the author's direction. The product itself uses no AI or external APIs.
