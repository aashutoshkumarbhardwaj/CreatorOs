# CreatorOS performance engineering report

Latest loading correction: [destination-specific loading](execution-plans/active/page-specific-loading.md)
and [raw dispatch/paint evidence](review/page-loading/README.md). Removed the
previous double-frame/100 ms navigation scheduling gate. Local click→request
medians changed from 69.89 to 42.88 ms normally and 144.22 to 38.64 ms with frames
paused (native controls 38.87/39.18 ms). Library data renders without a minimum
skeleton duration. This supersedes the earlier painted-frame scheduling approach;
it does not change the earlier server-query findings or establish hosted latency.

Earlier investigation: [workspace navigation investigation](execution-plans/active/workspace-navigation-performance.md)
and [paint/timing evidence](review/workspace-navigation/README.md). The December
28 probe restored public production reachability; authenticated hosted traces
remain unavailable. Matched local 120 ms find/aggregate-delay measurements show
material server gains on Smart Bio, CRM and Content OS, and Content OS no longer
repeats its initial items/folders reads. Other pages receive shared navigation
feedback and deployment asset-routing corrections, with no claimed server-speed
gain beyond measurement noise. The historical reports below retain their original
conditions and limitations.

Date: 2026-12-17 (Asia/Kolkata)

See the [December 22 p99 investigation](execution-plans/active/p99-latency.md)
for authenticated MongoDB runs, startup profiling and corrected burst accounting.
Earlier burst timings that include connection failures cannot establish capacity.

## Scope and measurement limits

Measurements in this report are local, synthetic diagnostics. The production URL
`https://officialcreatoros.vercel.app` could not be resolved from the available
network (`curl` DNS resolution failed), so production cold starts, CDN behavior,
real-user Core Web Vitals, database region/latency, Redis, worker performance and
network waterfalls were not observable. Do not treat localhost numbers as
production guarantees. `performance.md` is a pre-existing historical report and
was preserved; its 2026-12-15 production observations are not a current baseline.

The local browser profile uses Chromium at 390×844, 4× CPU throttling, 150 ms
network latency, 1.6 Mbps down / 750 Kbps up, and the local test app. It reports
navigation timings and resource transfer sizes. It is not Lighthouse, and the
click EventTiming probe is not a representative INP measurement. The app is
running locally without production compression/CDN. No authenticated database
explain profile was collected against production or a representative staging DB.

## Optimizations implemented

- Deferred QR, image, document, AI-provider, Redis/BullMQ, remote file-storage,
  rate-limit-store and Swagger dependencies until their specific capability is
  invoked. The application entry point no longer eagerly builds the Swagger
  specification on normal requests.
- Deferred dashboard Chart.js until a dashboard actually has chart canvases.
- Deferred global assistant script download and status request until a user opens
  the assistant panel.
- Made common font CSS non-blocking and limited the shared font request to the
  font actually used by the shell. Feature-specific fonts remain scoped to their
  pages.
- Added safe `Server-Timing` instrumentation for dynamic app and Mongo connection
  middleware duration. Static assets are excluded so timing headers are not
  attached to immutable cacheable files.
- Added a local route profile and loopback-only synthetic burst script. No script
  sends provider messages, calls paid AI APIs, or targets production.

No Redis cache, database index, API query rewrite, hosting change, compression
change or persistent worker migration was made based on guesswork. Those require
real workload evidence and must retain security semantics.

## Before / after evidence

### App module initialization

Fresh Node child processes, `NODE_ENV=test`, mock database, requiring `index.js`:

| Sample | Median | p90 | Range |
| --- | ---: | ---: | ---: |
| Earlier sample, before lazy-loading changes | 462.3 ms (7 runs) | — | 455.2–1,026.1 ms |
| After lazy-loading changes | 272.5 ms (11 runs) | 318.4 ms | 252.9–324.0 ms |

Median module initialization fell by about 41%. This is module import/startup time,
not a Vercel cold-start or first-request measurement. Runtime, filesystem and
process scheduling affect the sample; the earlier run included a large outlier.

### Local browser routes

Latest mobile-throttled profile. Cold navigation shown; warm navigation TTFB was
5–9 ms. Sizes are JS+CSS transfer bytes as recorded by Chromium (not decoded
bundle size); total network includes fonts and app resources. App `Server-Timing`
was approximately 4–11 ms. `mongodb_connect` was 0 ms because test DB connection
was established before navigation.

