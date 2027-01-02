# CreatorOS production domain and Instagram rollout

This is an implementation and release checklist, not a claim of Meta approval or
live message delivery. New work is isolated on `codex/production-domain-instagram`.
No production credentials, records, DNS, environment values or deployment were
changed during implementation.

## Observed infrastructure

Public HTTPS HEAD checks on 2027-01-01 returned:

| URL | Observed result |
| --- | --- |
| `https://creatorstool.in/` | Vercel308 → `https://www.creatorstool.in/` |
| `https://creatorstool.in/api/instagram/webhook` | Vercel308 → corresponding www path |
| `https://www.creatorstool.in/` |200 |
| `https://www.creatorstool.in/contact` |404 |
| `https://www.creatorstool.in/data-deletion` |404 |
| Previous Vercel host root |200 |

The user's supplied login URL identifies Meta app1173813631932510 and
configuration1163564473135588. Those IDs are public configuration, not secrets.
The Meta app secret, verify token and database are reported configured by the
owner; their actual Vercel values and Meta dashboard access levels are unverified.
GoDaddy registration and worker hosting are also unverified.

## Source contracts

Unified Login uses a Facebook Login for Business configuration, assigned
Instagram assets, a business-integration system-user token and Facebook Graph.
Token expiration follows inspected metadata; no Instagram60-day exchange is
applied. Legacy connections keep their adapter. Migration stages a replacement
after its API read/subscription, preserving the original until a signed event
arrives after staging. Missing existing grants prevent replacement.

Sources checked 2027-01-01:

