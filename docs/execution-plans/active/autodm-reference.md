# AutoDM reference refresh

The current mounted AutoDM overview uses heavy boxes and fragmented action groups.
The supplied reference calls for a warm, compact dashboard with three summaries,
clear sections and a table. Use firmer corners (6–8 px) as requested.

## Contract and steps

1. Preserve the existing guided editor, connected-account controls, templates,
   triage, chat tools, audience export, simulator and versioned approval flow.
2. Render three recorded all-time summaries and seven-day UTC sparklines. Never
   invent growth, follower attribution, CTR, account health or worker availability.
3. Add a compact semantic table with keywords, observed follows, runs, clicks,
   status and explicit editing/review controls. Inactive switches open review;
   only the existing approval can activate. Pause retains the version check.
4. Keep search/account/status/sort, CSV and pagination. Add a comment-reply view
   that filters saved public replies without changing the stored rules.
5. Verify empty/loading/error and retry, keyboard focus, real persistence, review
   boundaries, seven widths plus 320 px, dark contrast and mobile navigation.

## Baseline

Both original AutoDM browser journeys passed before editing. Paired overview
captures: `artifacts/harness/autodm-before-overview/{desktop,mobile}.png`.
Fixture: disposable local MongoDB, synthetic creators and Chromium; no real Meta
delivery or paid AI calls. Baseline log: `/private/tmp/creatoros-autodm-before.log`.

## Acceptance and handoff

- Implemented the scoped warm overview, firmer 6–8 px corners, three summary
  cards, actual seven-day line trends, connected-account badge, searchable table,
  keyword chips, observed follows/runs/clicks, reviewed switches, comment-reply
  filter, AI brief entry, safety/account view and loading/error retry states.
- Preserved all existing editor steps, additional tools, filtering, pagination,
  CSV, account operations and server-side approval/delivery boundaries.
- Initial browser runs caught duplicate retry IDs, lost focus after disabling a
  mutation control, hidden delete access, a test assuming no other creator drafts,
  and a transient dark-theme contrast failure. Independent review additionally
  found shrinking navigation labels, undersized switch targets, removed mobile
  table headers and a misleading email-gate label. These were corrected and
  regression assertions added. Mobile drawer closure uses its existing Escape
  behavior; the toggle sits behind the open drawer.
- Existing approval/ownership/opt-out/delivery regressions: **51 tests passed in
  four Jest suites**. Final Chromium run: **four journeys passed (20.4 s)**,
  covering creation/editing, persisted pause, exact review boundary, filter/CSV,
  templates/tools/audience, simulator, loading/error retry, seven widths from
  320–1920 px, mobile navigation, table headers, touch targets and dark contrast.
  Build passed with 230 runtime syntax checks; inventory remains 321 declarations.
  Independent source and final visual review accepted by `autodm_review` with no
  remaining actionable findings. No live Meta/AI calls or deployment performed.

Final artifacts: `artifacts/harness/autodm-complete`. Logs:
`/private/tmp/creatoros-autodm-{complete,jest,build,routes}.log`.
Shareable screenshots and fixture caveats: [review evidence](../../review/autodm-overview/README.md).

Reproduce using the installed local mongod and Chromium configuration:

```sh
npm run test:bio:e2e -- tests/e2e/dm-automation.spec.js tests/e2e/autodm-reference.spec.js
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/routes/dmStudio.test.js tests/dmIncomingAutomation.test.js tests/dmDeliveryService.test.js tests/routes/instagramDmTriggerIdor.test.js
npm run build
node scripts/harness/discover-routes.js --check
```