| Route | TTFB | FCP | LCP | JS+CSS transfer | Total transfer | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dashboard | 10 ms | 1,628 ms | 2,056 ms | 121,067 B | 403,904 B | 0 ms | 0 |
| My Links | 5 ms | 1,932 ms | 2,412 ms | 171,856 B | 467,858 B | 0 ms | 0 |
| Creator CRM | 10 ms | 2,160 ms | 2,576 ms | 167,774 B | 497,889 B | 0 ms | 0 |
| AI Assistant | 10 ms | 1,720 ms | 2,056 ms | 112,414 B | 402,614 B | 0 ms | 0 |

DCL was approximately 1.6–2.2 seconds under the same throttle. A synthetic click
EventTiming probe observed 24–32 ms; this is not an INP percentile. All four
profiled routes had no horizontal overflow at 390 px. Dashboard, My Links and
Assistant were under the 2.5 s LCP target in this local run; CRM missed by 76 ms.
These are single-run lab observations, not route guarantees.

Reducing the common Google Fonts request from three families to the shell family
reduced route total transfer by about 9–11% versus the immediately preceding
profile, and reduced LCP by 3–15% depending on the route. The remaining one or
more external font requests still depend on Google Fonts/network availability.

The Services landing page's separate test observed FCP/LCP around 112 ms, CLS 0,
no long tasks and 8,286 JS transfer bytes in an unthrottled local run. It is not
comparable to the four throttled authenticated routes.

### Cold-start imports

A subprocess regression asserts that ordinary mock-mode app import does not load
Swagger generation/UI, PDFKit/fontkit, Sharp, Hugging Face SDK, OpenAI SDK,
BullMQ, ioredis or qrcode. This verifies deferred module loading, not vendor
function bundle size or actual Vercel cold starts.

## Load probe outcome

`node scripts/performance/load-test.js` performs local HTTP request bursts to
public HTML and static CSS. On this Darwin arm64 host with Node v25.2.1, the 100
request burst returned 100/100 HTTP 200 at p50 395.7 ms, p95 437.9 ms and p99
440.7 ms, with 40.3 MB RSS increase during the burst. This includes local test
app work and connection setup; it is not a sustainable throughput benchmark.

At requested bursts of 500 and 1,000, only 128 requests received responses; the
rest were client-side network errors (no HTTP status). The harness/host socket
path is a bottleneck and the result is inconclusive. No maximum concurrent user
capacity is established. The script is intentionally loopback-only. The 500/
1,000 output must not be used as capacity evidence.

## Performance budgets for future work

Targets, to be confirmed against production telemetry and representative routes:

- Public cached page TTFB < 200 ms.
- Ordinary authenticated API p95 < 300 ms.
- Short redirect app processing < 100 ms.
- Mobile LCP < 2.5 s, INP < 200 ms, CLS < 0.1.
- Dashboard useful first content < 1.5 s under documented mobile throttling.
- Avoid service SDK/editor/chart/workflow-builder downloads on routes that do
  not use them.
- Do not load dashboard charts when there is no actual series to render.

Current local profile satisfies layout stability and TBT targets, but LCP on
CRM remains slightly over target, dashboard FCP is over the target, and these
measurements do not verify production, API p95, redirect processing, or INP.

## Unmeasured bottlenecks and next actions

1. Restore production DNS/network inspection or provide staging access; capture
   Lighthouse and field Core Web Vitals for desktop/mobile with cache cold/warm.
2. Capture Vercel function cold/warm timings, bundle sizes and region; inspect
   MongoDB and Redis region/latency and run `explain("executionStats")` against
   representative datasets.
3. Profile CRM LCP in Chrome trace; likely work should focus on render-blocking
   font/CSS and route-specific scripts, guided by a trace rather than assumptions.
4. Rerun load testing on a controlled staging host with a proper virtual-user
   runner and server/DB/worker metrics. Separate static requests from authenticated
   DB/API workloads and publish CPU, memory, queue depth and latency percentiles.
5. Obtain real worker/Redis configuration to measure queue delay and throughput.
6. Run full Lighthouse and accessibility checks after the production route is
   reachable. Avoid claiming INP from the synthetic click probe.

## Verification

- `npm run build`: see session verification results in `PROGRESS.md`.
- Focused Jest and Playwright results are recorded in `PROGRESS.md`.
- The loopback burst script is safe for local-only diagnostics; its high-request
  scenarios were inconclusive as described above.
