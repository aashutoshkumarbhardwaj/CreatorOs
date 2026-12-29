# MCP grouped account consent

The original consent rendered up to 27 flat choices. The replacement shows the
actual signed-in name, five groups, global/group selection, mixed states and
individual permissions. Optional ongoing access remains explicit; the grant and
consequential-action approval policies are unchanged.

## Visual evidence

- [Before: flat list](before-flat-list.png). The old MCP helper scrolled to the
  final checked permission. This is an original baseline capture, not a matching
  top-of-page comparison; it limits direct alignment.
- [After: desktop](after-desktop.png), [mobile](after-mobile.png),
  [dark mobile](after-mobile-dark.png),
  [expanded dark mobile](after-mobile-expanded-dark.png).

Fixture: Taylor Reed, creator@bio.test, Studio client requesting all 27 scopes,
nine selected after a deliberate partial-selection edit. Isolated MongoDB,
Chromium, default device scale, 1000 px viewport height and disabled screenshot
animations. Desktop is 1440 px, mobile 390 px. Full-page after captures show the
whole consent. Final artifacts live under `artifacts/harness/mcp-consent-handoff`;
the earlier eight-journey batch is `artifacts/harness/mcp-consent-reviewed`.

`consent_review` independently read the source and inspected the original plus
desktop/mobile/light/dark/expanded captures. It accepted the change after the
no-JavaScript selection counter was corrected. Floating tools are omitted only
on consent so they cannot obscure permission choices or actions.

## Reproduction and checks

Use the installed local MongoDB binary and Chromium via the environment variables
documented in `docs/TESTING.md`. The browser server creates disposable fixtures;
`TEST_CREATOROS_MCP=1` enables the isolated Google simulator.

```sh
npm test -- --runInBand --runTestsByPath tests/routes/mcp-consent.test.js tests/routes/mcp.test.js tests/routes/integrations-page.test.js
TEST_CREATOROS_MCP=1 npm run test:bio:e2e -- tests/e2e/mcp-consent.spec.js tests/e2e/mcp.spec.js tests/e2e/integrations-page.spec.js --trace=off
npm run build
node --check public/js/pages/mcp-consent.js
node scripts/harness/discover-routes.js --check
git diff --check
```

31 backend checks in three suites and eight combined browser journeys passed.
The final three consent journeys were repeated after clarifying shortened token
duration; these overlap the eight. Build checked 231 runtime files; the new
browser script, 321-route inventory and whitespace checks passed. Browser tests
cover seven widths from 320–1920 px, dark mode, keyboard/global/group/individual
selection, exact scope grants, optional refresh access, cancellation, no-JavaScript
submission and the existing Google-simulator/email/2FA/approval/revoke flows.

Local logs: `/private/tmp/creatoros-mcp-consent-jest-reviewed.log`,
`/private/tmp/creatoros-mcp-consent-browser-reviewed.log`,
`/private/tmp/creatoros-mcp-consent-handoff.log`,
`/private/tmp/creatoros-mcp-consent-build.log`.

No real Google, native-client or hosted verification was performed for this UI
change. No push/deployment. The earlier navigation-performance work remains
separate and uncommitted.
