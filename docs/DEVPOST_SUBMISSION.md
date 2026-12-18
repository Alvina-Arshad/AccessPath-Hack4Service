# AccessPath — Accessibility Journey Intelligence
**Tagline:** Different abilities. Equal opportunities.

## Inspiration
A single unresolved barrier, such as stairs at the exam hall, audio-only announcements or a 45-minute standing queue, can stop someone from completing an activity that is labeled "accessible". I wanted to measure whether a whole journey can be completed, not whether a building ticks a box.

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
- Both optimizers matched brute force on all 182 synthetic scenarios.
- 57 unit tests and 71 browser tests pass, including axe-core checks with zero violations on all 10 pages.
- A guided demo runs the real engine end to end: instructions, evidence, blockers, minimum accommodations, comparison and passport.
- All processing is browser-local, with no server or tracking.

## What I learned
- Evidence coverage matters as much as the score.
- Pattern rules are precise but brittle. The first rule set had 0.41 recall on held-out text. I extended it with synonyms, negation after a phrase and hedged availability ("may be available" stays unknown). That scored 1.00 on an independent set I wrote myself before the change. The set is not blind, so I don't treat that as proof that the rules generalize.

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
- Extraction has not been evaluated on real, unseen letters. Expect lower recall than the benchmark shows.
- Not an offline app (no service worker). Processing is browser-local.
- No manual screen-reader testing yet.

## AI disclosure
The code and docs were written with an AI coding assistant (Claude) under the author's direction. The app contains no AI.