- [Unified Login authentication](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication)
- [Configuration and onboarding](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)
- [Migration](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/migration)
- [Permissions](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions)
- [Webhook fields](https://developers.facebook.com/documentation/instagram-platform/webhooks/fields)
- [Webhook setup](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)
- [Private replies](https://developers.facebook.com/documentation/instagram-platform/private-replies)

The implementation keeps private replies separate from ordinary conversations:
one initial comment reply, eligible deadlines, and a subsequent inbound response
before follow-ups. Human handling uses the normal response window; no Human Agent
extension is used for automation. Reels, Live and optional APIs remain individually
gated until this app's access and signed events have been verified.

## Required environment configuration

Values must match on web and worker where indicated. Keep existing secrets and
encryption keys stable. Never paste secret values into issues, chat or recordings.

| Variable | Production value / requirement | Current knowledge |
| --- | --- | --- |
| `SITE_URL` | `https://creatorstool.in` | Manual verify/set |
| `APP_URL` | `https://creatorstool.in` | Manual verify/set; emails/tracking |
| `BASE_URL` | `https://creatorstool.in` | Manual verify/set; links/Stripe |
| `BIO_PUBLIC_ORIGIN` | `https://creatorstool.in` | Manual verify/set |
| `MCP_ORIGIN` | `https://creatorstool.in` if MCP enabled | Manual verify/set |
| `CORS_ALLOWED_ORIGINS` | Explicit browser origins only; include previous host only while actually needed | Unverified; no wildcard |
| `CANONICAL_HOST_REDIRECT_ENABLED` | `true` only after Vercel serves apex directly | Defaultfalse prevents redirect loop |
| `INSTAGRAM_LOGIN_MODE` | `unified` | New default; legacy mode explicit |
| `INSTAGRAM_APP_ID` | `1173813631932510` (Meta app) | Owner supplied public ID |
| `INSTAGRAM_APP_SECRET` | Existing Meta app secret | Owner reports set; not read |
| `INSTAGRAM_LOGIN_CONFIG_ID` | `1163564473135588` | Added to Production during follow-up audit; requires new deployment |
| `INSTAGRAM_OAUTH_REDIRECT_URI` | `https://creatorstool.in/api/instagram/oauth/callback` | Corrected in Production; redeployed runtime accepts the exact callback |
| `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` | Existing secret, unchanged | Owner reports set; not read |
| `DM_TOKEN_ENCRYPTION_KEY` | Stable32-byte standard Base64 key | Owner configured privately; runtime accepts format. Preserve existing dependencies; see production audit for storage inventory and confidentiality follow-up |
| `INSTAGRAM_APP_REVIEW_APPROVED` | `false` until Advanced Access/business checks and live tests complete | Owner says review pending |
| `INSTAGRAM_TEST_ACCOUNT_IDS` | Optional explicit authorized app-role professional IDs; same web/worker | Empty by default; does not grant access |
| `INSTAGRAM_REELS_VERIFIED`, `INSTAGRAM_LIVE_VERIFIED` | Enable individually after actual feature verification | Unverified |
| `INSTAGRAM_ATTACHMENTS_VERIFIED`, `INSTAGRAM_PROFILE_VERIFIED`, `INSTAGRAM_MODERATION_VERIFIED` | Enable only for proven app capabilities | Unverified |
| `INSTAGRAM_AI_INTENT_ENABLED` | Optional; configured AI provider and quota required | Unverified; not required for keyword flow |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Existing Google credentials | Unverified; keep secret unchanged |
| `GOOGLE_CALLBACK_URL` | `https://creatorstool.in/auth/google/callback` | Production saved separately from Preview; owner registered exact callback; actual Google login reached authenticated apex dashboard |
| `MONGODB_URI` | Existing MongoDB, shared by web/worker | Owner reports existing; not read |
| `REDIS_URI` or existing `REDIS_URL` | Durable TCP/TLS Redis accessible by web/worker | Must verify; REST-only Redis is insufficient for BullMQ |
| `JWT_SECRET`, `SESSION_SECRET` where used | Existing stable auth configuration | Unverified; do not rotate |
| `NODE_ENV` | `production` | Must verify |
| `SUPPORT_EMAIL` | Real monitored operator address | Must set; no invented contact address |
| `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Existing values if billing is enabled | Optional; callback registrations require review |

No cookie Domain is set: sessions are host-only, secure in production and OAuth
cookies are HttpOnly/Lax. Users sign in again on the new domain. Private responses
remain no-store; trusted canonical URLs do not derive from arbitrary Host headers.

Follow-up: the apex now serves Production directly. The owner chose to keep www
serving Production too, so leave the application redirect flagfalse. See the
[confirmed readiness incident](review/instagram-readiness/README.md) for the
missing-key blocker, field-specific validator and observed public responses.

## Meta dashboard values

- Application domain: `creatorstool.in`
- Website: `https://creatorstool.in`
- Facebook Login for Business configuration: `1163564473135588`, Instagram Login
  Compatible; select Instagram professional assets and system-user token type.
- Valid redirect URI: `https://creatorstool.in/api/instagram/oauth/callback`
- Primary webhook: `https://creatorstool.in/api/instagram/webhook`
- Compatible alias: `https://creatorstool.in/api/webhooks/instagram`
- Verify token: use the existing secret; no value is included here.
- Initial permissions: `instagram_basic`, `instagram_manage_messages`,
  `instagram_manage_comments`. Remove ads/publishing/insight permissions from the
  configuration unless a corresponding release actually implements them.
- Initial webhook fields: `messages`, `comments`, `messaging_postbacks`,
  `message_reactions`, `messaging_seen`. Add `live_comments` only after Live setup.
- Privacy: `https://creatorstool.in/privacy`
- Terms: `https://creatorstool.in/terms`
- Contact: `https://creatorstool.in/contact`
- Deauthorization callback: `https://creatorstool.in/api/instagram/deauthorize`
- Data deletion callback: `https://creatorstool.in/api/instagram/data-deletion`
- Deletion instructions: `https://creatorstool.in/data-deletion`

Lifecycle callbacks verify the signed request and only touch associated Instagram
data. Validate the callback subject against the real Unified authorization during
App Review testing; Meta app dashboard behavior is not inferred from mocked tokens.
Old legacy rows may contain the canonical Instagram ID in their app-scoped field.
The owner-only Check connection action reconciles it from a verified provider
profile; do that before enabling deletion callbacks for historical authorizations.
No migration guesses a tenant from a submitted ID or deletes whole CreatorOS accounts.

## Safe rollout order

1. Review the scoped changes, back up the existing configuration/data and retain
   the existing production deployment and webhook registration.
2. Configure the real support address, public origin variables, stable token key,
   configuration ID and separate Redis/Mongo-backed worker. The worker is a
   continuously running `npm run worker:dm` process; Vercel only enqueues durable
   jobs and awaits enqueue completion. No worker host was provisioned here.
3. In Vercel Domains, make `creatorstool.in` serve the project directly. Remove the
   observed apex→www redirect. Configure www→apex there, preserving query/path.
   Ensure provider callbacks on the canonical apex return directly without redirects.
   Keep the app redirect flagfalse until this is verified. Retain previous Vercel
   host routes and callback registrations through the migration.
4. After the implementation is approved for deployment, deploy a preview/test
   release first. Run `node scripts/checkInstagramDeployment.js` using the runtime
   environment without printing any secrets. Ensure indexes are created before
   enabling worker traffic (especially delivery/event/thread unique and TTL indexes).
5. Register Google and Meta exact apex callbacks, signed lifecycle URLs and the
   required fields. Verify the new Meta challenge in the dashboard before switching
   from the previously successful webhook. Keep old registration available for rollback.
6. Connect the owner's authorized professional account, accept the role invitation,
   and use only consenting app-role participants. An optional test-account allowlist
   enables restricted app testing while the general review gate staysfalse. It does
   not grant Meta permissions or make the service available to arbitrary creators.
7. Complete the live script below. Turn on verified feature flags only after each
   applicable result is captured. Request Advanced Access/business verification;
   do not set review-approvedtrue to conceal a missing approval.
8. Enable canonical redirect only once it cannot loop; monitor signed ingress,
   enqueue failures, token errors, unknown sends and DLQ. Expand gradually.

Rollback: restore the previous deployment and domain settings together; retain the
old webhook and encrypted legacy authorization while a migration is staged. Pause
new automation if a worker/provider check fails. Never resend an unknown delivery
blindly. Do not roll back by replacing encryption keys or deleting user records.

## App Review package

**Description:** CreatorOS lets professional Instagram creators deliver a requested
resource after an eligible comment or incoming message, manage opted-in follow-ups
and handle conversations in an account-scoped inbox.

| Permission | Demonstration / justification |
| --- | --- |
| `instagram_basic` | Discover selected professional accounts and select owned media; show real username/thumbnail |
| `instagram_manage_comments` | Receive a matching comment, inspect ownership and reply eligibility, optionally acknowledge publicly |
| `instagram_manage_messages` | Deliver the single requested private response, receive an inbound reply, and show reviewed manual replies/read events |

**Reviewer access:** create a dedicated CreatorOS reviewer account and provide its
credentials privately through Meta's review form. Supply an authorized professional
account with an accepted role invitation; do not invent account credentials or
business documents. Review permissions/assets before sharing. The public app still
requires Meta review and business verification for external client access.

**Recording / testing script:**

1. Show the public privacy/contact/deletion pages and canonical HTTPS URLs.
2. Sign into CreatorOS, open AutoDM and connect through the generated Meta dialog.
   Show asset selection, permission reasons, returned username and connection status.
3. Choose an owned post/Reel with a real thumbnail. Add two keywords including an
   emoji, select match behavior and edit the response. Preview the message, save
   draft, review the exact saved version and explicitly activate.
4. From a separate consenting authorized account, post a matching comment. Show
   the signed webhook, single matched execution and actual Instagram private reply.
   Repeat the event to demonstrate no duplicate send.
5. Reply from Instagram to open the normal conversation window. Show incoming and
   automated message history, exact manual-send review, handover and read receipt.
6. Send STOP and demonstrate suppression. Pause/edit/reapprove the rule; show stale
   approvals cannot reactivate changed content. Test an expired conversation.
7. Disconnect and reconnect; show token removed and rules paused. Exercise signed
   deauthorization and data deletion using the appropriate Meta test path. Verify
   scoped active-store deletion and the confirmation URL, preserving another tenant.
8. Show real analytics with API acceptance distinguished from delivery/read status.

Questionnaire guidance: describe actual Meta fields, encrypted active storage,
30-day inbox/event retention, owner isolation, user-requested automation, optional
AI processing only when enabled, queue/backup retention, disconnection and deletion.
Document any operator retention exceptions. Attach valid business verification
materials supplied by the owner only; do not claim certification or approval.

## Feature status and evidence

| Feature | Classification | Evidence / release condition |
| --- | --- | --- |
| New canonical defaults, SEO, explicit CORS and old-host routes | Implemented and locally tested | Domain/SEO tests; Vercel routing remains blocked below |
| Unified authorization, encrypted multi-account storage, exact grants/expiry | Implemented and locally tested | Provider/OAuth simulator tests; actual Meta consent/token remains unverified |
| Google state/callback host handling | Implemented and locally tested | Browser binding/canonical entry tests; real Google login not exercised |
| Legacy preservation and staged migration | Implemented and locally tested | Failed/missing grants, signed-event promotion and deletion race tests |
| Signed webhooks, durable batch enqueue and duplicate prevention | Implemented and locally tested | Exact challenges, HMAC, queue failures, Redis worker simulator |
| Eligible comment/DM/Story keyword flows, emoji and schedules | Implemented but awaiting Meta approval | Local engine/browser checks; actual permission/feature-specific live tests required |
| Inbox history, manual review, handover, tags and custom fields | Implemented and locally tested | Owner isolation, final-send gates, local worker and responsive browser checks |
| API acceptance and exact MID read receipts | Implemented and locally tested | Out-of-order receipt tests; simulator sends are not real Instagram delivery |
| Contact/privacy/terms/deletion pages and signed lifecycle processing | Implemented and locally tested | DB-free public pages; scoped deletion and active-job/reconnect races; live lifecycle subject must be verified |
| Vercel canonical host, hosted legal pages, actual environment and worker | Blocked | Current apex→www redirect, live404 pages; deployment/dashboard configuration untouched |
| Public access for non-role Instagram creators | Blocked | Meta Advanced Access/business verification pending per owner |
| Actual Instagram DM, lifecycle subject mapping and real Google journey | Blocked | Requires authorized hosted test release, account access and user participation |
| Follower-triggered unsolicited DMs, bulk scraping/window bypass | Not supported by Meta for this implementation | Not exposed; no Human Agent automation workaround |
| Confirmed message delivery without an applicable provider event | Blocked | Report unavailable, never infer from API acceptance or a read timestamp |
| 10,000-user capacity / backup erasure / native devices | Blocked | Requires separate authorized staging and operational evidence |

**Implemented and live-tested:** none of the new provider integration is classified
this way. Public read-only HEAD observations are infrastructure evidence only.
Asset publishing, ads, full-text encrypted-history search and expanded Human Agent
windows are not part of this release and request no extra permissions.

Implementation/testing results are recorded in
[the execution plan](execution-plans/active/production-domain-instagram.md) and
[review evidence](review/domain-instagram/README.md). Live Meta account messages, dashboard registration, cloud worker,
Vercel environment values, production migration, backup erasure and load/capacity
remain release gates until independently verified. Simulator acceptance is never
reported as actual Instagram delivery.

Deletion keeps an account-level lock through active-job waiting and scoped purge.
Do not clear a failed deletion lock blindly or allow reconnect to bypass it. Repair
the queue/worker dependency and retry the saved request; escalate a bounded scan
limit for an owner-reviewed operational cleanup. Keep older manual jobs until their
active execution settles; the deletion scan resolves their stored thread IDs too.
