# Creator profile icons and description chevron

User reference: place small social glyphs in the row below name/username and
use a caret beside the name to expand/collapse the creator description. Preserve
the glass header, avatar, saved links and published snapshot boundary.

## Inspection and change

- The current checkout already includes the byline and caret, but icon targets
  are34px, preview/public have separate toggle code, and clicking the description
  itself unexpectedly collapses it. Duplicate code was initially suspected to
  run twice; the public template loads only its inline handler, so that suspicion
  was withdrawn and is not claimed as a reproduced defect.
- Use one small shared disclosure controller in both readers. Only the native
  caret button toggles; Enter/Space, aria-expanded and show/hide labels agree.
  Hide/disable the control when description text is absent, including live edits.
- Keep icon-only direct anchors under identity, with44px targets and compact
  spacing. Allow wrapping on very narrow screens or many selected profiles.
  Keep existing artwork/colors, selections, storage and publishing unchanged.
- Verify preview/public, description text selection, keyboard, clearing/restoring
  description, exact external destination, seven widths and reduced motion.
  Build, inspect captures and obtain independent source/visual review.

## Evidence

Implemented and independently reviewed.26 checks/two Jest suites and three
combined Chromium journeys passed. Seven public widths, exact destinations,
keyboard, live empty/restored descriptions,44px targets and reduced motion are
covered. Build256 and inventory358 passed. Initial captures during the reveal
were replaced by settled-opacity/text/caret captures; no runtime delay was added.
See [review evidence](../../review/profile-header-disclosure/README.md).

Isolated fixtures only; no customer data, push, deployment or external account.
Physical devices/screen readers and hosted behavior remain unverified. Next:
review the local diff before authorizing publication. Raw evidence is under
`artifacts/harness/profile-header/`; no owned persistent fixture was started.
