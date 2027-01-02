# Creator Page profile consistency

The task covers Creator Pages profile visibility, the six-icon page budget,
compact identity, profile-first field order and safe retry/conflict handling.
Other sponsorship work in the shared checkout is outside this change and was
left untouched. Skills and local agent configuration remain excluded.

## Cause and reproduction

- The original name/username gap measured 13.4px: a 44px caret button shared the
  name row alone. Grouping name/username beside the caret reduces their gap to 2px
  while keeping the 44px target.
- The deployed public CSS/editor/enhancement assets matched the baseline checkout
  byte-for-byte in a read-only check. No private production page was accessed.
  The default resizing test passed, but a cosmetic filter targeting the existing
  `.author-socials` class hid every icon. That selector appears in the
  [EasyList/Fanboy source](https://github.com/easylist/easylist/blob/master/fanboy-addon/fanboy_social_general_hide.txt).
  The exact selector was simulated locally with stronger CSS precedence. New
  `resource-profile-links[data-profile-links]` markup identifies ordinary saved
  navigation anchors without generic social-widget classes. Icons stay inline;
  no third-party widgets, trackers or requests were added. Native user filter
  configuration was not inspected, so this is a reproduced mechanism rather
  than confirmation of a specific installed filter.
- A real database save followed by an aborted HTTP reply left the editor on the
  old version. Retry reproduced “Draft changed or unavailable”. The editor now
  checks the latest owned draft, recognizes committed matching data and merges
  independent changes through the same CAS queue. Same-field conflicts retain
  both versions for in-place review. Profile selection and content are atomic.

## Implemented contract

Profile and social controls precede title, introduction and content. Six unique
visible page destinations include a website; Settings 60 and Smart Bio 15 limits
remain separate. New/default page choices use six. Legacy larger choices are
retained, can shrink and can save unrelated edits; readers show six and publication
requires reducing the selection. Nothing silently deletes stored selections.

Lost acknowledgements and independent edits synchronize without a reload. Direct
Restore, including after reload, fetches latest and keeps independent remote
changes. Restore/Review/Keep-cloud share a busy guard. Device recovery retains its
base within the existing bounds and is not retired until replacement/ack succeeds.
Remote changes to displayed content invalidate the earlier publish review.
Owner, CSRF, account word allowances and publication approvals remain enforced.

## Verification

- 57 checks/six Jest suites passed: owner/latest-draft privacy, six/seven icon and
  website counting, legacy preservation, normalizer/pagination, atomic content/
  profiles and safe merges, shared library and existing descriptions/word budgets.
- Ten final profile-consistency journeys, three profile/header journeys and both
 48-template responsive loops passed together (`browser-final.log`). Template
 fixtures use the same SEO helpers as mounted rendering. Each service covers all
 48 templates at five widths, checking artwork, targets, exact links and overflow.
- Ten existing recovery journeys passed with the updated conflict paths in the
 19-case release run (`browser-recovery.log`). Four shared-library journeys passed
 separately (`browser-library.log`), including the updated six-link budget.
 Overall: 29 distinct browser journeys pass across the final groups. A final
 profile-spacing capture replay passed after adding separation between sections.
- Build/runtime syntax 259 and route inventory 360 passed in the shared checkout;
 changed standalone browser/pure JS syntax and scoped whitespace checks passed.
 Independent source findings corrected mixed-conflict restoration, legacy save
 alignment, direct recovery after reload and concurrent resolution actions.
 Independent paired visual review accepted the final captures.

Raw logs, screenshots and intentionally failing baseline runs remain under
`artifacts/harness/page-profile-consistency/`. The first Jest run exposed a test
fixture polluting the shared account's default-profile state; the test now uses a
separate synthetic account and all focused checks pass. No production limits were
relaxed. Physical Brave/Safari, installed extensions, real screen readers and
hosted concurrent editing remain unverified. No new push or deployment.

## Isolated PR verification

The requested PR was prepared from current main in a separate checkout, copying
only Creator Pages code/tests and matching documentation entries. Unrelated
sponsorship code and its shared-document entries were not included. The isolated
build passed with257 runtime files and359 route declarations. All57 focused
checks passed again. One first combined run had56/57 because the unchanged40-read
public-concurrency assertion returned a non200 response; that eight-test suite
passed alone and the full57 passed unchanged on repeat. Its initial failure and
rerun logs remain local; no production limits or test expectations were weakened.

The isolated browser groups also passed:25 core/template journeys and four
shared-library journeys on fresh fixtures, for29 total. All48 templates per
service were exercised.

## Paired captures

![Original editor and identity spacing](before-editor-1440.png)
![Profile controls first and compact identity](editor-1440.png)
![Original filter collision](before-filter-1440.png)
![Visible desktop preview icons](preview-1440.png)
![Visible mobile preview icons](preview-390.png)
![Published mobile six-icon header](public-390.png)
![Published desktop six-icon header](public-1366.png)

## Repeat

Build with `npm run build`; run the six focused Jest files listed in
`artifacts/harness/page-profile-consistency/jest.log`. In the isolated Playwright
fixture, run `page-profile-consistency.spec.js`, `creator-page-recovery.spec.js`,
`profile-header-disclosure.spec.js`, `profile-settings.spec.js` and
`template-layouts.spec.js`. Run `universal-social-library.spec.js` on a separate
fresh fixture. Set `MONGOMS_SYSTEM_BINARY` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to
installed binaries; never point these fixtures at a real user database.
