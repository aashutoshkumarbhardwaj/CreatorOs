# Profile icon row and description chevron

The user marked a horizontal social row below the creator name, with a caret
beside the name to show/hide the creator description. Glass artwork, identity,
saved links and publication snapshots are preserved.

## Actual browser captures

- [Original editor](before-editor.png): static generic toggle label and34px icon
  targets; the existing disclosure itself was not missing. The new acceptance
  test stopped at its expected explicit show-description label.
- [Final editor, expanded](editor-expanded.png).
- [Public phone, collapsed](public-collapsed-390.png) and
  [expanded](public-expanded-390.png).
- [Public desktop, expanded](public-expanded-1440.png).

These are real mounted pages on disposable MongoDB/Chromium149, with synthetic
Ashu/profile destinations and local artwork. The original editor is collapsed
and the final editor expanded, so this is a functional-state comparison rather
than a pixel-identical layout diff. No production data or account was used.

## Behavior and verification

The preview and public reader now share one1120-byte controller. Only the
native chevron button toggles the description; clicking/selecting description
text or a social link does not collapse it. Enter/Space, expanded state and
show/hide labels agree. Clearing the description hides/disables the control
and collapses the panel; restoring text exposes the control again. Social icons
remain visible and use their exact direct destinations.44px targets with6px gaps
fit five icons on the390px phone reference; narrower widths/many profiles wrap.

- 26 Jest checks across Creator Pages and shared-profile suites passed.
- Three Chromium journeys passed together: new header flow plus existing
  shared-profile and save-before-publish/failure regressions. Seven public widths
  span320–1920px, with keyboard, empty/restored description, exact popup URLs,
  no page overflow,44px targets and reduced-motion assertions.
- Initial expanded captures were taken during the220ms reveal and showed a blank
  area. This was not a runtime bug: final tests wait for actual text, opacity1
  and settled caret transform, then capture. The new images are readable; no
  fixed presentation timer or application-data delay was added.
- Build/runtime syntax256, new/changed browser JS syntax, route inventory358,
  documentation and whitespace checks passed. Asset versions change together.
- Independent `seo_review` source and final settled desktop/mobile visual review
  accepted with no remaining actionable findings.

An initial duplicate-handler suspicion was withdrawn: the old public route
loaded only its inline handler, while preview loaded its renderer handler.
Consolidation removes duplicate implementations, not a proven double invocation.

Reproduce with the installed local Chromium:

```sh
MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand \
  --runTestsByPath tests/routes/creatorPages.test.js \
  tests/routes/sharedProfileSettings.test.js
npx playwright test tests/e2e/profile-header-disclosure.spec.js \
  tests/e2e/profile-settings.spec.js --trace=off \
  --output=artifacts/harness/profile-header/release
npm run build
node scripts/harness/discover-routes.js --check
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` when required. Raw evidence/logs are under
`artifacts/harness/profile-header/` and `/private/tmp/creatoros-profile-header-*`.
Physical screen readers/devices, hosted caching and deployment remain unverified.
Work stays local on `codex/profile-header-disclosure`; no push or deployment.
