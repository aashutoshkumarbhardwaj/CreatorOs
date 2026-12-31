# CreatorOS Analytics 2.0 implementation checklist

This document tracks the analytics modernization in small, verifiable slices.
It describes the current code, not planned provider capabilities as if they
already worked.

## Current architecture

The current report workspace and verification contract are described in
[Analytics workspace](ANALYTICS_WORKSPACE.md) and its
[usability plan](execution-plans/active/analytics-usability.md). The original
provider modernization checklist below remains the longer-term plan; unavailable
adapters are not presented as completed integrations.

```mermaid
flowchart LR
  Browser[Analytics EJS page] --> Page[Express /services/analytics-dashboard]
  Browser --> API[Authenticated /api/analytics]
  Page --> Helper[utils/analyticsHelper]
  API --> Controller[controller/analytics]
  Controller --> Helper
  Helper --> Cache[Bounded owner and filter summary cache]
  Cache --> Aggregate[Owner-scoped Mongo aggregates]
  Aggregate --> URL[Retained URL events and lifetime counters]
  Aggregate --> Bio[Bio events and separate legacy totals]
  Aggregate --> CRM[CRM state without mixed-currency revenue]
  Aggregate --> Posts[Posts through owned Creator IDs]
  Helper --> Snapshot[AnalyticsSnapshot]
  Worker[Redis/BullMQ refresh worker] --> Snapshot
  Worker --> Instagram[Instagram API adapter]
```

The dashboard uses Express 5, EJS and Mongoose. The authenticated summary page
and JSON endpoints share `services/analyticsCache.summary`; the compatibility
`buildUnifiedAnalyticsData` export runs the uncached aggregate builder.
Rankings are limited and full retained histories are not returned to Node.
There is no dashboard polling or initial duplicate summary request. Global
telemetry is administrator-only; creator field-speed data remains unavailable.
Instagram snapshots are
stored separately from native CreatorOS event counts. The refresh worker is
disabled on Vercel; its six-hour schedule needs a persistent worker deployment.

## Link analyzer vertical slice

The dashboard now has an authenticated `POST /api/analytics/analyze-url`
workflow. It classifies supported YouTube, Instagram, Facebook, X, TikTok,
Google Ads, Bio link and general website URLs. It does not fetch submitted
websites. When `YOUTUBE_API_KEY` is configured, video links use the fixed
YouTube Data API v3 `videos.list` endpoint for public snippet, duration and
public counters. Returned metrics are tagged `publicly_observed` with source
and collection time. An absent metric remains absent; it is not converted to
zero.

YouTube channel analytics (such as watch time or retention) require creator
OAuth; public video URLs do not reveal those private analytics. Instagram,
Meta, TikTok and X are currently classified with explicit authorization/live
adapter limits and return no invented counters. Creative analysis still needs
an authorized upload or transcript. The endpoint is session-authenticated,
CSRF-protected by the application middleware, input-limited and rate-limited.
It rejects unsafe protocols and local/private IP URLs and only contacts the
fixed Google API host for the YouTube public data path.

Environment setup for live public YouTube metadata:

- `YOUTUBE_API_KEY`: key for a Google Cloud project with YouTube Data API v3
  enabled. Restrict the key to this API and the production server where Google
  supports that restriction. No key is required to classify links, and no
  metrics are shown if the key is absent.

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
- [x] Make native Smart Bio events and short-link events the first unified,
  dated dashboard view. The existing API aggregates profile-owned v2 Bio events
  into separate daily view and link-click series alongside short-link visits.
  It reports the first observed Bio event and its 180-day retention; time before
  that baseline and unavailable sources are `null`, not zero. The streams stay
  distinct and are not deduplicated across services.
- [ ] Add secure CSV/Excel/JSON imports with schema detection, validation and
  duplicate-import protection.
- [x] Implement the first public URL analyzer slice: platform detection,
  explicit source capabilities and YouTube public counters when configured.
- [ ] Add reviewed provider adapters for other platforms, public metadata and
  analytics imports; maintain platform permission and data-provenance rules.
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
| CreatorOS Smart Bio | Profile-owned v2 BioAnalyticsEvent views/clicks, dated in the existing summary API; 180-day TTL | Available for v2 profile events; history before first retained event and non-v2 profiles are unavailable; legacy lifetime totals remain separate |
| Instagram | Creator record, token field, snapshot model, API adapter and worker | Partial; permissions and production account behavior need verification |
| YouTube | Creator schema can name the platform | Public video Data API lookup is available when `YOUTUBE_API_KEY` is configured; no verified YouTube Analytics OAuth integration |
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
  response, no Chart.js CDN request, and the Instagram reel analyzer response
  with authorization limits and no fabricated counters. Screenshot:

### Smart Bio event coverage and responsive dashboard — 2026-12-16

- Extended the existing summary API and SVG chart with distinct daily URL click,
  Smart Bio view and Smart Bio link-click series. Uses the existing v2 Bio event
  collection and owner/profile lookup; no duplicate event store or model was
  introduced. API provenance reports observed, no observed events,
  not-configured or unavailable states. The retained-history boundary is shown;
  days before it remain unknown (`null`), while days after the baseline with no
  events are actual zeros. Bio view/click events are not social impressions.
- Mongo-backed tests persisted Bio events and verified counts, baseline gaps,
  and post-baseline zero days. Mock tests cover observed and no-event states.
- Browser review found and fixed mobile page overflow from fixed analytics grid
  tracks, the heatmap's minimum width, and a header action that overrode the
  shared mobile rule. The heatmap remains internally scrollable and keyboard
  accessible. The empty chart now gives an actionable setup prompt without
  reserving a large blank panel.
- Verification: focused Jest (2 suites / 6 tests), analytics Playwright
  (1 test), production build and `git diff --check` passed. Desktop/mobile and
  analyzer screenshots are under
  `test-results/analytics-dashboard-analyt-9c907-d-link-and-Smart-Bio-events/`.
- Limits: no live OAuth providers, imports, video pipeline or YouTube API key
  were available. Browser analytics ran against an isolated test account; its
  no-event state is not evidence about production traffic. Resource/download
  and DM event coverage remains open.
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
- `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand
  --runTestsByPath test/contentUrlAnalyzer.test.js --silent`: passed, 10 tests.
- `npm run build`: passed; Tailwind build and runtime syntax validation (162
  files).
- The local `.env` file is absent, so live YouTube API data was not verified.
  Unit tests verify the fixed API host and public metric mapping with a mocked
  provider response; they do not prove Google credentials or quota are ready.
