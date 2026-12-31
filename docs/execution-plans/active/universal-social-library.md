# Universal social links and reusable destinations

## Reproduction and cause

Shared-profile discovery reads only profile socials. Bio social blocks, ordinary
link blocks and legacy `links` are absent. Once Settings is configured, old links
cannot be discovered again, even by an explicit import. Page/Bio pickers hold
their initial suggestions until reload. Settings supports adding/removing but
not editing an existing saved URL. Published readers already use direct icon
anchors; their indexed snapshot read must stay independent of the private library.

## Plan and acceptance

1. Reproduce with isolated configured/legacy/Bio-block fixtures and ownership
   tests. Preserve explicit removals and intentional hidden page selections.
2. Extract structured profile/link fields consistently. Remember newly added Bio
   destinations after successful draft writes; do not resurrect known removed
   links through unrelated saves. Add authenticated, source-paginated discovery
   for explicit recovery from Bio, Creator Pages and the Link Library.
3. Add one searchable, checkbox-based library dialog to both editors and Settings.
   Refresh on open; separate saving to the library from selecting a page's icons.
   Settings remains the place for edit/remove. Keep selected public links as
   accessible icon-only anchors below name/username, never arbitrary HTML.
4. Verify import, handle entry, selection/removal/edit, reload, save/revision
   conflicts, unavailable/retry, exact destinations, publish confirmation and
   unchanged public snapshots. Cover desktop/mobile/dark and existing Bio flows.
5. Measure isolated published-page traffic and ensure no library lookup, icon
   network request, redirect service or artificial delay enters public reads.
   Prepare a guarded staging protocol for 10,000 visitors. Local bursts do not
   certify hosted throughput, hot-document write capacity or third-party uptime.
6. Build, independent source/paired visual review, progress and defect evidence.
   No production data, push, deployment or live external account activity.

Use the investigation and frontend UI engineering workflows. Preserve the
existing paper/ink/teal workspace and glass reader treatments, with a compact
library dialog, normal checkboxes, visible source labels and 44px controls.

## Verification and handoff

Implemented on `codex/universal-social-library`. [Operations](../../SHARED_LINK_LIBRARY.md)
and [review evidence](../../review/universal-social-library/README.md) document
the usage, corrections, screenshots and exact commands.

- Five Jest suites /47 checks passed with `--detectOpenHandles`; final log:
  `/private/tmp/creatoros-social-library-backend-final-complete.log`.
- Ten combined Chromium journeys passed in `artifacts/harness/social-library/browser-handoff`;
  a final import replay with matching390/1440 editor captures passed in
  `paired-final`. Original captures use an untouched `68453a5` app copy.
- Corrected missing CSRF metadata, unsaved discoveries mislabeled as Saved,
  raw-versus-normalized creation URLs and link remembering changing empty icon
  inheritance and blocking publication. Independent `seo_review` source and
  paired visual acceptance completed with no remaining actionable findings.
- Build/runtime syntax256, changed browser syntax and inventory356 passed.
  The final focused cap/conflict replay checks refreshing an open editor after
  Settings removals; its saved-default suggestions are replaced rather than
  accumulated. Independent review accepted this narrow correction too.
  Forty simultaneous public GETs count correctly, HEAD does not count, and
  visitors load no private library asset/API. A100-request/concurrency10 warm
  HTTP probe is diagnostic, with variability under other local test load.

One intermediate combined run had two transient Settings assertions fail;
isolated11 and subsequent diagnostic combined46/47 passed. Logs are retained
without claiming an identified cause. Earlier browser fixture failures were
corrected label/edit locators and first-popup interception at context level.
Final destination requests are stubbed; no real third-party account is involved.

Next: review the local diff, then obtain separate authorization for publication
and staging traffic. `resource-staging.k6.js` was parsed, not run. Check one hot
page and many creators, counters, cold starts, unpublish races and distributions
before claiming10,000-user capacity. No production data/load, push or deployment.
