# Production domain and Instagram Unified Login

Request: migrate public origins to https://creatorstool.in, preserve old URLs/data,
implement the applicable Unified Login contract, complete connected automation/inbox
journeys and provide honest local/live evidence and App Review/operator handoff.

## Audit (2027-01-01)

- Existing Express/Mongoose/BullMQ, encrypted provider tokens, hashed single-use
  OAuth state, webhook aliases/signatures, guided workflows, conversation gates,
  STOP suppression, rate limits, reservations, DLQ and separate worker exist.
- Current login provider uses Instagram-only endpoints, scopes and60-day refresh.
  No configuration ID or system-user asset discovery. This is incompatible with
  the requested Unified Login setup. Existing legacy authorizations must survive.
- Branding/SEO/examples/MCP worker use previous domain. Public legal privacy/terms
  exist; contact/data-deletion and signed Meta lifecycle callbacks are absent.
- Unified Inbox is owner-scoped local records; it is not synchronized to AutoDM.
- Vercel environment values, Meta app settings/access and actual cloud database
  are not inspected. User reports configuration/verification, approval pending.
- Read-only HTTPS HEAD checks subsequently found apex redirects to www, including
  the webhook; www contact/deletion return404. See the rollout guide. No hosted
  success, credential audit or deployment claim.

## Persistent checklist

- [x] Canonical-origin code and gated redirects; old-host routes preserved locally
- [x] Unified authorization/config ID, code exchange, token inspection/asset discovery
- [x] Per-account legacy/unified dispatch, actual expiry, reconnect/health
- [x] Permission-specific activation/API gates and browser-bound OAuth state
- [x] Webhook aliases/raw HMAC/DB-free GET; bounded batches and MID status events
- [x] Durable queue retries/deduplication; API acceptance/read distinction
- [x] Local engine checks for eligible comments/DMs, keywords/emoji, windows and flows
- [x] Inbox persistence/isolation, reviewed manual replies, tags and handover
- [x] Public legal pages and signed, scoped deletion/deauthorization lifecycle
- [x] Domain/OAuth/webhook/engine/inbox/privacy integration tests
- [x] Desktop/mobile simulator browser journey, real Redis and separate worker
- [x] Independent source/security and settled visual review; build/syntax
- [x] App Review materials, exact configuration and rollout/rollback handoff
- [ ] Vercel canonical host switch, real environment/worker and hosted legal URLs
- [ ] Live authorized Meta journey (requires app roles/access and user participation)

## Verification and handoff

See [retained evidence](../../review/domain-instagram/README.md) and
[operator rollout instructions](../../INSTAGRAM_UNIFIED_ROLLOUT.md).
Independent review corrected deletion/reconnect races, active manual job cleanup,
stale OAuth upserts, preview claims, pending-authorization subject handling and
early MID read receipts. Both source and settled visual review accepted.

Two older browser assertions also fail unchanged main: private simulator function
assumed global after native navigation, and inbox error feedback expected in the
reader after optimistic selection changes. Trial assertion corrections exposed
additional stale expectations; they were reverted, not disabled. These failures
remain recorded separately. A legacy account fixture was missing its required
basic grant and now explicitly includes it; production gates were not weakened.

No production data/settings, deployment or secret rotations. PR publication is
authorized by the user. Local skills
and agent configs are excluded. Live callback subject mapping, Google login,
Meta access/approval, hosted capacity and backups remain release gates.

Official sources checked: Unified Login overview/authentication/get-started/
permissions/migration; Instagram webhook setup/fields/examples and private replies
at developers.facebook.com/documentation/instagram-platform/. Persist source
links and a concise feature-status matrix in the operator runbook. Do not deploy,
rotate credentials or publish/signal live sends without the necessary approval.
