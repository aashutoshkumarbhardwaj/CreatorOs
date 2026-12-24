# CreatorOS p99 latency investigation

Measured locally on 2026-12-22. Production p99 remains unknown. The app emits
individual Server-Timing headers, but no hosted request distribution was available.
Use the [existing performance budgets](../../PERFORMANCE_ENGINEERING.md) for their
specified metrics. The targets below are proposed local regression checks.

## Measurements

All 40,000 measured requests across eight mixed runs succeeded. Each run
included 500 requests per route. At four concurrent clients and 100 initial
visits per link, the four run-level p99s were **17.96, 24.02, 19.19 and 22.07 ms**.
With 500 visits, the two p99s were **40.90 and 53.12 ms**. Each p99 uses
all 5,000 requests in its run. The table shows ranges across repeated runs.
Column headers give concurrent clients and initial visits per link. All times are ms.

| Route or tool | Serial, 100 | Four, 0 | Four, 100 | Four, 500 |
| --- | ---: | ---: | ---: | ---: |
| **Mixed workload** | 10.21 | 15.22 | 17.96–24.02 | 40.90–53.12 |
| `/` | 1.24 | 5.00 | 4.97–5.91 | 10.05–12.78 |
| `/dashboard` | 13.54 | 13.97 | 21.84–29.05 | 48.87–77.94 |
| `/my-links` | 4.25 | 7.73 | 8.05–10.94 | 13.03–17.99 |
| `/integrations` | 6.20 | 10.18 | 11.28–16.96 | 21.77–36.45 |
| `/u/:shortId` | 6.00 | 8.72 | 12.39–16.68 | 28.64–37.60 |
| `tools/list` | 6.64 | 9.82 | 11.27–17.18 | 25.93–34.22 |
| `list_links` | 17.19 | 13.36 | 18.16–26.24 | 40.17–47.39 |
| `get_smart_bio` | 9.68 | 15.39 | 16.92–31.64 | 37.10–45.83 |
| `rank_links` | 10.37 | 14.62 | 19.19–29.53 | 38.22–53.04 |
| `generate_qr_code` | 8.61 | 17.83 | 20.45–29.36 | 42.44–59.26 |

At 100 visits, the dashboard accounted for 54 of the 200 slowest requests
across runs, followed by QR generation (51) and ranking (34). At 500 visits,
the dashboard alone accounted for 54 of 100. The slowest 1% at 500 visits
averaged 61.56 ms end to end, including 45.81 ms with Mongoose queries in
flight and 0.31 ms of rendering. The dashboard's slowest five requests in
each heavy run averaged 30.23 and 72.79 ms of cumulative URL aggregation.
Invite counts also spiked in the second run. Measure pool and event-loop
contention before attributing that spike to a specific query.

### Why some requests took longer

- **Dashboard activity scales with retained visits.** [The dashboard helper](../../../utils/dashboardHelper.js)
  waits for summary and recent links before fetching activity. [The URL model](../../../model/url.js)
  expands every visit for each active link before the 30-day filter and UTC grouping.
  With 48 links, going from 100 to 500 visits per link raises the initial input
  from 4,800 to 24,000 visits per creator. Both sets fit inside the 30-day window.
  Moving the date filter earlier alone would remove none of those visits.
- **Link lists read unused records inside each document.** The
  [MCP list](../../../services/mcp/workflows.js) requests 16 full documents to
  return 15 summaries and a cursor. The public-fields option restricts search,
  while the query still fetches the history. The same list helper returns five
  full documents for the dashboard. For one fixture owner, 16 documents measured
  108,656 bytes of BSON at 100 visits or 524,656 at 500. Selecting the five needed
  fields measured 1,360 bytes in both cases. These are decoded document sizes,
  excluding command envelopes and compression. Latency savings still need testing.
- **More simultaneous work increases waiting.** A single client measured
  10.21 ms p99 at 100 visits. [MCP transport](../../../services/mcp/transport.js)
  and [operations](../../../services/mcp/operations.js) perform sequential grant,
  owner and quota checks and write audit events around tool execution. The four
  sampled read tools each showed eight query/aggregate calls in the tail, plus
  unmeasured inserts. The quota updates appeared repeatedly in slow traces.
  Scheduling, pool waits and other concurrent routes can all delay these calls.
  A slow span by itself cannot establish a missing index or a slow MongoDB server.
- **Redirects also pay for history.** [The redirect handler](../../../index.js)
  reads the full document, then awaits an atomic increment and a sorted, capped
  history push. It discards the document returned by the update.

### Separate public burst test

On a fresh app process, 100 simultaneous new connections split evenly between
`/` and `/css/style.css` measured 434.7 ms p99 with 100 successes. In the next
two bursts only 128 requests succeeded each time. There were 372 connection
resets out of 500 and 872 out of 1,000. The previous script included failed
requests in the latency distribution. The corrected script reports HTTP 200
timings, successful throughput and explicit failure counts. Treat both overloaded
runs as failed tests. The location of the connection limit remains unresolved.

| 100 requests per burst | First p99 | Second p99 | Third p99 |
| --- | ---: | ---: | ---: |
| View cache off | 379.2 | 104.1 | 95.6 |
| View cache on | 355.5 | 41.5 | 39.3 |

All six bursts succeeded. Caching compiled views helped warm requests, while
the first burst was still expensive. The first burst starts after app import
and listen. It excludes platform startup. This mixed HTML and static asset
test uses a mock database. It measures a different workload from the table above.

### Largest first-burst cost

