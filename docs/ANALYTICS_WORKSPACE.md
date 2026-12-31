# Analytics workspace

The authenticated `/services/analytics-dashboard` is a report workspace, not a
provider connection or a claim that every possible metric is available. Its
native GET form keeps period, selected link and connected account in the URL.
The same filters reach the summary API, Refresh and CSV export. Enhanced tabs
switch locally; without JavaScript their links request the corresponding report.

| Report | Creator question | Available evidence and next action |
| --- | --- | --- |
| Overview | What received attention during this period? | One selectable daily chart, recorded activity and six leading links; lifetime business context is collapsed. |
| Links & traffic | Which destination and sharing method worked? | Twelve ranked short links, period/lifetime clicks and recorded direct/QR/unknown sources. Open the saved destination or clear the selected-link filter. |
| Smart Bio | Which Bio converted visits into clicks? | Recorded period views/clicks/CTR and per-profile Details. Consented form submissions load only on request, in cursor pages of 50. |
| Pages & files | Which resource was used? | Published page views and exact `/resources/:slug` destinations; file downloads are explicitly lifetime counts. Draft pages stay out of the public ranking. |
| Link analyzer | What can we learn from a public content URL? | Existing authenticated classification and the configured fixed-host YouTube adapter; pending, failure and retry are visible. Unsupported provider metrics remain unavailable. |
| Page speed | Do we have this creator's field-performance evidence? | Explicit unavailable state until owner-tagged field telemetry exists. Global operator telemetry must not appear as a creator's speed score. |

## Metric meaning and privacy

- Windows use UTC calendar days, including today, with 7, 30, 90 or 365 days.
  Legacy `all` is bounded to 365 days. Previous-period growth is omitted when
  the comparison has no baseline or the retained visit history is incomplete.
- URL `visitHistory` supplies timestamps and `direct`, `qr` or `unknown` source.
  It does not establish countries, devices or browser demographics. Lifetime
  URL counters may exceed the retained event history; incomplete period totals
  are labeled as recorded lower bounds.
- Page daily history is retained for 60 days and Bio events for 180 days.
  Tracking start and missing history are gaps, not fabricated zero observations.
  Legacy Bio stored totals are lifetime only. Version 2 public requests write
  events without maintaining those legacy counters, so their lifetime views,
  clicks and outbound-link totals remain unavailable. Mixed combined lifetime
  totals also remain unavailable rather than silently dropping these profiles.
- Download counters have no corresponding daily series and remain lifetime.
  Followers use an actual stored snapshot; absence is not a zero. CRM/content/DM
  status counts are workspace context, not traffic attribution or invented revenue.
- Native models are scoped to the authenticated User. Social Post ownership is
  resolved through that user's Creator records, since `Post.creatorId` references
  Creator rather than User. Foreign link/account filters are rejected.
- Each failed source produces an explicit issue and unavailable metrics. It
  cannot become a successful empty result. Global `/api/telemetry/summary` is
  restricted to administrators; creator HTML and JSON remain private/no-store.
  Exported cells are quoted and protected against spreadsheet formula injection.

## Query and cache bounds

`services/analyticsWorkspace.js` performs owner-first aggregate reads, grouping
inside MongoDB instead of transferring every retained history to Node. Source
fanout is four, each aggregate has a 2,500 ms execution limit, rankings stop at
12, and the Bio profile scan has a 100-profile guard. It does not query once per
ranking row. The Post owner lookup uses `{ creatorId: 1 }`.

`services/analyticsCache.js` caches derived summaries for 15 seconds by owner,
period, selected link and connected account. Same-key in-flight reads coalesce.
Each process admits at most eight distinct active summary builds and retains
at most 128 entries of at most 128 KiB each. Overload returns retryable 503 with
`Retry-After: 2`; there is no unbounded application wait queue. Failed, partial
or oversized summaries are not cached. Refresh bypasses cached reads while
still sharing a build already in progress. Existing optional Redis JSON caching
shares successful summaries across instances; authentication is never cached.

There is no automatic polling, duplicate initial summary request, chart SDK or
fixed minimum skeleton time. The initial chart and tables are server-rendered.
Only explicit submissions/analyzer interactions add their corresponding request.
The analytics document opts out of the shell's partial HTML navigation so a
fresh document always receives its own data, styles and handlers. Enhanced tab
history is handled before the shared shell's popstate listener.

The limits bound application work and memory; they do not turn high-cardinality
Mongo scans into constant-time database work. Redis is optional, there is no
distributed single-flight lock, and independent cold users can still saturate
the database. Do not describe these controls as verified 10,000-user capacity.

## Local evidence

Use the isolated commands and limitations in the
[review report](review/analytics-usability/README.md). The matched workload uses
200 owned links, 250 retained events per link, and 25 uncached helper builds at
concurrency five. Database reply volume fell from 114,273,055 to 110,000 bytes.
Baseline p95 was 600.88 ms; two final local runs measured 78.08 and 67.49 ms.
These are helper diagnostics, not HTTP latency, Core Web Vitals or hosted SLOs.
The Post index probe examines 100 owner documents rather than all 10,000 posts.
The extra B-tree adds normal write/storage cost; verify its deployed presence
and explain plan before relying on it. No existing deployment was migrated here.

## Authorized staging capacity check

The review-only workload is `scripts/performance/analytics-staging.k6.js`.
It was parsed and reviewed, not executed. It requires a separately approved
HTTPS staging origin, `APPROVED_STAGING_LOAD=yes` and an account file containing
10,000 distinct synthetic users' normal session cookies. Keep that file outside
Git, logs and browser artifacts. Never use customer sessions or production.

1. Provision an isolated representative dataset and obtain permission for its
   traffic/infrastructure cost. Confirm backups and a staging rollback path.
   Deploy the existing owner indexes and this change through normal review.
2. Establish staging HTTP p50/p95/p99, query plans, pool wait, CPU, memory, event
   loop delay, error rates and Redis hit ratio. Check normal-user isolation using
   known disjoint fixtures; verify every summary remains owner-scoped.
3. Ramp 100 → 1,000 → 5,000 → 10,000 virtual users with 30–60 seconds of reading
   time between requests; hold 10,000 for ten minutes. The checked-in profile
   targets the authenticated summary endpoint. Its budgets are p95 <800 ms,
   p99 <1,500 ms, failed requests <0.1% and checks >99.9%.
4. Separately measure HTML first load, same-owner bursts, distinct-owner cold
   misses, range changes, deliberate refresh bursts and a slow/unavailable
   database or Redis. Do not use a single shared user to claim capacity. Normal
   per-user rate limits remain enabled; adjust load shape rather than bypassing
   authentication or controls.
5. Stop on tenant mixing, sustained budget breach, rising pool waits, source
   timeouts, memory growth or database saturation. Correlate overload 503 with
   admission limits instead of hiding failures in throughput figures. Scale
   stateless replicas/shared Redis and database capacity only with measured need.
6. Record instance/region/database sizes, dataset cardinality, concurrent active
   users versus arrival rate, cache warmness and complete distributions. Obtain
   rollout approval only after the agreed budgets pass. Device accessibility,
   hosted field measurements and provider behavior require separate checks.

The workload follows the documented k6
[ramping virtual users](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/)
and [shared data](https://grafana.com/docs/k6/latest/javascript-api/k6-data/sharedarray/)
contracts. Owner-first pipeline work follows MongoDB's
[aggregation guidance](https://www.mongodb.com/docs/manual/core/aggregation-pipeline-optimization/).
