# CreatorOS MCP delivery checklist

[Design and permissions](plan.md) · [Authentication](../docs/AUTH.md) · [Testing](../docs/TESTING.md)

## Local beta status · 2026-12-22

Checked items have a local implementation and focused evidence. Open items have additional acceptance work. See [the runbook](../docs/MCP.md) for the client matrix and provider boundaries.

- The official SDK and Chromium exercise the real browser and HTTP routes. Service tests use isolated MongoDB, synthetic owners and controlled provider adapters. Each catalog action has a service test. Native clients exercised the five-call publication workflow below.
- MCP decisions and retry keys live in dedicated grant-bound collections in `model/mcp.js`. This keeps browser assistant records and external grants separate. A single atomic claim precedes a fresh permission and target check. No external approval tool exists.
- Account deletion clears grant data. Cancellation withdraws pending reviews. Operations run inline. Approved calendar placements are calendar-only, with no external worker delivery. Long-running MCP jobs and live provider delivery remain outside the beta.
- Remaining gates include Claude renewal across processes, independent review, longer provider failure testing and verification against a hosted test origin. The local simulator was used by request. No deployment or real provider sends occurred.

## Fixture rules

Use isolated MongoDB, two synthetic owners, a contributor and two client registrations. Use a local OAuth test provider for automated checks. Keep real Google sign-in, public hosting, client connections to live data, external sends and paid provider usage outside local runs. Record client versions, transport, supported protocol revisions, fixture results and limitations.

## 1. Prove one private read

- [x] **01 · SDK compatibility** (small, no dependencies). In a disposable test adapter, verify the pinned SDK, license, CommonJS import, Zod refinements, Express 5 and the configured Node runtime. Run a Streamable HTTP round trip with the official SDK client on loopback. Measure cold start and ensure unrelated pages never import the SDK.
- [x] **02 · Catalog policy** (medium, after 01). Add a policy beside `services/assistantToolRegistry.js`. Classify all 43 internal tools and initially permit only `list_links` with `links:read`. Test that unknown tools, contributors, cross-owner IDs and extra fields fail. Test that new tools default to private.
- [x] **03 · Transport** (medium, after 02). Add a disabled-by-default `/mcp` mount and metadata endpoint in `index.js` and a dedicated router. Use a fixture grant only in the test harness. Exercise unauthenticated challenges, invalid origins, protocol negotiation, filtered discovery, a valid invocation and denied direct calls. Confirm existing webhook and CSRF tests pass.

**Checkpoint A** — the SDK client lists only the signed-in fixture owner's permitted links. No production route accepts a fixture grant.

## 2. Connect from Integrations

- [x] **04 · Authorization service** (medium, after 03). Select a maintained OAuth implementation after reviewing licensing, supported registration mechanisms and deployment needs. Configure issuer discovery, client registration policy, redirect checks, PKCE, resource audience and short-lived codes. Test metadata discovery and reject an unregistered callback, mismatched verifier, wrong resource or reused code.
- [x] **05 · Sign-in continuation** (medium, after 04). Update `routes/auth.js` and `controller/auth.js` to resume a bound consent transaction after sign-in. Browser-test existing session, email, Google success and cancellation with the local provider, two-factor completion, missing configuration and ordinary dashboard redirect. Reject expired or mismatched state.
- [x] **06 · Consent and grant lifecycle** (medium, after 05). Add consent UI, persisted grants, token verification and revocation. Test reduced scopes, denial, refresh rotation, logout policy, disabled accounts, revoked access, client isolation and token separation from the normal site.
- [x] **07 · Integrations UI** (medium, after 06). Activate the shared sidebar link. Build setup, connected, expired, denied and disconnected views with accessible controls for copy, check, review and revoke. Test keyboard use, dark mode, mobile navigation and the existing Coming Soon dialog.

**Checkpoint B** — a new client can connect and read on a fresh server, reconnect after a restart and lose access immediately on disconnect. Capture paired screenshots at 360, 390, 768, 1366, 1440 and 1920 px using [browser QA](../docs/harness/BROWSER_TESTING.md).

## 3. Edit safely and publish once

