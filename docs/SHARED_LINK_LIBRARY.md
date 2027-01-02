# Shared profiles and link library

Save public profiles and websites once and reuse them in Smart Bio, Pages & Files
and the Link Library. Settings owns the private saved list; each page owns its
display selection and its separately published snapshot.

## Use the library

1. Open **Settings → Social profiles**. Choose a platform and enter a handle, or
   enter a public HTTPS URL. Add, edit or remove entries, then **Save profiles**.
2. To recover previously entered links, choose **Import existing links**. Select
   Smart Bio, Pages & Files or Link Library as the source, search and check the
   entries to import. Use **Load more** to continue through older records. Apply
   the selection, review the Settings list and save it.
3. In the Creator Page editor, expand **Social accounts → Choose from link
   library**. Choose up to six links, including a website, and use the selection. The live preview shows
   icon-only anchors below the creator name and username. Existing per-row
   checkboxes still update the preview immediately. **Use saved profiles**
   restores inherited defaults; unchecking an account customizes only this page.
4. In Smart Bio, **Choose from link library** applies checked profiles to the
   horizontal icon layout. Existing manual platform/handle entry and other
   intentional layout choices remain available. Reopen the picker to see fresh
   library changes made in another editor.
5. In **Link Library / My Links**, **Use a saved profile or website** fills the
   destination field. Creating a tracked short link remains a separate action.

The library holds up to 60 public HTTPS URLs. Creator Pages show up to six selected
profile/website icons; Smart Bio retains its existing15-icon limit. Importing selected links from an editor saves new
URLs to the library before applying the page selection. Unchecking there does
not erase the link from Settings. Settings import remains an editable local
selection until its normal **Save profiles** submission.

## What is shared

- Smart Bio profile socials, social-block item URLs, direct block destinations
  and older `socials`/`links` records are discoverable. New valid HTTPS profile
  and block destinations are remembered after successful draft saves.
- Pages expose creator profiles, websites, remembered options and structured
  text hyperlinks from draft/published content. New text links are remembered
  after successful draft saves. File bytes and arbitrary pasted text are not
  scanned for accounts, and relative/private file references are not imported.
- The Link Library source exposes the signed-in user's existing shortened-link
  destinations. Adding a short link does not automatically make it a public icon;
  import/select it explicitly when useful.
- Connected-account suggestions from the existing legacy bootstrap remain
  available. This change does not scrape providers, import other creators' data
  or infer accounts from usernames outside the owner's stored records.

The private discovery endpoint is
`GET /api/settings/social-profiles/discover?source=bio|pages|links&before=<id>`.
It returns `{ candidates, source, next }`, reading five source records per page
with a sixth-record lookahead and a 2,500 ms query limit. The stable `_id` cursor
is source-specific. Each candidate contains only URL, source and an owner-visible
record label. There is no per-row database request. The UI deduplicates exact
normalized URLs across pages; query strings and fragments remain intact.

## Safe editing and publishing

Configured Settings lists are authoritative. Discovery is read-only and never
silently restores removed entries. Re-importing a previously removed link is an
explicit user action. Unchanged draft links do not resurrect a removal during
an unrelated autosave. A new Bio block must not feed back into that same draft
as an unreviewed social icon: saving such a link freezes the currently displayed
empty icon choice when necessary, so the saved draft remains publishable.

Settings writes retain CSRF, account ownership and revision checks. All picker
consumers emit the real CSRF meta token. A concurrent Settings edit produces a
clear close/reopen instruction, preserves the page and selection, and does not
retry a stale write blindly. Source failures offer Retry; closing aborts pending
requests and returns focus. Saved links exclude unselected discovery results.
The native modal follows the [WAI dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

Settings edits and removals never rewrite published pages. Review the current
draft, save it and use the existing publish confirmation before updating public
content. Draft/public icon anchors use the exact saved destination and inline
platform glyphs. Website/custom URLs use a neutral web icon. No library API,
tracking redirect or per-icon image request sits between a published icon click
and its destination. External sites may apply their own redirects or app rules.

## Capacity verification

Public readers continue using the indexed published-snapshot route. They do not
load the private library JS/CSS or call Settings/discovery. The existing atomic
view counter remains; do not drop counts or bypass publication state to improve
benchmarks. MongoDB's [single-document atomicity contract](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)
supports correctness, but does not certify throughput on a heavily shared page.

Local checks cover 40 simultaneous visitor GETs with exact view counts, HEAD
without increments, no library lookup, and a 100-request/concurrency10 warm HTTP
probe. These are diagnostic checks, not evidence of 10,000 concurrent browsers.
See [review evidence](review/universal-social-library/README.md) for actual timing,
fixture and limitations.

The review-only `scripts/performance/resource-staging.k6.js` is prepared and
syntax-parsed, not executed. Before a hosted rollout:

1. Obtain approval for an isolated staging environment and its traffic/cost.
   Provide only synthetic published page slugs. Set `APPROVED_STAGING_LOAD=yes`,
   `PUBLIC_PAGE_LOAD_ORIGIN` and `PUBLIC_PAGE_LOAD_SLUGS_FILE`. Production origins
   are prohibited. Keep normal publication, security and view-count controls.
2. Run separate **one heavily shared page** and **many creator pages** workloads.
   Ramp 100 →1,000 →5,000 →10,000 VUs and hold ten minutes, with 20–60 seconds
   reading time. This represents concurrent visitors, not 10,000 requests/sec.
3. Review p50/p95/p99 HTTP latency, failed requests, connection-pool wait, event
   loop/CPU/memory, database lock/write latency and counts. Proposed workload
   thresholds are p95 <800 ms, p99 <1,500 ms and errors <0.1%. Check cold starts,
   mixed publishers, unpublish races and visit counting separately. Stop on
   sustained budget breaches, resource saturation, missing counts or leaked drafts.
4. Test real browser asset loading, LCP/CLS/interaction, devices and third-party
   destinations separately. The k6 HTML workload does not measure these.
5. Scale instances/database capacity or redesign hot counter collection only
   after measurement and review; preserve analytics semantics and immediate
   unpublish. Record infrastructure, dataset/cardinality, cache state and full
   distributions before claiming 10,000-user support.
