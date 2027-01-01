# Production domain and Instagram Unified Login evidence

This change is locally tested and independently reviewed. It is **not deployed or
live-tested against Meta**. The isolated worktree is
`/private/tmp/creatoros-domain-instagram`, branch `codex/production-domain-instagram`,
based on main `c25eb921`. Unrelated work in the original checkout was preserved.

## What changed

- Canonical runtime/SEO/MCP defaults use `https://creatorstool.in`; old public
  routes remain usable. www redirects are gated because the current Vercel
  apex→www setting must be removed first. OAuth entry switches to the configured
  callback host before issuing host-only state cookies.
- Default Unified Login uses the public configuration ID, Meta app credentials,
  Facebook Graph, assigned Instagram assets, inspected system-user grants/expiry
  and encrypted tokens. Existing accounts retain the legacy adapter. Migration
  stages a replacement and retains the original until signed ingress verifies it.
- Signed ingress preserves both aliases and exact DB-free GET challenges. Bounded
  batching awaits durable enqueue; duplicate jobs and delivery reservations remain.
  API-accepted sends are distinguished from MID-based read events; no delivery
  acknowledgement is invented. Optional schedules reuse approval and window gates.
- Real incoming/automated/manual history is encrypted and owner/account scoped.
  Manual replies require exact one-use review and explicit confirmation. Tags,
  custom fields and human handling are persisted. Existing read-only MCP inbox
  access returns authorized plaintext without exposing ciphertext or adding sends.
- Public contact/deletion instructions and signed lifecycle callbacks were added.
  Deletion locks authorization changes, waits for active jobs, purges scoped data,
  and redacts provider identities. Stale OAuth completion cannot recreate an
  existing deleted account. No production deletion was executed.

## Evidence and limitations

Jest commands use `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod`,
`npm test -- --runInBand --runTestsByPath ...`. **Final: 173 passed, one pre-existing skipped, 21 suites passed.** Final suite list:

```text
tests/services/instagramUnified.test.js
tests/services/instagramLoginProvider.test.js
tests/services/instagramAccountService.test.js
tests/routes/instagramUnifiedJourney.test.js
tests/routes/instagramOAuthCallback.test.js
tests/routes/googleOAuthState.test.js
tests/domainMigration.test.js
tests/routes/dmStudio.test.js
tests/dmIncomingAutomation.test.js
tests/dmQueueService.test.js
tests/dmQueueServiceTimeout.test.js
tests/routes/instagramWebhookVerification.test.js
tests/routes/instagramWebhookMount.test.js
tests/instagramWebhookController.test.js
tests/controllers/instagramWebhook.test.js
tests/routes/instagramDmTriggerIdor.test.js
tests/controllers/inbox.test.js
tests/routes/publicSeo.test.js
tests/utils/corsPolicy.test.js
tests/middleware/rateLimiters.test.js
tests/routes/mcp.test.js
```

The rate-limiter suite has one existing conditional `APP_MODULE` skip; no new
test was disabled. Results and final command summaries are in `results.txt`.
Full raw local logs remain under `/private/tmp/domain-instagram-*.log`.

New browser command:

```sh
TEST_INSTAGRAM_UNIFIED=1 MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod \
  npx playwright test tests/e2e/instagram-unified.spec.js --trace=off
```

Use an installed Chromium via `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if necessary.
Fixtures use a disposable MongoDB, private ephemeral Redis and a separate BullMQ
worker process. Meta code/token/asset/media/send responses are simulated. External
browser HTTPS is blocked. The test inspects the generated Facebook URL and performs
the local callback; it does not claim that Meta's hosted authorization UI passed.

**Final browser results:** two new journeys plus three existing targeted AutoDM
journeys passed in separate fixture groups. Build/syntax268, route inventory370
and whitespace checks passed. There is no configured standalone linter.

The two new journeys cover login, browser-bound OAuth/configuration, owned Reel
selection, keyword/emoji/schedule, draft/review/activate, signed comment→worker,
duplicate ingress, inbox synchronization, manual approval, actual MID read event,
tags/custom fields, reconnect, public legal pages and both webhook aliases.
Inbox layouts are checked at320/390/768/1440px; captures wait for the mobile drawer
to be hidden without adding any app delay. A temporary transition capture was
replaced with settled evidence.

Existing browser group (`inbox`, `autodm-reference`, `dm-automation`) initially
returned two passes/three failures. Clean main independently reproduced two of
those failures: simulator private-global assertion and optimistic inbox feedback
target. A valid legacy fixture needed the basic permission after stricter grants;
that correction restores the reference workflow. Final targeted reference and
connected-wizard results are in `results.txt`. Two older baseline failures remain;
the broad browser suite is not reported as passing.

Intermediate issues found/fixed include short-text encryption envelope support,
startup middleware import ordering, missing test account projection, separate
bounded workspace/provider rate budgets, pending preview concurrency, early read
receipts, pending-only lifecycle subjects, deletion/reconnect locks and stale
authorization completion. Earlier failed logs/artifacts are retained locally.

Independent `instagram_security_review` and final `seo_review` source reviews
identified the concurrency issues; `seo_review` accepted the corrected source and
actual settled screenshots. Live Meta subject mapping, physical devices, cloud
worker/Redis, environment values, backup erasure and load/capacity are unverified.
No 10,000-user or production-ready claim is made.

PR1660 conflict resolution: merged main `87c6b1d` (compact social icons), retaining
both progress/quality entries and all32 unique defect records from both parents.
No source conflict required manual changes. The incoming compact profile source
is unchanged from main. After resolution, the production build/syntax268, route
inventory370, JSON/record preservation and whitespace checks pass;29 focused tests
across domain, Unified Login and inbox/lifecycle suites pass. Local skills/configs
remain excluded. Logs: `/private/tmp/domain-instagram-merge-{build,tests}.log`.

## Screenshots

All names, messages and account IDs below are synthetic.

![Desktop Instagram inbox](inbox-1440.png)

![Mobile Instagram inbox](inbox-390.png)

![Public deletion instructions](data-deletion-390.png)

## Release handoff

Read [the configuration and App Review package](../../INSTAGRAM_UNIFIED_ROLLOUT.md)
for exact environment names, callback URLs, verified-vs-reported infrastructure,
permission reasons, review recording script, rollout and rollback. Production
currently redirects apex→www and serves404 for the new contact/deletion pages.
Fix Vercel routing before enabling the app redirect flag; preserve the currently
working webhook until the new canonical endpoint verifies. Keep encryption keys
stable and general App Review approval false until actually granted.

Changed source paths are listed in [changed-files.txt](changed-files.txt).