- [x] **08 · Link analytics and Bio read** (medium, after 07). Add `get_link_analytics` and `get_smart_bio` with separate scopes. Compare results with the real fixture pages. Test omitted scopes, private destinations, empty records and unavailable metrics.
- [x] **09 · Draft edits** (medium, after 08). Add link insertion and reordering with revision checks, preview, recovery and grant-specific idempotency. Verify a refresh persists a draft, the public profile stays unchanged, a repeat creates one block and a stale edit fails.
- [x] **10 · Approval storage** (medium, after 09). Extend `model/assistantExecution.js` and registry approval handling with grant and version binding. Test changed payload, wrong client, expired grant, revoked access, duplicate decision, concurrent approval and rejection. Existing assistant approvals must continue to work.
- [x] **11 · Creator review and status** (medium, after 10). Add browser review and grant-scoped operation status. Compare exact changes before publication. Ensure a caller cannot submit an approval over MCP. Publish a synthetic Bio once and confirm the public revision. Reject a second attempt.
- [x] **12 · Operational controls** (medium, after 11). Verify scoped quotas, redacted audit records, cancellation and feature switches. Simulate unavailable audit storage, worker downtime and a dropped response. Confirm no duplicate effects and no silent provider fallback.

**Checkpoint C** — run the full list → inspect → draft → approve or reject → verify → disconnect journey. Confirm the same journey fails safely for the wrong account or scope. Review the diff, activity log and unchanged public state after rejection.

## 4. Verify each client

Use authorized test accounts and a dedicated approved test origin where a client requires HTTPS. Each row requires a real session with synthetic data. A working SDK test alone does not qualify.

| Client | Setup to validate | Login and read | Draft and approval | Revoke and reconnect |
| --- | --- | --- | --- | --- |
| Codex CLI 0.177.4 | Native app-server OAuth | Passed | Passed | Renewed after restart, completed and disconnected |
| Claude Code 2.1.353 | Public registration with fixed callback, local model fixture | Passed | Passed | Initial disconnect passed. Tool discovery after renewal remains unreliable |
| Hermes Agent 1.0.6 | CLI OAuth and native manager, Python MCP 2.3.0 | Passed | Passed | Renewed after restart, completed and disconnected |
| Official SDK 1.32.3 | Streamable HTTP | Passed | Passed | Revoked, reconnected with reduced permissions, refresh replay denied |

- [ ] **13 · Client verification** (small per client, after 12). Record versions and exact setup commands, callback registration choice, consent screenshots, token renewal and failure behavior. Publish setup instructions only for passing combinations.
- [ ] **14 · Release review** (medium, after 13 for each advertised client). Run the focused MCP suites, existing assistant, authentication, CSRF, navigation, Inbox, Smart Bio and Creator Pages regressions, `npm run build` and `node scripts/harness/discover-routes.js --check`. Check middleware order, tenant isolation, request sizes, audit redaction and rollback with an independent reviewer. Record unresolved issues before enabling anything.

## 5. Expand by service

Start after checkpoint C. Implement each operation in the [coverage table](plan.md#coverage-after-the-first-release) as a separate change. Require a policy entry, validation, bounded result, ownership test, verified success and a denied case. For writes include replay, concurrent change and rollback or recovery tests.

- [x] **15 · Creator Pages and Vault** — first add atomic draft version checks to the shared page service. Verify an edited page requires a fresh publication preview. Test browser file handoff and private attachments separately.
- [x] **16 · Titli, QR and analytics** — verify alias conflicts, tracked links, QR decoding, protected redirects and bounded date ranges against measured fixtures.
- [x] **17 · CRM, sponsorship and tasks** — verify contact scope, distinct paid and estimated totals, private proposals and persisted follow-ups. Review financial effects separately.
- [x] **18 · Content OS and calendar** — verify draft changes, account timezone, schedule collision handling and provider-unavailable behavior.
- [x] **19 · Inbox and DM** — verify saved message filters and updates across refresh. Test changed workflow configuration, consent, provider limits and denied delivery with isolated fixtures.
- [x] **20 · Meetings, notifications and preferences** — verify availability, conflicts, scoped preferences, cancellation and invitation approval without sending real messages.

**Final checkpoint** — review each surface against the feature inventory. Record which operations are available, browser-only, blocked by providers or still pending. Retest the supported client matrix after protocol or authorization changes.
