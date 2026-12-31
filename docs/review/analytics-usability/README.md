# Analytics usability verification

Change on `codex/analytics-usability`, based on the tree in `ae38a37` (merged as
`6831c65`). Local verification used no deployment, customer data, production
traffic or live provider call.

## Observed problem and change

The original tabs shared most large sections, so switching appeared to do little.
Period refresh updated only part of the interface and lost account/link scope.
The full-history reads, automatic polling, invalid page destinations and
tenantless telemetry also undermined speed and trust. The tab's whitespace
regular expression was valid; an early suspicion about it was withdrawn.

The replacement gives each report a separate job: Overview, Links & traffic,
Smart Bio, Pages & files, Link analyzer and Page speed. It uses a compact heading,
underlined navigation, four meaningful period metrics, one selectable chart and
bounded rankings. Business lifetime context is collapsed. Native GET filters,
URL/history/keyboard state, exports and exact destinations agree. Unknown,
zero, incomplete history and provider/source failures remain distinct.

## Paired visual evidence

| Width | Original layout | Final layout |
| --- | --- | --- |
| 1440 px | [Before](before-1440.png) | [After](after-1440.png) |
| 390 px | [Before](before-390.png) | [After](after-390.png) |

The paired baseline renders the original `ae38a37` EJS and CSS at matched
widths with the current isolated fixture/summary for **layout comparison only**.
Its legacy template turns unavailable new values into zeros; those displayed
baseline numbers are not evidence about old metric correctness or performance.
Original pre-change runtime captures remain under
`artifacts/harness/analytics-ux/before/`. The final captures use the real mounted
handler, with no response replacement. The shared shell is outside this redesign.

Additional final views: [traffic](traffic.png), [Bio](bio.png),
[pages/files](pages.png), [mobile dark](dark-390.png),
[analyzer pending](analyzer-pending.png), [empty without JS](empty-no-js.png).
All identities, links and leads are synthetic. Tables and tabs scroll inside
their own regions on narrow screens; the page itself does not overflow.

## Verification results

- **60 Jest checks in ten suites passed**, using real disposable MongoDB where
  storage behavior matters. Coverage includes ownership, UTC boundaries,
  event retention/unknown history, v2 Bio lifetime nulls, actual Post ownership,
  bounded tables, partial failure, CSV formula protection, telemetry permission,
  TTL/refresh/cache cardinality/admission recovery and same-key coalescing.
- **Twelve final functional Chromium journeys passed together**: six analytics,
  two dashboard and four existing Bio profile-consistency regressions. A
  thirteenth temporary capture check produced the paired baseline and was then
  removed. Seven analytics widths span 320–1920 px; all six reports, keyboard,
  history, no-JS, dark/reduced motion, contrast, real destinations, paginated
  submissions, safe text, pending/error/retry and no unsolicited polling are covered.
- The broader legacy Smart Bio publishing test remains blocked by drag reorder.
  After updating its publish-confirmation fixture, the same drag assertion fails
  at line 95 on an untouched `ae38a37` app copy too. It is not counted as passed
  and no Bio runtime or unrelated legacy test was changed for this analytics work.
- Build and runtime syntax checks, route inventory and documentation/whitespace
  checks are recorded in the plan. Physical screen readers, devices, production
  Redis sharing, real providers and hosted latency were not verified.

Reproduce functional browser checks with the checkout's installed Chromium:

```sh
TEST_CREATOROS_ANALYTICS=1 npx playwright test \
  tests/e2e/analytics-dashboard.spec.js \
  tests/e2e/dashboard-truth.spec.js \
  tests/e2e/bio-profile-consistency.spec.js \
  --trace=off --output=artifacts/harness/analytics-ux/browser-final
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if required by the local harness. The
opt-in fixture creates isolated fictional users; it never reads a deployed DB.
Backend suites and raw run logs are listed in the active plan.

## Performance evidence and scope

The disposable workload uses 200 links ×250 retained visits, 25 uncached helper
builds, concurrency five, Node 25 and system MongoDB 8.2, without Redis.

| Run | p50 ms | p95 ms | p99 ms | DB commands | DB reply bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original helper | 472.75 | 600.88 | 605.88 | 275 | 114,273,055 |
| Initial aggregates | 51.91 | 165.85 | 166.88 | 225 | 110,000 |
| Final repeat 1 | 52.38 | 78.08 | 79.19 | 225 | 110,000 |
| Final repeat 2 | 51.88 | 67.49 | 73.19 | 225 | 110,000 |

Reply volume drops by about 99.9%. Timing varies with warmup and local CPU; the
small sample is diagnostic, not a hosted percentile/SLO. The independent Post
probe shows owner matching examining 100 rather than 10,000 documents after
the minimal owner index. Raw JSON is under `artifacts/harness/analytics-ux/`.
Both probe scripts always use a disposable database.

The 10,000 same-key promise test verifies coalescing only. It does **not** prove
10,000 distinct users can be served. The guarded k6 staging workload was parsed,
not run. See the [operations guide](../../ANALYTICS_WORKSPACE.md) for its load
shape, datasets, thresholds, monitoring, stop conditions and approval boundary.

## Review status

The independent analytics reviewer accepted the earlier source corrections and
visual direction. Its final follow-up was interrupted by a usage limit, so the
independent SEO reviewer completed the remaining scoped review: v2 lifetime-null
propagation through summaries/EJS/CSV, legacy/event distinctions, paired desktop
and mobile captures, dark mode and all distinct reports. It accepted the final
change with no actionable findings. Its capacity qualification is retained:
the 10,000-user staging workload was not executed.
