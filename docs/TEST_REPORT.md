# Test report (actual runs, 2026-12-18)
| Command | Result |
|---|---|
| `npx tsc -b` | pass, 0 errors |
| `npx eslint .` | 0 errors, 13 warnings (react-refresh only-export-components, one exhaustive-deps) |
| `npx vitest run` | 5 files, 57/57 tests passed |
| `npm run build` | success |
| `npx playwright test` (Chrome, headless) | 72/72 passed |

## Browser test coverage (`e2e/`)
- **smoke.spec.ts:**
  - 10 pages at 1440×900, with no console errors and 0 axe-core violations (wcag2a/2aa/21aa/22aa).
  - No horizontal overflow on 10 pages × 320/390/768/1440 px.
  - Intake flow.
- **workflow.spec.ts:**
  - Full workflow: intake → evidence review (rejecting a finding) → profile → barriers → minimum optimizer → simulation → passport, including clipboard copy and JSON export.
  - Custom scenario creation.
  - Unavailable accommodation excluded, and dependency auto-enabled.
  - Unknown essential evidence leads to "Verification required".
  - An impossible optimization leads to unresolved conflicts plus provider questions.
  - An invalid import shows an alert.
  - Organization simulation and CSV export.
  - Persistence of settings across reload; reset demonstration.
  - The guided demo through all 7 steps, with data restored on exit.
  - Keyboard: the skip link moves focus to main, and switches work with Space.
- **visual.spec.ts:**
  - Stage label, bar, percentage and status never overlap and labels are not truncated, using long stage names at 1440, 1366, 1280, 768 and 390 px.
  - Sidebar branding stays inside the sidebar, expanded and collapsed.
  - Info tooltips sit below their trigger, stay inside the viewport at 1440 and 390 px, close on pointer leave and on Escape, and open on focus.
  - No floating chart tooltip.
  - High contrast + 150% text + reduced motion with no overflow.
- **showcase.spec.ts:** captures screenshots 11–16.
- **final-screens.spec.ts:** captures the final Devpost screenshots (1440 × 960).
- **final-screens.spec.ts:** captures the final Devpost screenshots (1440 × 960).

## Bugs found and fixed in this round
- **Skip link:** `href="#main"` was interpreted by the hash router as a route, so it opened "Page not found". It now moves focus to main.
- **Stage bars:** percentages overlapped the bars, and long names were truncated. Rebuilt as a 4-column grid that stacks on small screens.
- **Chart tooltip:** the Recharts hover tooltip could render at the chart origin ("Panel interview" over the logo). Replaced with always-visible value labels; data tables remain.
- **Sidebar subtitle:** overflowed the sidebar. It now wraps onto two lines at 11px.
- **KPI labels:** were truncated on mobile. They now wrap.
- **Toast close button:** now has an accessible name. It stays out of the tab order because the visual toast stack is `aria-hidden`; messages are announced through live regions and dismiss themselves.
- **Info tooltip:** could leave the viewport near screen edges. It is now clamped.

## Not tested
- Manual screen-reader testing (VoiceOver/NVDA/JAWS).
- Browsers other than Chrome.
- Real 150% browser zoom (only the in-app 150% text setting was tested).
- Printing on paper.
- Offline use: there is no service worker, so the app is not offline-capable.
- Extraction on real, unseen appointment letters.
