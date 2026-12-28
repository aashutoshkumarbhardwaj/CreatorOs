# MCP consent: five clear permission groups

## Problem and acceptance

The mounted MCP browser consent presents up to 27 flat permissions. The signed-in identity scrolls away and there is no group or global selection. Keep the real signed-in name at the top, render exactly five understandable groups, support selecting all requested permissions or individual groups, and retain individual permission review. Match CreatorOS styling with a familiar account-consent hierarchy, without implying Google or client verification.

## Implementation slices

1. Define five presentation groups covering the existing permission catalog exactly once. Filter to the actual requested scopes; do not change protocol scopes or grant policy.
2. Render an escaped account/client identity, grouped native checkbox disclosures, global and group selection enhancements, exact counts and explicit ongoing-access duration. Keep a usable no-JavaScript form.
3. Verify real browser Google-simulator/email/2FA flows, subset grants, cancellation, offline access, keyboard and responsive/dark states. Re-run existing MCP authorization/approval tests and Integrations regressions.
4. Obtain independent source and paired visual review, correct findings, and record evidence and limits.

## Contracts and isolation

Preserve CSRF, current-account binding, browser flow, requested-scope intersection, single-use requests/codes, token expiry, revocation and separate consequential-action approvals. No silent additional read or offline permission. Only isolated local MongoDB and the authorized Google simulator; no external agents/providers or deployment.

## Baseline and status

- Baseline: all four existing MCP Chromium journeys passed (20.8 s). Flat 27-scope capture: `artifacts/harness/mcp-consent-before/mcp-email-login-tool-disco-b3319-approval-and-token-rotation/consent-27.png`. This capture is scrolled to the last selected checkbox by the existing helper; do not treat it as a top-of-page comparison.
- Complete: five groups partition all 27 permissions exactly once; only requested leaf scopes appear. Global and group selection have native mixed states, exact selection counts and explicit optional ongoing access. Current name/email and escaped client identity precede the permission choices. Only the existing `links:read` default is preselected.
- Complete: floating tools are suppressed only during consent. The static no-JavaScript count describes requested permissions; native disclosures and submission work without enhancement. Empty/ongoing-only selections cannot authorize workspace access. No changes to the consent POST or operation approval policy.
- Verification: 31 tests across `tests/routes/mcp-consent.test.js`, `tests/routes/mcp.test.js` and `tests/routes/integrations-page.test.js` passed, including final repeated run (9.35 s). Eight combined Chromium journeys passed after review fixes (28.0 s); final three consent journeys repeated successfully (15.7 s) after duration-copy clarification. Counts overlap. Existing Google-simulator/email/2FA, scoped discovery, public-change reviews, revoke and rotation remain covered.
- Build: 231 runtime files syntax-checked; new public browser script separately checked. Refreshed 321-declaration route inventory and whitespace checks passed. Browser coverage includes seven widths (320, 360, 390, 768, 1366, 1440, 1920), dark mode, keyboard mixed selection, exact token scope subset and no-JavaScript submission.
- Independent `consent_review` inspected source plus actual desktop/mobile/light/dark/expanded captures. Fixed its stale fallback count finding and removed obstructing floating tools. Final acceptance: no actionable source or visual findings. [Durable captures and commands](../../review/mcp-consent/README.md).

## Handoff

Local work is ready for review. No push or deployment performed. The authorized Google simulator is synthetic; live Google, native clients, physical devices and hosted behavior were not retested. Preserve the separate uncommitted workspace-navigation performance changes. Next: review locally, then verify an explicitly authorized deployment and real sign-in configuration separately.
