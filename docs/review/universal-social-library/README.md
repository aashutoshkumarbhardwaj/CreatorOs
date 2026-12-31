# Universal social-link library verification

Local branch `codex/universal-social-library`, starting from `68453a5`. The
implementation changes private reuse/selection, preserving public snapshot and
publishing boundaries. No push, deployment or production data was used.

## Before and after

| Editor width | Original app | Final app |
| --- | --- | --- |
| 1440 px | [Before](before-1440.png) | [After](after-1440.png) |
| 390 px | [Before](before-390.png) | [After](after-390.png) |

The baseline uses an untouched Git archive, the real mounted handlers, isolated
MongoDB and synthetic block-only Bio links. The old library stays empty and the
Creator Page shows no icons; the explicit import action did not exist. Final
captures recover the same three URLs and select them on the page. Both use
Chromium149 at matching widths/1000px height. The final mobile editor capture
also exercises its current responsive layout; no phone frame or image mock was
substituted for the live DOM.
The original account panel is expanded; the final capture follows reload with
its summary collapsed and showing three selected links. Compare data/control
availability rather than treating these as a pixel-identical state comparison.

Additional actual captures: [desktop picker](import-desktop.png),
[mobile picker](import-mobile.png), [dark picker](import-dark.png),
[source failure](import-error.png), [public mobile icons](public-390.png).
Only synthetic names, accounts and destinations appear. Private authentication
state, raw visitor data and provider credentials are excluded.

## Verification

- **47 checks/five Jest suites passed**, including configured and legacy sources,
  structured Bio/Page links, foreign-owner isolation, malformed source/cursor,
  CSRF, revision conflict, deliberate removals, paging, exact query/fragment
  destinations, link-only publishing and normalized creation URLs. Existing
  shared-profile, content/brand, social-layout and Smart Bio publishing suites
  are included. The final run used open-handle diagnostics and exited normally.
- **Ten functional Chromium journeys passed together**: four new library flows,
  two Settings/publish-confirmation flows and four Bio profile/template flows.
  The normalized-creation fix then passed the final backend regression; the real
  cross-editor import journey was replayed once for matching final captures.
  A final focused cap/conflict replay also verifies that an already-open editor
  replaces stale suggestions after Settings removes a link; using saved defaults
  cannot restore removed URLs from the old in-memory list.
- Actual new-URL imports trigger a protected library PUT in Pages, Bio and My
  Links. Tests also cover discover→Saved without applying, 15-link selection cap,
  concurrent Settings mutation and reviewed retry, pending failure/Retry,
  Escape/focus return, narrow layouts at320/390/768/1440, dark/reduced motion,
  exact popup destinations and unchanged public snapshots after Settings edits.
  Final popup requests are intercepted at browser-context level, so destination
  correctness does not depend on a live social provider's redirects.
- Forty simultaneous visitor GETs return the same published snapshot and exact
  final view count; HEAD does not increment. The test verifies no private-library
  lookup and no private picker asset in the public response. Icons remain inline
  SVG/direct anchors below the creator name and username.
- Build/runtime syntax256, changed browser-file syntax, inventory356, relative
  documentation links, JSON and whitespace checks passed. The independent
  reviewer accepted source and paired visual corrections.

Intermediate failures are retained in local logs: the first new journeys needed
proper label/edit locators and context-level popup interception. Review found
missing CSRF metadata, unsaved candidates in Saved, raw URL normalization and a
publication feedback loop; these were fixed and covered by regression tests.
One combined run had two transient Settings assertions fail; isolated11 checks
and final combined46/47 diagnostics passed. No root cause is claimed for that
intermediate run. Watch the saved logs if the issue recurs; do not call it a
verified production defect or hide it as a permanent success.

## Commands

```sh
MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand \
  --detectOpenHandles --runTestsByPath \
  tests/routes/universalSocialLibrary.test.js \
  tests/routes/sharedProfileSettings.test.js \
  tests/routes/contentBrandProfiles.test.js \
  tests/routes/smartBioSocialsLayout.test.js \
  tests/routes/smartBio2.test.js

npx playwright test tests/e2e/universal-social-library.spec.js \
  tests/e2e/profile-settings.spec.js tests/e2e/bio-profile-consistency.spec.js \
  --trace=off --output=artifacts/harness/social-library/browser-handoff

npm run build
node scripts/harness/discover-routes.js --check
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to the installed local test browser when
required. The browser server always provisions disposable MongoDB and fictional
accounts. Raw outputs are under `artifacts/harness/social-library/`. Final logs:
`/private/tmp/creatoros-social-library-backend-final-complete.log`,
`browser-handoff.log`, `paired-final.log`, `fresh-defaults-verified.log` and
`build-final-verified.log` with the same
`creatoros-social-library-` prefix.

## Performance and capacity limits

The public-reader code/stylesheet is unchanged. The new picker is private only
(about8KB JS and3.2KB CSS uncompressed), loads no framework or per-icon images,
and performs source requests only after explicit interaction. Public profile
clicks need no application redirect or Settings lookup.

A warm one-page HTTP probe made100 requests at concurrency10, using Chromium's
APIRequestContext, real Express/MongoDB8.2, Node25 and no Redis or throttling.
The final handoff run measured p50 **14.38ms**, p95 **23.52ms**, p99 **25.85ms**.
Earlier runs during other local checks measured p95 **100.22–142.23ms**. Those
conditions are not controlled enough for an improvement claim or a hosted SLO.
All responses retained the expected reader without private library assets.

This does **not** certify10,000 concurrent users, actual browser asset rendering,
native app opening, physical screen readers/devices or a third-party site's
availability. Existing atomic per-view writes can contend on one popular page.
The [operations guide](../../SHARED_LINK_LIBRARY.md) defines separate hot-page
and many-creator staging tests, monitoring, stop criteria and authorization.
`resource-staging.k6.js` was parsed, not executed. No load against production or
new infrastructure was created.

## Independent review

`seo_review` reviewed ownership, CSRF, revisions, source filtering/paging,
failure/race behavior, normalized extraction, current-draft selection and public
snapshots, then inspected desktop/mobile/before/after/dark/public icon captures.
The final validated-destination correction and its creation/publishing regression
were accepted with no remaining actionable source findings. Hosted capacity and
the intermediate test-run variability remain explicitly outside that acceptance.
