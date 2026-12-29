# Workspace navigation verification

All browser images use synthetic creators and disposable local MongoDB. The
navigation captures are actual Chromium screencast frames while a document
response is delayed for 1,200 ms; they are not mockups or DOM-only assertions.

- [Desktop navigation skeleton](loading-desktop.png): painted 22 ms after click
  in the final combined browser run.
- [Mobile dark navigation skeleton](loading-mobile-dark.png): painted 19 ms after
  click; the closed sidebar no longer overlaps the new loading view.
- [Pages & Files data loading](library-loading.png): loading state tied to the
  real library request; failure removes it and offers retry.
- [Timing comparison](comparison.json): three samples per route, one cold browser
  navigation plus two warm navigations; 1440 × 950 Chromium with a synthetic
  120 ms delay on find/aggregate operations only. Mongo connection is warm;
  countDocuments is not delayed. These are local medians, not production p95/p99.

The final combined browser batch passed 14 journeys across loading/navigation,
Content OS, CRM, shared profiles and AutoDM. The opt-in eight-route timing profile
also passed. Backend checks passed 79 tests across seven suites. Production build,
230 runtime syntax checks and route inventory passed. Independent source and
final visual review accepted. The cache-version handoff passed five checks
(four overlapping browser journeys plus the route profile); details are in the
[execution plan](../../execution-plans/active/workspace-navigation-performance.md).

Private responses remain fresh and `private, no-store`; no account/permission
cache was introduced. Content OS uses its safely escaped private response data
for initial render instead of fetching items/folders again. Normal refreshes
after edits, browser history and native unsaved-edit confirmation remain intact.

No production sign-in, deployment, infrastructure purchase or external send was
performed. Public hosted probes were read-only and cannot establish authenticated
production latency. Hosted cold starts, database region and the new static-output
CDN behavior still need verification after an authorized deployment.
