# CreatorOS local engineering run

Scope includes an isolated real-DB instance, generated route inventory, measured customer journeys, evidence-backed fixes and a recoverable handoff. Use the [operating rules](../../harness/OPERATING_RULES.md) and [defect backlog](../../harness/defects.json).

The orchestrator owns backlog, product fixes, docs and checkpoint. The runtime agent owns lifecycle and fixture scripts. Browser QA owns exploration, captures, visual review and browser automation. Inventory owns route discovery and independent review. Reassign reviews to someone other than the developer. Track run results in [PROGRESS.md](../../../PROGRESS.md) and [quality score](../../QUALITY_SCORE.md).

The checkout supervisor completed the two-execution live continuation check
on 2026-12-17. Its controls and startup command are in the operating guide.

## Guided AutoDM

1. Separate browser simulation from persistent Instagram workflows and show real account and delivery state.
2. Guide creators through account, trigger, media, conditions, reply preview and versioned approval.
3. Exercise provider and AI doubles, MongoDB isolation, local Redis delays and mobile layouts. Keep live access gated as described in the [setup guide](../../DM_AUTOMATION_SETUP.md).
4. Exercise the opt-in conversation, button tracking, AI draft, consent list, follow checks and rejected or duplicate deliveries with synthetic recipients.
5. Compared signed-in Instagram setup, rule actions and plan descriptions in Brave. Implemented and locally exercised shared posts, mentions, exclusions, multi-step consent, cards, message buttons, conditional reminders, review queues, starter questions and menus. Keep marketing consent separate from resource delivery.
6. Next, independently review captures and verify the signed webhook, granted permissions and worker using authorized test accounts before any production launch.

## Creator dashboard

1. **Reach.** Compare link clicks, public page views, Smart Bio views and
   outbound clicks against the preceding 7 or 30 UTC days. Use retained visits,
   keep lifetime counters separate and suppress incomplete growth calculations.
2. **Automation and audience.** Show eligible enabled DM and comment rules,
   keyword previews, worker availability and confirmed sends for owned Instagram
   accounts. Report follower differences between dated snapshots independently.
3. **Next actions.** Link the cards, workspace counts and recent links to their
   detail screens. Keep invitations reachable and use an unavailable state for
   failed service reads. Keep guest contributor access separate.
4. **Verification.** Implemented and checked locally. Run the dashboard truth
   Playwright spec and dashboard helper integration suite. Review the captures
   listed in DASH-OVERVIEW-001 independently before rollout. Validate a hosted
   account with existing history and an authorized live worker separately.

## MCP beta

Use [the integration runbook](../../MCP.md) and [20-task checklist](../../../tasks/todo.md). Keep test and live provider evidence separate. The local service is in review. Codex and Hermes reconnected after restart and access expiry. Recheck Claude Code tool discovery after renewal on a persistent synthetic database. Review grant expiry, consent, redaction, operation races, provider failure recovery and the calendar-only exclusion before rollout.

## Shared navigation and Inbox

NAV-001 and INBOX-001 are ready for independent review. Compare the
sidebar captures at six widths and the empty and populated Inbox at 390
and 1440 px. See the [defect backlog](../../harness/defects.json) for paths.
The temporary Task Manager visibility change was reversed.
Review the updated sidebar labels, icons and Plan & Billing destination in
`artifacts/harness/screenshots/sidebar-labels/` alongside the navigation tests.

LOGIN-001 reproduced a shared MongoDB counter for general API calls and
sign-in. Separating the API key restored the combined browser workflow.
Review the regression in `tests/middleware/apiBudget.test.js` alongside
the existing threshold and window tests before closing the issue.

## Titli service creation

1. Trace the authenticated form and My Links handlers. Reproduce ignored aliases and campaign fields with an isolated HTML form test.
2. Share validation and persistence, then add short link and QR modes with optional tracking and a destination preview in the dashboard.
3. Exercise duplicates, protection, exports, redirect integrity and click totals. Compare screenshots at six widths.
4. Add optional keyword, number and emoji aliases. Check readable and percent-encoded sharing through the redirect, password and QR paths.
5. Blend a local photo into the QR pattern. Preserve the scanner markers and margin, check two image sizes and fall back to the standard code on failure. Check the downloaded PNG with a second reader.

Implementation and local checks are recorded in [progress](../../../PROGRESS.md). Independent review of TITLI-001 remains open.

## Creator Pages editor and shared templates

1. Capture the existing signed-in draft, file sharing and public resource journey.
2. Separate fields from content. Share the preview and public renderer, save rich marks and add selection actions and reversible assistant suggestions.
3. Adapt Smart Bio styles for Pages and add nine shared Signature templates. Keep generated portraits and example links confined to previews.
4. Verify both publishing paths, template contrast, redirects, social links and recovery on isolated fixtures. Check the paired evidence for PAGES-001.
5. Redesign the remaining 39 presets. Use the same artwork and examples in both editors and preserve IDs and existing creator content.
6. Check all 48 public templates in both services at 320, 390, 768, 1366 and 1920 px. Inspect the gallery and public screenshots for clipping and distortion.

Independent visual review and a configured AI provider check remain open.

## Creator Pages account selection and live preview

PAGES-001 covers account choices, typefaces and comparing templates with draft content. Run the Creator Pages route suite and the creator-pages and pages public template Playwright journeys. Review the accounts, phone preview and desktop captures in the paired screenshot folders before visual sign-off.

## Shared resource links

For PAGES-001, use the Playwright bio-server fixture with a local database, the Creator Pages tests and template-layouts journeys. Check 48 page templates at the five fixture widths with a visitor session. Inspect the author links, article and long action text. The unauthenticated route must return the latest publication, keep private drafts out of the response and count each GET once.

Local timing used the real Express test app with isolated MongoDB, a synthetic Aurora article with three social links, two actions, a heading and paragraphs. No CPU or network throttling was applied. A single keep-alive HTTP client timed full GET responses on loopback after ten warm-ups. In 100 samples the median fell from 1.71 to 1.25 ms, p95 from 2.88 to 1.67 ms, and p99 from 5.26 to 2.14 ms. Five fresh Brave contexts at 390 × 844 with the app already warm had a median load event of 31.4 ms and first contentful paint of 80 ms. The earlier median paint was 60 ms. Five samples are insufficient to establish a rendering speedup. Review the paired mobile and desktop captures and measure hosted visitor latency and paint before setting a production target.
