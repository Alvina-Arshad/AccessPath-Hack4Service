# Test report (actual runs, 2026-12-18)
| Command | Result |
|---|---|
| `npx tsc -b` | pass, 0 errors |
| `npx eslint .` | 0 errors, 12 warnings (react-refresh only-export-components) |
| `npx vitest run` | 5 files, 53/53 tests passed |
| `npx vite build` | success |
| `npx playwright test` (Chrome, headless) | 43/43 passed |

## Playwright details
- 10 routes rendered at 1440×900 with no console errors and **0 axe violations** (wcag2a, 2aa, 21aa, 22aa tags).
- The intake → barriers flow passed.
- No horizontal overflow on 8 pages at 320, 390, 768 and 1440 px (32 checks). The earlier 320 px Overview overflow, caused by `sr-only` text escaping table scroll containers, is fixed.

## Benchmark
Results are in `benchmark-results.json`; see the README table.

## Not tested
- Manual screen-reader testing (VoiceOver/NVDA).
- Manual keyboard walkthrough of every control.
- Print output on paper.
- Tablet viewports.
- Screenshots at 1366×768.