A separate CPU profile of the cached first burst attributed approximately
260 ms of a 347 ms burst to the bcryptjs inner loop, based on sample intervals
over the final burst-length window. [The user model](../../../model/user.js)
starts a mock account password hash on import before checking which model
is active. That initialization runs in real database mode too. In a fresh
process with compiled view caching enabled, delaying the first traffic by
one second without requesting any page produced first-burst p99s of 56.7
and 54.7 ms, versus 355.5 and 349.6 ms immediately. This isolates overlapping
startup work. It does not quantify hosted cold starts.

## Implementation sequence

0. **Move mock account setup out of normal startup.** Initialize the synthetic
   account only for an explicitly selected mock database. Verify any automatic
   local fallback in connect.js and wait for the fixture before mock login tests.
   Leave real password hashing untouched. Verify zero mock seeding on real-DB
   import and successful mock login. Repeat the immediate 100-request test
   with the real database mode and no synthetic startup work. Aim for first
   p99 below 100 ms with zero errors. The one-second pause is diagnostic only.


1. **Measure the deployed distribution.** Extend the existing timing middleware
   with a low-cardinality histogram of request durations by normalized route,
   allowlisted tool, status class and first-request flag. Count aborts, timeouts,
   quota denials and JSON-RPC errors separately. Keep tokens, URLs, request
   bodies and account identifiers out of telemetry. Include driver pool wait,
   command duration, event loop lag, view rendering and QR encoding on sampled
   traces. Merge histogram buckets across instances before computing p99.
   Report volume and errors alongside 24-hour and seven-day percentiles.
2. **Reduce link reads and redirect work.** Add explicit projections for the
   MCP and dashboard consumers only. Preserve owner filters, cursor ordering,
   private field exclusions and the full link editor contract. Read only gate
   and destination fields on redirect and test an atomic updateOne with the same
   increment, sort and retention. Require identical redirects, expiry, password
   and archive handling, and exact counts under concurrent clicks. Verify mock
   and Mongoose implementations. Target at least 95% smaller list BSON at 100 visits.
3. **Reduce dashboard aggregation cost.** Compare executionStats for the two URL
   aggregates on recent, stale and mixed histories. Combine count and total clicks
   where plans justify it. Test overlapping independent activity and summary
   reads under load. If the aggregation still dominates, prototype daily UTC
   counts by owner, link and source with reconciliation for archived links and
   evicted visits. Compare to the current retained-event chart before switching.
   Keep lifetime click counters separate. Target a 25% reduction in heavy
   dashboard p99 over five paired runs, with equivalent results for every fixture.
4. **Profile MCP and the first public burst independently.** Separate the three
   quota counters, two audit inserts, authorization checks, tool body and QR
   generation in the trace. Optimize the largest repeatable span first. Preserve
   denial order, limit semantics, revocation checks, approvals and durable audit
   records. For the public page, verify production view caching and profile
   first render, module initialization and static delivery separately. Recheck
   resets using separate local load and server processes with a gradual ramp.
   Never cache session-specific HTML across users.
5. **Validate and roll out separately.** Compare each change with its parent on
   the same fixture, host and runtime. Require zero unexpected failures,
   permission and data parity, and no repeatable p99 regression above 10% on
   adjacent routes. Include boundary cases for retained events and MCP denial,
   revoke, retry and approval flows. After deployment approval, canary one change
   at a time and compare equivalent traffic windows. Revert that change for
   correctness failures, higher error rates or sustained latency regression.

## Reproduction

Run from the checkout root with dependencies and a local mongod installed.
Arguments are measured requests per route, concurrent clients and initial visits per link.

```sh
export MONGOMS_SYSTEM_BINARY="$(command -v mongod)"
node scripts/performance/route-p99.js 500 4 100
node scripts/performance/route-p99.js 500 4 0
node scripts/performance/route-p99.js 500 1 100
node scripts/performance/route-p99.js 500 4 500
node scripts/performance/load-test.js
LOAD_CONCURRENCY=100,100,100 node scripts/performance/load-test.js
LOAD_CONCURRENCY=100,100,100 LOAD_VIEW_CACHE=1 node scripts/performance/load-test.js
LOAD_CONCURRENCY=100,100,100 LOAD_VIEW_CACHE=1 LOAD_SETTLE_MS=1000 node scripts/performance/load-test.js
mkdir -p artifacts/harness/performance/p99
LOAD_CONCURRENCY=100 LOAD_VIEW_CACHE=1 node --cpu-prof --cpu-prof-interval=250 \
  --cpu-prof-dir=artifacts/harness/performance/p99 scripts/performance/load-test.js
```

For the full series, run the 100-visit four-client case four times and the
500-visit case twice. Run the remaining mixed cases once each.

The base revision was `fef5ad3` with local benchmark and concurrent view/navigation
edits. Node 25.2.1 on macOS arm64 used isolated MongoDB 8.2.0, Express test mode,
compiled view caching and synthetic credentials. Each run used 32 owners, 48 links
each, hourly visit history, a seven-day ranking window and 20 warm-ups per route.
Redirects add visits to one link per owner. The client and server share a process.
Timings include loopback and scheduling through response end, exclude redirect
destinations and use nearest rank across successful requests. HTTP errors,
incorrect redirect locations and MCP errors fail the run. Requests are interleaved
with equal weights and keep-alive, with a new request issued on completion.
The route tail contains only five samples per run. Mongoose timing merges
overlapping query and aggregate intervals and includes hydration and scheduling.
It omits document inserts. Top query times are cumulative per method and can overlap.
No throttling, browser, hosted database, login, paid provider or external traffic
was involved. Raw outputs are local under `artifacts/harness/performance/p99/`.
