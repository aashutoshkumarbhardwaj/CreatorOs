# AutoDM overview evidence

Synthetic creator/account and disposable MongoDB; no real Instagram or paid AI
calls. These captures show interface structure, not production results.

- [Original desktop](before-desktop.png): two legacy fixture rules, 1440 × 910.
- [Updated desktop](after-desktop.png): five additional synthetic draft rules,
  searched by their Reference prefix, 1440 × 950 viewport with full-page capture.
- [Updated mobile](after-mobile.png): same five drafts at 390 px.
- [Updated dark](after-dark.png): all fixture rules after pausing the legacy Studio
  rule; 1440 px. All-time sent count comes from 18 seeded delivery records.

Fixture contents/heights differ, so these are design evidence rather than a
pixel-difference baseline. The full ignored artifact sets include 320, 360, 768,
1366 and 1920 px, disconnected/loading/error states and the guided editor.

Final browser command: `npm run test:bio:e2e -- tests/e2e/dm-automation.spec.js tests/e2e/autodm-reference.spec.js`.
Four Chromium journeys passed. Approval, owner isolation, opt-out and delivery
regressions passed 51 checks across four Jest suites. Build passed with 230
runtime syntax checks; route inventory remains 321 declarations. See the
[execution plan](../../execution-plans/active/autodm-reference.md) for scope,
review findings, reproduction and remaining live-provider limits.
