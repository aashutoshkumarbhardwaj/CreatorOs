# Analytics usability and bounded reads

## Problem and reproduction

On isolated MongoDB/Chromium, the analytics overview contains six lifetime/period
cards, seven module cards, four-series chart, rankings, audience boxes, Bio form,
workspace heatmap, global vitals and analyzer on one page. Switching Links &
Traffic leaves most of this repeated content; views lack distinct jobs. Date
refresh updates a subset of widgets and drops link/account filters. Existing
browser assertions refer to an older heading and do not cover these tabs.

Source investigation also found full retained URL histories and all module
records read into Node, unsolicited15-second polling, global process telemetry
exposed as creator-specific, invalid page ranking routes and mixed UTC/rolling
periods. Native redirects record source, not the promised geography/device data.

## Delivery slices

1. Capture baseline and meaningful failures, query bytes/counts and timing with
   isolated fixtures. Keep existing routes, user data, publish approvals and Bio.
2. Introduce focused Overview, Links, Smart Bio, Pages & Files, Link Analyzer and
   Page Speed views. Separate semantic panels, keyboard navigation and native
   GET fallback. Remember URL/filter state; reveal only relevant metrics/table.
3. Use indexed owner matches, grouped aggregates and limited tables instead of
   full histories. Align UTC periods, previous comparison and retention gaps.
   Keep period events distinct from lifetime counters. Failure is unavailable,
   not a successful zero. Reject foreign account/link filters.
4. Remove automatic polling. Coalesce same-owner/filter requests, bound cache
   size/TTL and aggregate execution; authentication stays fresh and private HTML
   stays no-store. Refresh, export and browser filters agree. Tenantless telemetry
   is operator-only; creator speed view explains unavailable owner data.
5. Verify populated/empty/loading/error/retry, rapid filter races, all tabs,
   URLs/history/no-JS, export, exact destinations, multi-owner isolation, mobile,
   dark/reduced-motion and keyboard. Test bounded work/cache bursts and record
   local p50/p95/p99, never claim localhost establishes10,000-user capacity.
6. Independent source/paired visual review, build and durable evidence. Document
   staging arrival-rate/think-time/user/cardinality assumptions, cross-instance
   cache/DB/Redis/worker needs and a gated10,000-visitor ramp before rollout.

## Design direction

Apply Design Anti-Slop Mode B: fix missing functional states and metric meaning
before surface decoration. Paper/ink/teal existing CreatorOS identity, compact
underlined navigation, one main chart and a useful ranked table per view, quieter
lifetime context, small corner radii, no rainbow badges/live dots or generic
module-card wall. Preserve real metric provenance and useful next actions.
No new UI framework/chart dependency or imported skill runtime files.

## Sources

WAI [tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) informs keyboard,
selection and panel semantics. MongoDB [aggregation optimization](https://www.mongodb.com/docs/manual/core/aggregation-pipeline-optimization/)
informs owner-first matching, grouped results and explain verification.

## Evidence and limits

Implementation and local verification complete on `codex/analytics-usability`.
See [operations](../../ANALYTICS_WORKSPACE.md) and
[paired review evidence](../../review/analytics-usability/README.md).

- Six separate SSR reports, enhanced local tabs with native fallback, preserved
  link/account/period filters, history, refresh and CSV. Bio Details uses the exact
  selected profile and published page actions use their mounted resource route.
- Owner-first aggregates, bounded tables/source concurrency, query timeouts,
  15-second owner/filter cache, same-key coalescing and eight-active-build
  admission limit replace full-history payloads and automatic polling. Existing
  Redis sharing is optional; partial failures are not cached. Added the minimal
  Post Creator-owner index. Global telemetry now requires administrator access.
- Fixed UTC/retention semantics and Post ownership, preserved legacy Bio totals,
  and made unsupported v2 lifetime counters unavailable. No provider, geography,
  device or field-speed metrics are fabricated. Lead reads remain explicit and
  paginated; source failures stay distinct from zero activity.
- Ten Jest suites /60 checks passed; twelve final functional Chromium journeys
  (analytics6/dashboard2/Bio-profile4), plus one temporary paired-capture check,
  passed together. All reports cover seven widths, no-JS, keyboard/history,
  pending/error/retry, no duplicate requests and dark/reduced-motion states.
- Build and syntax256, route inventory355 passed. Independent analytics source
  corrections were accepted; independent final source/paired visual review by
  `seo_review` accepted the v2 fix and all final layouts with no open findings.
- Disposable helper workload database replies114,273,055→110,000 bytes per25
  builds; baseline p95 600.88 ms versus final repeats78.08/67.49 ms. Post probe
  owner query examined10,000→100 documents. These are local diagnostics, not
  production latency or capacity certification.

Backend command:

```sh
MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand --runTestsByPath \
  test/analyticsHelper.test.js tests/utils/analyticsAndNavigationUx.test.js \
  tests/services/analyticsCache.test.js tests/services/analyticsWorkspace.test.js \
  tests/services/unifiedAnalyticsBioEvents.test.js tests/controllers/analyticsUnifiedDashboard.test.js \
  tests/controllers/analytics.test.js tests/controllers/analyticsDashboard.test.js \
  tests/routes/sponsorshipSeoTelemetry.test.js test/contentUrlAnalyzer.test.js
```

Browser reproduction is in the review report. Raw final evidence is under
`artifacts/harness/analytics-ux/browser-final/`; local run logs are
`/private/tmp/creatoros-analytics-{jest-complete,browser-final,build-final}.log`.
The temporary matched-layout baseline capture is saved durably and its test
removed. The unrelated legacy Smart Bio drag test also fails on unchanged
`ae38a37`; it is not claimed passed or modified. Current profile regressions pass.

Next action: publish the user-requested PR, then seek separately authorized staging rollout
and execute the documented 10,000-distinct-user load protocol. Script parsing
is verified, not k6 runtime behavior, live Redis, hosted capacity or physical
devices. No customer data, external sending, production load or deployment.
