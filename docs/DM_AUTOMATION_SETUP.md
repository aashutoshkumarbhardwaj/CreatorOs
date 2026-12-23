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

## Guided AutoDM workflow

Open `/services/dm-automation`. Connect a professional account under Settings.
Choose a post or Reel comment (combined or separate), direct message,
Story text reply, Story mention, shared post or Reel, or Live comment.
Share rules require the selected owned media ID in a signed event. A URL
alone cannot identify the shared media. For posts and Reels the creator
can choose an item from the paged media list, any item of that type, or the
next item. Next selects the earliest eligible publication after activation
from up to five pages of 30 items when a matching comment arrives. If the
history cannot establish the target, the worker skips delivery. Pausing
preserves an existing binding. Editing resets it.

Choose case-insensitive exact or substring keywords, or enable any text.
Excluded terms take precedence. A post or Reel rule can optionally classify
unmatched public comments using AI. Only one eligible intent is considered.
Delayed jobs recheck the comment and defer classification until delivery is due.
The model can only select an approved response. Missing access, quota errors
and ambiguous results skip the AI match. A public acknowledgement can rotate
among three approved variants. AI suggestions remain editable before saving. Preview the full
reply, including an optional HTTPS resource, voluntary follow invitation
and optional external email consent form. External form submissions remain with the
form provider. Alternatively, use in-chat email collection under Conversation
starter. The two email options are mutually exclusive. The AI suggestion uses the existing metered assistant and
requires explicit acceptance. Save creates a draft. Review the saved version
and confirm activation separately. Edits clear approval. A queued reply
checks the rule version, account and opt-out again before sending.

The dashboard counts confirmed provider responses. Seven-day activity uses
UTC days. Older sends may lack rule IDs. Filter by account and status, search
names, messages or saved captions, sort and export CSV. Rename preserves the
active delivery revision. Disabling public replies invalidates pending jobs
for the previous revision. Settings allows a preferred account and reusable
HTTPS signup links for Kit, Mailchimp and Klaviyo. These links take recipients
to external forms. CreatorOS does not synchronize subscriber lists. Copy an older rule into a new draft to migrate it.
The Simulator link opens local-only drafts at `?mode=simulator`.

### Conversation flows

- **Basics** offers seven editable starter rules. **Agents** drafts keywords
  and a response through the configured assistant. Both open the editor
  and leave saving and activation to the creator. Without a connected account
  use Preview without an account for an unsaved walkthrough.
- A Story rule can match any Story or one selected from active Stories.
  The incoming message must carry the matching Story ID for a specific rule.
- Email collection, follow checks, personalization, a link button or a
  follow-up switch on an opening message. A private reply to a comment
  contains only that opening. A subsequent inbound DM is required. The most
  recent open conversation per Instagram account and sender replaces the
  previous one. Sessions expire after 24 hours. The worker checks account,
  rule revision, recipient and opt-out state again before responding.
- The email prompt accepts `EMAIL person@example.org`. The address is
  encrypted on the queue and in the outcome record. **Audience** exposes
  the signed-in owner's records with CSV export and removal. Use a separate
  permission process for marketing. **SKIP** continues without an address or
  follow check. **STOP** clears the pending conversation and suppresses
  future delivery until an explicit opt-in.
- **CHECK** requests Instagram's scoped profile after a recipient replies.
  A follow is counted only when the API reports false and later true in
  the same conversation. Counts are per rule and contact. This observation
  cannot prove causality. Personalization supports `{{name}}`, `{{email}}`
  and `{{followers}}`. Review sample values in the preview.
- Follow and email prompts can run in sequence. Each step can be skipped
  separately and allows one to three retries. Choose whether to wait for
  a valid reply or continue when attempts run out.
- **YES** continues a standard opening message. Up to three follow-ups
  can run at positive minute intervals totaling at most 1,380 minutes.
  Each depends on confirmed prior delivery and stays inside the original
  24-hour reply window. A new conversation, STOP, pause or edit invalidates
  pending work. Optionally stop reminders after a tracked link visit.
- Choose a public HTTPS image, video, audio clip or card. A PDF is delivered
  as a clickable link. Public Creator Pages and Files can be reused. Local
  uploads require an enabled development vault and a public HTTPS origin.
  Recording also requires microphone consent and browser MP4 support.
  Production uses already hosted URLs.
- A button message can include one main HTTPS link and up to two additional
  links or approved in-chat replies. A reply button works once for its
  recipient in the current conversation. Subscribe to `messaging_postbacks`
  and verify a signed event before use.
- Link buttons use Instagram's button template. Tracking is opt-in and
  requires a trusted public HTTPS `APP_URL` or `BASE_URL` on both web
  and worker processes. Tracked visits use a random URL bound to the saved
  destination. Counts exclude HEAD and detected previews, but are neither
  unique people nor verified conversions. Untracked buttons use the entered URL.
