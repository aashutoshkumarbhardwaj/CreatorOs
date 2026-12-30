# Public discovery and SEO

CreatorOS publishes a public feature directory at `/features`, fourteen feature
guides and a human-readable `/sitemap`. Authenticated services remain workspace
routes; their public guides describe capabilities without exposing account data.

## Canonical origin

Set `SITE_URL` to the public HTTPS origin, with no path, credentials, query or
fragment. Keep `BIO_PUBLIC_ORIGIN`, `APP_URL` and `BASE_URL` aligned with it.
Metadata and sitemaps use this priority: `SITE_URL`, `BIO_PUBLIC_ORIGIN`,
`APP_URL`, `BASE_URL`, then the branded default
`https://officialcreatoros.vercel.app`. Visitor Host headers cannot set canonical
URLs. An explicit valid public HTTPS origin is still required to publish a Bio
in production; the branding fallback does not satisfy that requirement.

Public guide case/trailing-slash variants and `/services` redirect permanently to
canonical routes. Canonicals omit tracking queries. Shared metadata includes
page-specific titles/descriptions, absolute social images and Twitter cards.
Structured data describes visible product information; it contains no invented
reviews, ratings, prices or customer counts.

## Sitemaps and privacy

`/robots.txt` advertises `/sitemap.xml`. The root is a sitemap index linking to:

- `/sitemap-static.xml`: home, feature guides and public company/legal pages.
- `/sitemap-sponsorship.xml` and `/sitemap-instatools.xml`: existing public guides.
- `/sitemap-smart-bio.xml` plus `?page=2`, etc.: public Bio guides on the first
  shard and eligible published profiles across shards.
- `/sitemap-pages.xml` plus `?page=2`, etc.: eligible published Creator Pages.

Published shards contain up to 1,000 records, ordered by stable record ID. The
index discovers all shards rather than truncating the first batch. Queries read
published snapshots, publication status and SEO opt-outs. Bio indexing requires
an explicit published `seo.indexable: true`; Creator Pages preserve their existing
opt-out semantics. Only recorded publication dates appear as `lastmod`; editing
a private draft does not change that date. Bundled pages have no invented dates.
Database failure returns a non-cacheable 503 with Retry-After, not an empty 200.

Known public marketing pages are indexable. Auth, workspace, editor, API, redirect
and error surfaces default to noindex. Public content handlers retain their own
snapshot-based indexing decision. Robots directives are discovery guidance,
never authorization; authentication and owner checks still protect private data.
Robots exclusions may prevent a crawler reading noindex on an already-known URL.
Use Search Console's removal process for urgent previously indexed private URLs.

Bundled form-free public pages and XML/robots GETs issue no CSRF cookie and may be
cached. Login and interactive public calculators keep normal CSRF generation;
all state-changing requests keep CSRF verification. The authenticated home
redirect and home document are private/no-store.

## Approved customer stories

The landing page prioritizes customer-shared examples and testimonials when
approved entries exist in `config/customer-showcase.json`. The initial file is
empty: the component is omitted until real material is supplied. Never substitute
synthetic product demonstration profiles for real customer endorsements.

An approved entry has this shape (values below are schema examples, not stories):

```json
{
  "name": "Approved display name",
  "role": "Optional creator description",
  "quote": "Exact approved quote, at most 600 characters",
  "url": "/b/public-handle",
  "image": "/assets/marketing/approved-example.webp",
  "permission": {
    "granted": true,
    "reference": "Non-sensitive consent approval ticket"
  }
}
```

The name is required, with a quote or valid public URL and a consent reference.
The reference must be a non-sensitive identifier, not a private email or access
token; it is never rendered into the page. Keep the original permission record
in the approved internal system. URLs support public `/b/` and `/resources/`
paths or approved HTTPS examples without credentials or sensitive query fields.
Images must be locally reviewed marketing assets. Text is escaped. Removal or
permission withdrawal requires removing the entry and an authorized rollout;
allow up to the configured public cache lifetime for existing cached documents.

The rail is server-rendered, manually scrollable, keyboard accessible and supports
reduced motion. It does not autoplay or query private workspace/customer records.
Screenshot fixtures are test-only and never written into this configuration.

## Release verification

1. Deploy through the normal authorized review process with the correct origin.
2. Check redirects, canonical/social tags, response robots headers and XML from
   the hosted domain. Traverse every child map; verify an opted-out profile and
   a private draft remain absent. Check published URL access independently.
3. Verify site ownership in Google Search Console, then submit `/sitemap.xml`.
   Inspect representative guides and an explicitly approved public profile.
4. Monitor indexing/coverage and real field Core Web Vitals. Local browser timing
   is not a hosted p95/p99 or ranking result. Sitemaps do not guarantee indexing.
5. Add customer stories only after display names, quotes, URLs, assets and their
   publication permission have been approved.

Focused checks are `tests/utils/publicSeo.test.js`,
`tests/routes/publicSeo.test.js` and `tests/e2e/public-marketing.spec.js`.
See [local review evidence](review/public-seo-landing/README.md).

Primary references: Google's [sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap),
[sitemap indexes](https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps),
[canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls),
[noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
and [structured-data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies).
