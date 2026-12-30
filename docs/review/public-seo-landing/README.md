# Public SEO and landing review

The original homepage described three live modules, used a canonical URL pointing
to a redirect and omitted much of the product. Published sitemaps were not all
discoverable from the root, truncated records, used draft/daily dates and hid
persistence failures behind empty successful responses.

The replacement preserves CreatorOS paper, ink and teal. It shows fourteen
actual feature guides, real 48-template product previews, connected workflows,
agent permission steps and native FAQs. Demo profiles/activity are labeled. Public preview assets are unchanged copies
of the existing `docs/readme/set-1.jpg` and `docs/readme/dashboard.png`; no
external customer photos or records were fetched.
Private workspace routes retain authorization and noindex; customer content is
never sourced from private records.

## Paired visual evidence

| Width | Original | Updated |
| --- | --- | --- |
| 1440 px | [Before](before-1440.png) | [After](after-1440.png) |
| 390 px | [Before](before-390.png) | [After](after-390.png) |

Original captures render the original `1bf4aae` homepage template with current
shared metadata helpers and existing assets in an isolated browser response.
They are visual comparisons, not performance baselines. Updated captures visit
the actual local route, scroll through lazy assets, await image decode, clear
focus and return to the top before capturing. Earlier captures with unloaded
frames or active smooth scrolling were discarded.

The [customer rail fixture](customer-rail-fixture.png) contains synthetic browser
quotes only. It demonstrates controls, keyboard focus and escaping; it is not a
customer endorsement and is not deployed or written into customer configuration.
Actual customer content remains pending publication permission and approved
names, quotes and public URLs. The production section stays omitted meanwhile.

## Functional verification

- Six focused Jest suites / **61 tests passed** against disposable MongoDB:
  origin/Host safety, metadata, JSON-LD/XML escaping, public/private headers,
  cookie-free caching, login CSRF, aliases, published opt-outs, 1,002-record
  pagination, invalid pages, persistence errors and existing publishing controls.
- **Six Chromium journeys passed together**: nine widths from 320–1920 px,
  real feature-to-login links, mobile menu/Escape, every static sitemap entry,
  JavaScript-disabled navigation/FAQs, reduced-motion approved-story rail,
  rejected unapproved/XSS fixture text and static asset compression/cache checks.
  Final mobile preview/footer links have at least 44 px targets. No broken
  product images, page errors or initial Google-font/Three.js requests occurred.
- The last local 390 px sample recorded FCP/LCP **172 ms**, CLS **0** and
  approximately **3 KB** transferred JavaScript. This is one warm local sample,
  without hosted network/field traffic, not p95/p99 or a production speed claim.
- Production build and JavaScript syntax validation passed (**254 runtime
  files**). Route inventory is current at **355 declarations**. Final changed
  browser scripts, local documentation targets, JSON and whitespace checks pass.

Commands and generated browser artifacts are in
`artifacts/harness/seo-landing/` (ignored). Reproduce using the focused test paths
listed in the [execution plan](../../execution-plans/active/public-seo-landing.md),
with the installed mongod/Chromium binaries and disposable test server.

## Review and audit limits

Independent `seo_review` traced the diff and inspected paired desktop/mobile,
no-JavaScript and synthetic rail captures. Corrected its three source findings:
Bio/sitemap domain divergence; visitor cookies on cacheable public responses;
and a nonworking optional background-effects control. Final source and paired
visual review accepted, subject to the final checks recorded above.

Applied Design Taste and Design Anti-Slop locally. Copy lint finishes at **zero
failures and zero warnings**. The broader final Taste gate remains **FAIL26 /
20 warnings**, including its required fixed-screen rhythm, kit container/grid,
visual/moment and heading heuristics. These are retained as unresolved audit
findings; no waiver or checker alteration was used and a full Taste pass is not
claimed. Adopted actionable target/contrast/focus refinements and verified them
in the real browser. Preserved native navigation, concise FAQs, content-driven
height, existing branding and honest demonstration labels rather than importing
a runtime design kit. The local export and audit logs remain ignored.

Google Search Console ownership/submission, hosted redirects/metadata, field
Core Web Vitals and physical-device testing require an authorized rollout. No
push, deployment, live account inspection or indexing submission occurred.
Imported skills and local agent configuration remain installed and ignored.
Unrelated workspace-shell edits observed during final handoff were preserved;
they are outside this SEO review's validation scope.