- **Runs** counts confirmed initial sends with workflow attribution.
  Retries and follow-ups count toward confirmed sends separately. Missing
  historical attribution is displayed as a dash.

### Account tools and review

- **Basics** can publish up to three persistent menu links and four starter
  questions. Each question targets an active direct message rule revision.
  Review and republish after changing a linked rule. Publishing or removing
  these actions changes the Instagram profile and requires explicit approval.
- **Agents** can sort unmatched enquiries by buying signals and flag brand
  offers for budget and brief review. An optional comment filter holds replies
  on promotions, links and configured terms, with per-media exceptions.
  These are local rules. They do not negotiate deals or delete comments.
  Matching excerpts are encrypted and expire after 30 days. Hiding or restoring
  a comment requires approval and verified ownership. Removing a review entry
  only removes the local record.
- The signed-in SuperProfile comparison covered Instagram setup, the five
  creation paths, list actions, controls and visible plan descriptions. Paid
  agent behavior and external integrations could not be exercised. Ad campaigns,
  SuperProfile referrals, store checkout and WhatsApp are outside this adapter.

Reference workflows are described in [SuperProfile’s AutoDM guide](https://iris.superprofile.bio/help/cosmofeed/articles/how-to-set-up-and-use-autodm).
Check [Meta’s scoped profile requirements](https://www.postman.com/meta/instagram/request/gispfjr/get-user-profile-info)
and [private reply rules](https://developers.facebook.com/documentation/instagram-platform/private-replies)
before testing with a real Instagram account.

### Delivery gates

Configure the same access flags on both the web and worker processes.
The values below default to false. They record operator verification,
and setting them cannot grant permissions in Meta.

- `INSTAGRAM_APP_REVIEW_APPROVED` blocks **all** outbound automation,
  including existing rules, until set to true after access is confirmed.
  Before rollout, review existing enabled rules and pause any that should
  remain inactive. The web app checks worker heartbeat before activating
  a guided rule.
- `INSTAGRAM_REELS_VERIFIED` requires a verified signed Reel comment event,
  media ownership and private reply access for this app.
- `INSTAGRAM_LIVE_VERIFIED` requires the `live_comments` field in Meta and
  working broadcast lookup on the professional account. Reconnect the account
  to subscribe after enabling this setting. The worker checks the broadcast
  against `/live_media`, rejects events older than 60 seconds, and disallows
  scheduling a Live reply. If the endpoint is unavailable, leave this off.
- `INSTAGRAM_ATTACHMENTS_VERIFIED` enables share and mention triggers after
  checking signed webhook payloads and owned media IDs.
- `INSTAGRAM_PROFILE_VERIFIED` enables menus and starter questions after
  checking profile access and postback subscriptions.
- `INSTAGRAM_MODERATION_VERIFIED` enables manual hide and restore operations.
- `INSTAGRAM_AI_INTENT_ENABLED` allows opted-in rules to send unmatched
  public comment text and the configured intent to the metered AI gateway.
  Check provider settings and data handling before enabling it.

Validate on an authorized test account with a consenting participant before
external rollout. Check STOP, pause, a duplicate webhook and the end of a Live
broadcast. Never use a real creator's audience for automated testing.

## DM policy boundaries

- Incoming-message replies are accepted only inside the standard 24-hour
  user-initiated window in the current worker path.
- Comment private replies are a separate operation: at most one private reply
  within seven days of the eligible comment. A recipient response is required
  before ordinary follow-up messaging; then the normal messaging policy applies.
- Public acknowledgements are opt-in for posts and Reels and follow
  confirmed private delivery. Failed or ambiguous public replies do not
  cause the DM to be resent. See [Meta comment moderation](https://developers.facebook.com/documentation/instagram-platform/comment-moderation).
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
`GET /api/instagram/automation-analytics`. The web instance needs Redis access to
enqueue webhook events. Run the independent worker on a continuously
running host wired to the same Redis and MongoDB. This code does not provision or deploy that host.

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

- [Instagram messaging changelog](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/changelog/)
- [Instagram message templates](https://www.postman.com/meta/instagram/folder/rl2amj3/templates)
- [Meta Graph API versioning](https://developers.facebook.com/docs/graph-api/guides/versioning)
- [Instagram Login OAuth and token refresh](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- [Instagram Webhooks](https://developers.facebook.com/documentation/instagram-platform/webhooks/reference/instagram)
- [Instagram Private Replies](https://developers.facebook.com/documentation/instagram-platform/private-replies)
- [Messenger messaging windows/private replies](https://developers.facebook.com/docs/messenger-platform/send-messages/#limits/)
- [X developer platform usage pricing](https://developer.x.com/)
- [LinkedIn API access and partner permissions](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access)
