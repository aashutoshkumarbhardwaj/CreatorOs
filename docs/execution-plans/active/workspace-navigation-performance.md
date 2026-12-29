# Workspace navigation latency

> Loading scheduling superseded: the [page-specific loading correction](page-specific-loading.md)
> removes the double-frame/100 ms gate and leaves native navigation immediate.
> Historical measurements below describe the previous implementation.


User symptom: opening Titli, Pages & Files, Smart Bio, AutoDM, CRM and Content OS
takes roughly 6–7 seconds with no immediate loading feedback.

## Findings and plan

1. Measure before/after with disposable MongoDB and a controlled 120 ms delay on
   find/aggregate operations only (countDocuments is not delayed). Capture three
   cold/warm navigations for eight workspace pages. This is a critical-path
   model, not a production percentile or comprehensive database latency model.
2. Remove measured redundant/serial account and data reads in CRM, Content OS and
   Smart Bio. Preserve authorization freshness, complete data and all approvals.
3. Explicitly publish public assets as Vercel static build outputs. Current
   legacy `builds` emits only the Node function; public CSS responses include
   function CSP/nonces and `bom1::iad1` IDs. Public probes show ~306–345 ms cold
   asset TTFB versus ~99–182 ms cached. Do not claim this alone explains the
   authenticated 6–7 second report. No production sign-in or data mutation used.
4. Add immediate, accessible navigation progress/skeletons without replacing the
   native document lifecycle, caching authenticated HTML or bypassing unsaved
   edits. Add actual library loading skeletons and recovery behavior.
5. Verify source, controller/ownership tests, browser navigation/forms/history,
   mobile/dark/loading/error states, build and independent source/visual review.

Vercel documents that a legacy builds array includes only build outputs and
requires an explicit static allowlist:
[configuration reference](https://vercel.com/docs/project-configuration/vercel-json#builds).
No deployment or hosting-region change is authorized in this task. Hosted
authenticated timing, database region and cold-start traces remain unavailable.

## Evidence

Public read-only probes: `artifacts/harness/navigation-latency/production-public-before.json`.
Raw before/intermediate/final profiles are under `artifacts/harness/navigation-before`,
`navigation-reads-after`, `navigation-final` and `workspace-navigation-handoff`.
Final comparison and actual paint captures are saved in
[review evidence](../../review/workspace-navigation/README.md).

## Implemented slices and experiment ledger

| Change | Matched evidence | Decision |
| --- | --- | --- |
| Reuse the request's freshly verified account; overlap independent Smart Bio, CRM and Content OS reads; resolve CRM company names from loaded owner brands | Intermediate median TTFB at 120 ms find/aggregate RTT: Bio 625→381 ms, CRM 499→256 ms, Content OS 373→252 ms. Other page medians remain within noise and receive no claimed server speedup. | Keep: 32–49% on changed paths. No cross-request permission cache. |
| Hydrate Content OS from its escaped private response snapshot | Initial duplicate items/folders GETs: 2→0. Existing API refreshes remain after changes. Script-tag injection fixture stays plain text. | Keep: removes another authenticated fetch waterfall before the board appears. |
| Explicit Vercel static outputs and asset routes | Source routing checks resolve representative JS/CSS/branding/icons to emitted public files before the function; dynamic/authenticated paths still reach the function. Existing public cold probes were ~306–345 ms, cached probes ~99–182 ms. | Keep configuration fix; hosted post-deployment latency is unverified. |
| Immediate shared navigation skeleton and real library loading/retry | Finite delayed navigation captured in actual Chromium paint frames; Back and canceled beforeunload retain usable forms. Library errors remove skeleton and offer retry. | Historical UX approach, now superseded: native navigation must start without a painted-frame wait or timer fallback. |

Auth now reports an `auth` Server-Timing segment, optimized controllers report
`workspace_data`, and protected responses default to `private, no-store`.
Sensitive data is not CDN cached. Static assets stay public and cookie-free.

Earlier infinite intercepted-navigation tests could not reliably inspect the
outgoing document through normal frame locators or execution contexts. They
were replaced with finite response delays and CDP paint capture, rather than
weakening product behavior. Early frames also exposed a partially closing mobile
drawer; the navigation state now snaps an already-closed drawer offscreen.

## Final results and verification

Final cache-versioned handoff versus baseline, same three samples per route:

| Server median TTFB | Before | After | Change |
| --- | ---: | ---: | ---: |
| Smart Bio | 624.7 ms | 379.1 ms | −39.3% |
| Creator CRM | 498.9 ms | 257.2 ms | −48.4% |
| Content OS | 373.0 ms | 251.5 ms | −32.6% |

Titli, Pages & Files, AutoDM, Link Library and Dashboard changed by −2.6% to
+1.6%, treated as noise. They receive shared loading/asset configuration changes,
not an invented server-response improvement. The added navigation script costs
roughly 2.5 KB compressed in a cold local page profile; warm asset transfer was
zero. The CDN routing change requires hosted verification after deployment.

- **79 backend checks** passed across seven suites, covering auth freshness,
  owner-scoped joins, safe snapshots, routing, content and shared profile behavior.
- **14 combined Chromium journeys** passed across workspace loading, sidebar,
  Content OS, CRM, shared Smart Bio/Pages profiles and AutoDM. The eight-route
  timing profile passed its opt-in critical-path budgets. The final cache-version
  handoff batch passed five checks (four overlap with those journeys).
- Build and 230 runtime syntax checks, three changed browser-script syntax checks,
  321-route inventory and whitespace checks passed. Inventory change is the
  shared CSS version URL only. Independent source and final visual review by
  `navigation_performance_review` accepted with no remaining actionable findings.
- Returning browsers get versioned shared CSS/navigation, Content OS and library
  scripts together. Native history and unsaved-edit confirmation remain intact.
- No push, deployment, real provider send or production-data mutation performed.
  Live function traces are unavailable without a connected Vercel account.
  The reported hosted 6–7 second experience is not yet verified fixed in production.

Reproduce with local mongod/Chromium configured as in the repository browser guide:

```sh
TEST_DB_QUERY_DELAY_MS=120 npm run test:bio:e2e -- tests/e2e/workspace-latency.spec.js tests/e2e/workspace-loading.spec.js
npm run test:bio:e2e -- tests/e2e/workspace-loading.spec.js tests/e2e/navigation.spec.js tests/e2e/content-reference.spec.js tests/e2e/crm-reference.spec.js tests/e2e/profile-settings.spec.js tests/e2e/dm-automation.spec.js
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/performance/workspaceReads.test.js tests/performance/staticDeployment.test.js tests/middleware/auth.test.js tests/controllers/contentOsController.test.js tests/routes/sharedProfileSettings.test.js tests/routes/smartBio2.test.js tests/routes/crmContacts.test.js
npm run build
node scripts/harness/discover-routes.js --check
```
