# DM Automation provider setup

This integration uses the official **Instagram API with Instagram Login**. It
does not use Facebook Login or the legacy Messenger send endpoint for Instagram.
The provider API version is kept in `services/instagramLoginProvider.js` and is
currently `v27.0`. Meta's current Instagram Login documentation describes the
Instagram app ID, required scopes, one-hour single-use code, 60-day token,
refresh constraints and account ID fields: [Business Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login), [Get Started](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started).

## Instagram development setup

1. Create/configure a Meta app with the Instagram product and Instagram Business
   Login enabled. Add the exact OAuth redirect URI
   `https://officialcreatoros.vercel.app/api/instagram/oauth/callback` (and the
   corresponding localhost callback for development).
2. Request `instagram_business_basic`,
   `instagram_business_manage_messages`, and
   `instagram_business_manage_comments`. Comment replies and ordinary DMs are
   distinct capabilities. Use a Business or Creator professional account.
3. Put the app ID and app secret into the deployment's secret manager as
   `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET`. Set the redirect URI in
   `INSTAGRAM_OAUTH_REDIRECT_URI`. Never put app secrets or access tokens in
   source control or browser code.
4. Generate a 32-byte base64 encryption key and configure it as
   `DM_TOKEN_ENCRYPTION_KEY`. Preserve it across restarts and backups. A rotation
   requires a deliberate data-key migration; replacing it makes stored tokens
   unreadable.
5. Set a random `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`. In Meta Webhooks configure
   object `instagram`, callback
   `https://officialcreatoros.vercel.app/api/instagram/webhook`, this verify
   token, and the fields `messages`, `messaging_postbacks`, and `comments`.
   Configure the app webhook subscription as well as the per-account
   subscription performed after OAuth. Register the app's webhook callback
   over HTTPS. Webhook requests are verified against the raw body using
   `INSTAGRAM_APP_SECRET`.
6. Add an authorized test account as an app role while the app is in development
   mode. For external creators, move the app to Live, complete Business
   Verification as required, request Advanced Access/App Review for the listed
   permissions, and test with an account outside app roles before advertising
   availability.

OAuth account identity and encrypted-token persistence are implemented. The
provider stores only the scopes actually returned in Meta's code exchange.
The current official response is a one-item `data` array; this implementation
normalizes that response shape. A connected identity or successful webhook
subscription is not proof of App Review/Advanced Access or live message delivery.

## DM policy boundaries

- Incoming-message replies are accepted only inside the standard 24-hour
  user-initiated window in the current worker path.
- Comment private replies are a separate operation: at most one private reply
  within seven days of the eligible comment. A recipient response is required
  before ordinary follow-up messaging; then the normal messaging policy applies.
- A local browser simulation is not a provider test and never sends messages.
- No bulk unsolicited messaging, unofficial browser automation, or session
  cookie use is supported.

## Local development and worker

From the repo root, configure `.env.local`, then run the app and worker in
separate terminals:

```sh
npm run dev
npm run worker:dm
```

For the existing local Compose stack:

```sh
docker compose -f docker-compose.dev.yml up --build mongodb redis web dm-worker
```

The worker is a dedicated process, with graceful shutdown, Redis heartbeat
(`creatoros:dm-worker:heartbeat`, 30-second TTL), global/per-account throttles,
BullMQ retries and a dead-letter queue. Its authenticated health endpoint is
`GET /api/instagram/worker-health`; delivery records and actual event counts are
available at `GET /api/instagram/deliveries` and
`GET /api/instagram/automation-analytics`. Redis does not need to be configured
in a Vercel web instance to run a worker there; production should run the
independent worker on a continuously running host, wired to the same Redis and
MongoDB. This code does not provision or deploy that host.

## Controlled webhook load test

Install Grafana k6 separately (the script is not part of the app runtime). On a
local/test environment with MongoDB, Redis, web app and worker running, set an
isolated test app secret and run:

```sh
DM_WEBHOOK_URL=http://127.0.0.1:3000/api/instagram/webhook \
DM_WEBHOOK_APP_SECRET="$INSTAGRAM_APP_SECRET" \
DM_LOAD_EVENTS=10000 DM_LOAD_VUS=50 DM_LOAD_ACCOUNTS=100 k6 run load-tests/dm-webhook.js
```

Use `DM_LOAD_ACCOUNTS=1000` to spread synthetic events across a larger account
ID set, `DM_LOAD_EVENTS=100000` for the larger controlled run, and
`DM_LOAD_DUPLICATE_EVERY=2` to replay each synthetic event once. Set a unique
`DM_LOAD_RUN_ID` per run. The generated events target unconnected synthetic
account, so the worker skips them and no social messages are sent. The script
records webhook latency and accepted/error rates; inspect Redis queue depth and
worker memory/CPU separately. These runs have not been executed in this
workspace because Redis and k6 are not configured. Do not point this script at
production or real provider accounts.

## Current runtime limits

The dedicated worker architecture is implemented but not hosted, supervised,
or load-measured. Queue recovery and retry semantics still need a production
Redis/worker failure drill and delivery reconciliation for ambiguous provider
responses. Do not enable automation for external users until App Review,
Advanced Access, an authorized test account, a production worker/Redis and live
delivery verification are complete. Local disconnection deletes the stored
token; users must also remove CreatorOS access in Instagram's authorized-app
settings to revoke platform authorization.

## Other platforms

Facebook Messenger requires Facebook Login, Page selection, Page access token
management, `pages_messaging`/`pages_manage_metadata` permissions, webhook
subscriptions, review and a distinct policy adapter. It is not enabled by the
Instagram Login implementation.

X API messaging endpoints exist, but access requires an authorized developer
project and consumption-based credits; the official developer site lists DM
Event Read and DM Interaction Create charges. This repository has a provider
capability status only, no X adapter or credentials. LinkedIn messaging/
communications access is restricted to approved
partner programs; no automated LinkedIn messaging is implemented. Keep manual,
user-approved CRM follow-up drafts as the alternative until authorized scopes
exist. Do not advertise these providers as connected automation.

## Official platform references checked 2026-12-16

- [Meta Graph API versioning](https://developers.facebook.com/docs/graph-api/guides/versioning)
- [Instagram Login OAuth and token refresh](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- [Instagram Webhooks](https://developers.facebook.com/documentation/instagram-platform/webhooks/reference/instagram)
- [Instagram Private Replies](https://developers.facebook.com/documentation/instagram-platform/private-replies)
- [Messenger messaging windows/private replies](https://developers.facebook.com/docs/messenger-platform/send-messages/#limits/)
- [X developer platform usage pricing](https://developer.x.com/)
- [LinkedIn API access and partner permissions](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access)
