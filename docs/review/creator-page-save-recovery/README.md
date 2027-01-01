# Creator Page save recovery and paged readers

Synthetic records only; real Express/Mongoose in disposable MongoDB8.2 and
Chromium149. Fonts are stubbed for reproducibility. No live user records,
credentials, external AI generation or public deployment were used.

## Reproduction and fix

The original503 response with a string error produced the reported generic
“Could not save” message. Reloading before 800ms lost the pending title. Both
browser regressions failed before implementation. Inspection also found a
second enhancement PATCH path without draftVersion and no recovery storage.
That writer is removed; publishing still goes through the revisioned save queue.

58 checks across six Jest suites passed (`jest-final.log`). They cover owner/CSRF/
versions,100/101 and500/501 body boundaries, forged request plan flags, downgrade/
legacy preservation, paid AI prompts and over-limit output before creation,
description limits, social-library behavior, marks/list/table pagination and AI
regressions. The AI generation fixture uses a separate account so it does not
consume an existing quota test's allowance.

Ten final recovery Chromium journeys passed (`browser-accepted-recovery.log`):
failed saves retain title/introduction/profile/website/theme/body; refresh before
debounce; no-lock repeated recovery; replacement-storage failure plus cloud503;
conflict restore/keep-cloud; cloned-opener tabs; late acknowledgement; sign-in HTML
and unavailable storage; preview/public pagination with keyboard, exact hrefs,
320/390/768/1440 widths, no extra data fetch, delayed/missing pager script and
JavaScript-disabled reading. Three profile/header journeys also passed together
in `browser-source-fix.log`; these retain publish confirmation, failed-save
blocking, inherited social icons and seven-width profile checks.

All four shared-library journeys also passed on a fresh isolated fixture
(`browser-library-isolated.log`), including link-only Bio publishing. That gives
17 distinct browser journeys passing across the final isolated groups.

An earlier combined run passed 15 checks but the final Bio-library check received
a non-profile Settings API response; its cause was not established by that
assertion. A separate earlier combined run had the expected obsolete free 500-word
assertion, corrected to 100 without relaxing the limit. Keep raw logs under
`artifacts/harness/page-recovery/`; do not describe those runs as all passing.

Build, runtime syntax 257, changed standalone browser syntax and route inventory 358
are checked. Source review corrected cloned-tab keys, keep-cloud continuation,
long-list semantics, original-copy retention and retired-copy history. Independent
paired visual review accepted error actions, conflict choices and readable
mobile/desktop pagination. A transient mid-resize mobile screenshot was replaced
with a settled, sidebar-hidden capture; no app delay was added.

## Paired visual evidence

Original error:

![Generic save failure](before-error-desktop.png)

Actionable error and device/cloud distinction:

![Desktop recovery](error-desktop.png)
![Mobile recovery](error-mobile.png)

Conflict review and reader pages:

![Cloud/local choice](conflict-desktop.png)
![Mobile page3](reader-mobile.png)
![Desktop page3](reader-desktop.png)

## Reproduce

Use the installed mongod and Chromium with the standard isolated fixture:

```sh
MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand --runTestsByPath tests/creatorPagePagination.test.js tests/routes/creatorPages.test.js tests/routes/sharedProfileSettings.test.js tests/routes/creatorPagesReaderSocials.test.js tests/routes/universalSocialLibrary.test.js tests/aiAssistant.test.js
npm run build
PLAYWRIGHT_CHROMIUM_EXECUTABLE='<installed Chromium executable>' npx playwright test tests/e2e/creator-page-recovery.spec.js tests/e2e/profile-settings.spec.js tests/e2e/profile-header-disclosure.spec.js --trace=off
```

Run the shared-library browser group separately on its fresh fixture. Do not run
multiple Playwright jobs against the same 3087 port. No production limit changes.
Hosted Mongo durability/backups, billing-provider verification, physical devices
and real screen readers remain outside these checks. Recovery is bounded device
storage, not a guarantee when browser storage is denied or removed. See
[operations](../../CREATOR_PAGE_RECOVERY.md).
