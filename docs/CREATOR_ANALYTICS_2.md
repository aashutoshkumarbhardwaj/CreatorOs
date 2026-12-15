# CreatorOS Analytics 2.0 implementation checklist

This document tracks the analytics modernization in small, verifiable slices.
It describes the current code, not planned provider capabilities as if they
already worked.

## Current architecture

```mermaid
flowchart LR
  Browser[Analytics EJS page] --> Page[Express /services/analytics-dashboard]
  Browser --> API[Authenticated /api/analytics]
  Page --> Helper[utils/analyticsHelper]
  API --> Controller[controller/analytics]
  Controller --> Helper
  Helper --> URL[URL visitHistory and lifetime counters]
  Helper --> Bio[Legacy BioProfile totals]
  Helper --> CRM[CRM deals and invoices]
  Helper --> Posts[Stored creator post metrics]
  Helper --> Snapshot[AnalyticsSnapshot]
  Worker[Redis/BullMQ refresh worker] --> Snapshot
  Worker --> Instagram[Instagram API adapter]
```

The dashboard uses Express 5, EJS and Mongoose. The authenticated summary page
and JSON endpoints share `buildUnifiedAnalyticsData`. Instagram snapshots are
stored separately from native CreatorOS event counts. The refresh worker is
disabled on Vercel; its six-hour schedule needs a persistent worker deployment.

## Audited findings

- Helmet's CSP permits nonce-bearing inline scripts, but the analytics page's
  inline script omitted its nonce. That blocked chart initialization, date
  filtering, polling and the page's other handlers in production browsers.
- The traffic graph treated each short-link redirect click as both a view and a
  click. It also plotted hard-coded zero series for downloads, revenue,
  engagement and followers.
- The module doughnut multiplied deal and post counts by arbitrary constants,
  creating a made-up distribution.
- The “audience activity” heatmap counted record creation timestamps from
  unrelated modules. It did not measure audience activity.
- CRM deal amounts and paid invoice amounts were summed as USD despite having
  no shared currency or reconciliation rule.
- The dashboard showed zero for download and DM execution metrics that are not
  tracked by these data sources, and zero growth where there was no comparison
  baseline.
- The unified summary accepted a `creatorId` and used `findById` without
  confirming that the creator belonged to the authenticated user.
- The URL shortener has real lifetime counters and per-visit timestamps. Its
  visit-history data is the most useful first time-series source already
  available without new provider credentials.
- Existing account snapshots cover a narrow provider model. The worker calls
  the current Instagram adapter; YouTube, Meta Ads and Google Analytics OAuth
  integrations are not established by this audit.

## Completed slice — truthful native link analytics

- Added the request CSP nonce to the analytics inline script.
- Kept the trend chart on recorded short-link redirects only. A click is no
  longer relabeled as a view.
- Changed the selected-period metric and growth comparison to use timestamped
  redirect visits; a missing prior-period baseline is represented as missing.
- Removed fabricated chart series and the weighted “module distribution”
  chart. Revenue and engagement trends now explain when their history is not
  available.
- Replaced the chart CDN with a native SVG trend renderer and an explicit
  empty state when the selected range contains no recorded clicks.
- Replaced the audience heatmap label with an accurate description of the
  workspace record timestamps it contains.
- Removed claims of measured revenue, download events and DM execution events
  where the current schemas do not provide sufficient evidence.
- Scoped requested creator snapshots to both creator ID and authenticated owner.
- Updated the CSV export to distinguish unavailable values from numeric zero.
- Made the refresh action perform a page reload rather than report a simulated
  refresh operation.
- Added an authenticated browser regression for CSP, date filtering, data
  shape, empty states and absence of a third-party chart request.

## Remaining implementation phases

- [ ] Audit and document data ownership, event coverage and failure handling for
  every CreatorOS module: Smart Bio, URL shortener, File Vault, CRM, DM
  Automation, Content OS, Digital Store, Finance and Campaign Manager.
- [ ] Add consistent metric provenance, definitions, time zones, currencies and
  missing-value semantics across APIs and views.
- [ ] Make native Smart Bio events and short-link events the first unified,
  dated, deduplicated analytics view.
- [ ] Add secure CSV/Excel/JSON imports with schema detection, validation and
  duplicate-import protection.
- [ ] Implement the public URL analyzer with strict SSRF and redirect checks.
- [ ] Add YouTube and Meta OAuth adapters after app credentials, scopes and
  platform review eligibility are confirmed.
- [ ] Encrypt provider credentials, support refresh/revocation, and add scoped
  synchronization jobs and audit logs.
- [ ] Build creative analysis, recommendations and the AI copilot on verified
  records with evidence references and deterministic calculations.
- [ ] Add persistent scheduling, run state, cancellation, cost limits and
  observability for long-running workflows.
- [ ] Add agency workspaces, experiments, forecasts and report generation only
  after data coverage and isolation contracts are in place.
- [ ] Browser-verify CSP behavior, date filtering, chart rendering and mobile
  layout against an isolated test account and database.
- [ ] Verify production build and deployed behavior; local checks do not prove
  production provider credentials or Vercel worker availability.

## Provider capability status

| Provider/source | Current evidence in repository | Live integration status |
| --- | --- | --- |
| CreatorOS short links | Lifetime click counter and visit timestamps | Available; first slice uses recorded visits |
| CreatorOS Smart Bio | Lifetime profile totals; separate BioAnalyticsEvent service | Partial; not yet unified in this dashboard |
| Instagram | Creator record, token field, snapshot model, API adapter and worker | Partial; permissions and production account behavior need verification |
| YouTube | Creator schema can name the platform | No verified OAuth/Analytics API integration |
| Meta/Facebook/Ads | No verified adapter or authorized campaign data model found in this slice | Not connected |
| Google Analytics/Ads | No verified adapter found in this slice | Not connected |
| CSV imports | No verified analytics import workflow found in this slice | Not implemented |
| Video/creative analysis | Existing general AI infrastructure exists, but no verified analytics pipeline found | Not implemented |

## Verification record

Results are recorded below as work proceeds. Mock-mode tests validate local
aggregation behavior only; they do not establish live database, OAuth, provider
or production behavior.

- `USE_MOCK_DB=true npm test -- --runInBand --runTestsByPath
  test/analyticsHelper.test.js --silent`: passed, 3 tests.
- Playwright authenticated dashboard flow with an isolated MongoDB 8.2.0 and
  local Chromium: passed, 1 test. Verified CSP, empty-state rendering, 7-day API
  response and no Chart.js CDN request. Screenshot:
  `test-results/analytics-dashboard-analyt-882d5-ed-click-history-as-a-trend/analytics-overview.png`.
- `npm run build`: passed; Tailwind build and runtime syntax validation (161
  files).
- EJS compilation and extracted inline analytics JavaScript parsing: passed.
- `git diff --check`: passed.
- The broader `analyticsUnifiedDashboard.test.js` Jest run did not finish in
  this environment, including its focused CSV test attempt. Treat controller
  CSV regression coverage as unverified; it was not reported as passing.
- No production deployment, OAuth provider, Vercel worker, live database or
  external platform integration was tested.
