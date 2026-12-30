# Public SEO and landing page

Kind: software — CreatorOS creator workspace. Preserve the warm paper, ink and
teal brand, existing Express/EJS stack, real product visuals and native links.

## Acceptance and provenance

- One configured public origin; correct canonical/share metadata, unique public
  feature pages and crawlable internal links. Private account/editor/API surfaces
  stay authenticated and noindex. Keep publication/SEO opt-outs unchanged.
- Root sitemap index discovers static product pages plus every published Bio and
  Creator Page shard. Use bounded stable pagination, XML escaping and real publish
  dates; omit invented daily lastmod values. Failure must not masquerade as an
  empty successful sitemap. Robots rules apply consistently to every crawler.
- Landing copy reflects actual features and integration requirements, not the
  current incorrect three-live-module count. Responsive product preview, feature
  directory, workflows, questions and customer showcase controls work with
  keyboard, reduced motion and native no-JavaScript links.
- The user chose customer-shared examples/testimonials for the sliding section.
  No approved quotes exist in the repository. Their names, quotes, public URLs
  and publication permission have been requested asynchronously. Build the
  consent-filtered component; publish only approved material, never draft/user
  records or invented endorsements. Omit the section until material is supplied.
- Keep installed skills/local configs out of Git and app dependencies. No push,
  live account changes, indexing submission or deployment in this request.

## Audit findings

Home canonical targets a redirect (/services); module counts are stale; metadata
origins are hard-coded across pages. Current sitemap dates change daily and use
draft updatedAt; creator maps truncate at10,000. Bot-specific robots sections
omit private restrictions. Main sitemap does not discover the published maps.

## Guidance

Design Taste: plain category-first copy, real UI, equal edges, readable type and
progressive enhancement. Anti-Slop Mode B: repair conceptual claims and abstract
proof before cosmetic polish. User-requested customer slider takes precedence
over generic no-carousel guidance. Product truth and honest demo labels take
precedence over generic no-example-label defaults. No marketing-kit vendoring.

Primary SEO references checked:
- [Sitemap rules and accurate lastmod](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [Sitemap index](https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps)
- [Noindex and crawl access](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- [Canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- [Structured-data truth](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)

## Verification and handoff

Completed locally: 61 tests/six Jest suites, six combined Chromium journeys at
nine widths, XML traversal and 1,002-record pagination, opt-out/error/header/CSRF
checks, JSON-LD escaping, real feature links and authorization regressions.
JavaScript-disabled navigation/FAQs, reduced-motion story controls and mobile
44 px targets pass. Build/syntax254 and inventory355 pass. Final independent
source and paired desktop/mobile review accepted. Corrected domain divergence,
cacheable visitor cookies, a nonworking legacy effect control, small touch
links and smooth-scroll focus visibility.

Copy lint0/0; broader final Taste gate remains FAIL26/20warnings, retained in the
[evidence and limitations](../../review/public-seo-landing/README.md). Content
uses native responsive flow rather than fixed full-screen sections or a kit.
No checker alterations/waivers or local skill files enter the application.

Reproduce focused backend checks:

```sh
npm test -- --runInBand --runTestsByPath tests/utils/publicSeo.test.js tests/routes/publicSeo.test.js tests/routes/sponsorshipSeoTelemetry.test.js tests/routes/creatorPages.test.js tests/routes/smartBio2.test.js tests/routes/aiSeoPublish.test.js
```

Set `MONGOMS_SYSTEM_BINARY` to the installed mongod when necessary. Browser:

```sh
npx playwright test tests/e2e/public-marketing.spec.js tests/e2e/site-performance.spec.js
npm run build
node scripts/harness/discover-routes.js --check
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium if the default is
unavailable. Tests start a disposable real MongoDB/local app; they never use the
developer database or live providers. Customer test fixtures are not endorsements.

Pending: approved customer names/quotes/public URLs and publication permission;
then add reviewed entries with the [SEO guide](../../SEO.md). Hosted indexing,
Search Console and field performance require an authorized rollout/site ownership.
No push, deployment, external sending or indexing submission. Current unrelated
workspace-shell edits are preserved and outside this change's evidence.
