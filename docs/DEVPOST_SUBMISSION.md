# AccessPath — Accessibility Journey Intelligence
**Tagline:** Different abilities. Equal opportunities.

## Inspiration
A single unresolved barrier, such as stairs at the exam hall, audio-only announcements or a 45-minute standing queue, can stop someone from completing an activity that is labeled "accessible". We wanted to measure whether a whole journey can be completed, not whether a building ticks a box.

## What it does
1. **Paste real instructions** (or upload TXT/PDF). AccessPath extracts stated accessibility conditions, shows the source sentence for each, flags what is missing and writes the questions to ask.
2. **Personal requirements:** essential and preferred preferences. No diagnosis is needed.
3. **Critical barrier detection:** stage-by-stage analysis on a dependency graph. An essential blocker is never hidden by a high average score.
4. **Optimized accommodations:** a constrained optimizer finds the smallest feasible set of accommodations, with 4 strategies. A What-if Simulator recalculates instantly.
5. **Access Passport:** a shareable summary and an editable request letter. The user chooses what to share.
6. **Organization simulation:** ranks service improvements across 7 synthetic profiles.

## How we built it
- React 19, TypeScript, Vite, Tailwind 4, Recharts, React Router (hash routing) and pdf.js (lazy-loaded).
- A UI-independent TypeScript engine: rule-based analysis, a DAG dynamic-programming optimizer, an exhaustive minimum-set search and a text-rule extractor.
- Tested with Vitest, Playwright and axe-core.

## Challenges
- Keeping unknown information honest.
- Making sure the optimizer never drops essential requirements.
- Respecting accommodation dependencies.
- Building a benchmark with a held-out set that shows real weaknesses.

## Accomplishments
- Both optimizers matched brute force on all 182 scenarios.
- Every page had zero automated axe violations.
- The whole flow runs offline in the browser.

## What we learned
- Evidence coverage matters as much as the score.
- Pattern rules are precise (0.90 precision on held-out text) but brittle (0.41 recall).

## What's next
- Co-design with disabled users.
- Multilingual extraction.
- Provider-verified data.

## Built with
react, typescript, vite, tailwindcss, recharts, pdfjs, vitest, playwright, axe-core

## Accessibility & privacy
- Keyboard-first design; high-contrast and dark themes; text up to 150%; reduced motion; plain-language mode.
- Data stays on the device, with no tracking.
- No formal WCAG compliance is claimed.

## Honest limitations
- All data is fictional or synthetic.
- The heuristic is not clinically or legally validated, and no user study has been done.
- Extraction recall is low on unseen text.
- There is a mobile 320 px overflow on Overview.

## AI disclosure
The code and docs were written with an AI coding assistant (Claude) under the author's direction. The app contains no AI.
