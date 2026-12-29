# CreatorOS MCP beta

The Integrations screen connects an external MCP client to the signed-in creator's personal workspace. The server starts disabled. This checkout has been tested on loopback with synthetic accounts. No public endpoint has been deployed.

## Try the isolated server

Install project dependencies and a local MongoDB binary. Set `MONGOMS_SYSTEM_BINARY` to its absolute path. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if Chromium is outside the Playwright cache. Use a test environment without a developer database URL or provider keys.

```sh
npm run test:mcp
npm run test:mcp:e2e
TEST_CREATOROS_MCP=1 node tests/e2e/bio-server.js
```

The last command serves the real Express app on `http://127.0.0.1:3087` using an ephemeral database. Start only one fixture at a time. The test server installs the Google simulator outside the application router. Production startup cannot select this strategy. Stop the fixture with Ctrl+C. Restarting it creates a new database and discards all client registrations. Use a fresh client profile per test run.

## Test restart and renewal

For a native-client check, use `node scripts/harness/mcp-restart.js` instead of the browser fixture. It requires `MONGOMS_SYSTEM_BINARY` and runs only on loopback. It creates a fresh MongoDB, starts an application process with 60-second access tokens and preserves the database when the process restarts. Connect each client with ongoing access. Enter `restart` in the fixture terminal, wait for `status` to report expiry, then reopen each client and run the workflow below. Check the refresh counts with `status`. After disconnecting, verify revoked status and enter `stop` to dispose of the test database. No access or refresh credentials are printed.

## Connect

Open **Integrations**, choose a client and copy the command. These examples use the local test server.

```sh
codex mcp add creatoros --url http://127.0.0.1:3087/mcp
codex mcp login creatoros

hermes mcp add creatoros --url http://127.0.0.1:3087/mcp --auth oauth
```

For Claude Code select **Prepare Claude Code** first. This registers a public client ID for the two local callback hosts on port 39461. The button supplies the actual ID in the setup command. Run it in a fresh client configuration.

```sh
claude mcp add --transport http --callback-port 39461 --client-id PUBLIC_ID_FROM_INTEGRATIONS creatoros http://127.0.0.1:3087/mcp
claude mcp login --no-browser creatoros
```

If the callback opens automatically, let it finish. Only use the redirect URL in the requesting client's own local login prompt. Keep codes, cookies, token files and credentials out of chat. On this machine Claude Code sometimes lost dynamic registration between processes. The fixed registration above passed the five-call workflow with a fresh profile. Automatic renewal was unreliable in Claude Code 2.1.353 on this Mac. After a restart the server recorded a successful refresh, but the next process did not discover the tools. A second isolated profile also lost access. If this happens, disconnect the old grant in Integrations and set up a fresh connection. Do not copy credentials between clients. Treat continued Claude access as experimental.

1. Start login in the client. Authenticate in the CreatorOS browser with Google or email. The local simulator offers **Sign in as test creator**. Finish two-factor authentication if enabled.
2. Check the requested client, callback and account. Client names are self-reported. Consent to the smallest useful set of permissions. For the example below grant link read, Bio read, Bio draft and Bio publication requests. Ongoing access is optional.
3. Ask the client to list links, inspect the draft, add one link and return the preview. Request publication separately. Review the exact revision under **Integrations**. Approve once or decline. Ask the agent for the operation status. Check the public profile after approval.
4. Disconnect the agent. A new call must require authentication. Existing published changes remain visible. Browser logout alone leaves the grant in place. Use **Disconnect all** to end every connection.

## Operator configuration

Use a persistent MongoDB database with indexes, an exact `MCP_ORIGIN` such as `https://creator.example`, and `MCP_ENABLED=true`. Use the same site origin for browser sign-in. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_CALLBACK_URL` ending in `/auth/google/callback` on the server for real Google login. Google Calendar and Instagram require separate provider connections. Never supply provider credentials to an agent. Leave `MCP_BEHIND_TLS_PROXY=false` unless ingress terminates TLS, replaces forwarded headers and blocks direct access to the application.

The protocol accepts Streamable HTTP POST at `/mcp`. Discovery uses `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server`. The SDK supplies `/register`, `/authorize`, `/token` and `/revoke`. Only public clients with registered HTTP loopback callbacks on explicit ports are accepted. OAuth uses PKCE S256, browser-bound sign-in, single-use codes lasting 90 seconds and opaque access tokens lasting up to 15 minutes. Operators can shorten the access token lifetime with `MCP_ACCESS_TTL_SECONDS` (30–900 seconds). Optional ongoing access lasts up to 30 days with refresh rotation and replay revocation. Site sessions and agent tokens are separate. Consent, decisions and disconnection require the browser session and CSRF.

Use `MCP_DISABLED_TOOLS` for comma-separated tool names. Restart after changing configuration. To retire the service, revoke connections first, disable MCP and restart. The feature switch stops calls but does not erase grants. Do not re-enable after an incident until affected grants are revoked. Shared account deletion clears grants, reviews, recovery data and activity. Per-minute limits are 120 requests per client and 240 per owner, with further limits per owner and tool of 60 reads, 15 writes or 5 AI actions. Tool results are capped at 100,000 bytes before protocol duplication.

## Account consent

The browser displays **Continue as [your signed-in name]**, your account email and
the requesting client's self-reported name. Review only the access requested by
that client, arranged in five groups:

1. **Links & Publishing:** short links, analytics, Smart Bio, Creator Pages and files.
2. **Content & AI:** content drafts and configured AI generation.
3. **Business & Finance:** CRM records and financial reads.
4. **Messages & Automations:** DM rules, saved messages and notifications.
5. **Planning & Connection:** tasks, meetings and optional ongoing access.

Use **Select all requested permissions**, select an individual group, or expand a
group to choose individual permissions. Partially selected groups show a mixed
checkbox. Groups not requested by the client remain informational and grant
nothing. Ongoing access is never checked by default; selecting its group or all
requested permissions includes it only if the client requested it. At least one
workspace permission is required. Cancel returns no authorization code.

Grouping does not change canonical scopes or consequential-action reviews. With
scripts unavailable, native disclosures, individual checkboxes and submission
still work. The [consent plan](execution-plans/active/mcp-consent-groups.md) records
local Google-simulator, email/2FA, subset-grant and responsive verification; these
checks do not establish real Google or native-client compatibility.

## Coverage and approval boundaries

The [catalog](../services/mcp/catalog.js) and [service handlers](../services/mcp/workflows.js) define 79 actions under 27 permission choices including ongoing access. Five AI actions require a configured provider. Clients with writes can also discover `get_operation` and `cancel_operation` (81 tools total). New internal tools are private until classified. The two infrastructure health tools stay internal.

| Area | Available in this beta | Boundary |
| --- | --- | --- |
| Titli and analytics | Search, pagination, lifetime totals, bounded ranking, PNG QR, UTM tags, aliases, expiry, archive and destination changes | Public creation and changes require review. Ranking uses retained visit timestamps. Photo QR stays on device. |
| Smart Bio | Create, inspect, choose among 48 designs, edit, reorder, restore, preview, publish and take offline | Read and edit permissions are separate. Publication and removal require a fresh revision and review. |
| Pages and Vault | List, inspect, create, edit a block or document, restore, attach a public file, request publication | File metadata needs separate access. Uploads and sharing changes stay in the browser. |
| CRM and tasks | Contacts, companies, deals, notes, deliverables, proposals, follow-ups, tasks, contract status, media kits, invoices, payments and estimates | Financial records and contracts are read-only. No billing actions or assigning work across accounts. |
| Content and AI | Brand voice, private drafts, suggestions, saved content and approved calendar placements | No external posting. Calendar-only entries cannot be claimed by the simulated publishing worker. Generated text requires separate permission. |

| Inbox and automation | Search saved messages, change flags, create paused rules and review activation or pausing | No direct sends, mailbox sync or bypass of provider permissions. |
| Meetings and notices | Check local availability and conflicts, request a free event invitation or local cancellation, read notices and change quiet hours | Invitations require separate Google Calendar authorization. Paid bookings and external cancellations stay outside MCP. |

Content production tools: `save_content_draft`, `list_content_items`,
`get_content_item`, `update_content_draft`, `list_content_folders`,
`create_content_folder` and `update_content_folder`. Read tools need `content:read`;
updates also need `content:write` and the current `updatedAt` from a read. Write
calls use the existing `requestKey` operation/replay contract. Production fields
include platform, private stage, script/scenes, tags/folder, deadline, sponsorship,
the four-step checklist, HTTPS assets and integration references. Read lists are
bounded; use filters and retrieve a known ID for full details. Scheduled/published
items cannot be edited through private draft tools. Scheduling keeps the separate
browser approval path; these tools never post externally.

Hermes and other MCP clients use the same catalog and scoped protocol. The local
Content OS verification exercises MCP discovery, actual operations, replay,
ownership, stale versions and scheduling gates. It does not establish native
Hermes execution or a live model/provider connection.

Private CRM tools include `get_crm_record` and `update_crm_record` for brands, deals and contacts. Reads require `crm:read`; updates also require `crm:write`, current `updatedAt` and request replay keys. Creation supports private UI fields with linked-record checks and explicit consent provenance. Invoice/payment and contract mutations remain outside these tools. Native Hermes execution for these fields is unverified.

All writes need an 8–100 character request key. Reuse it only for identical retries. Operations are bound to one grant. Private Bio and Page edits have a 24-hour recovery window. Pending reviews expire after ten minutes. Browser approval checks the owner, client, grant, scopes, target and normalized input again. A changed draft needs a new request. A client can withdraw a pending review. It cannot approve it or interrupt an external request already in progress. Receipts and private recovery snapshots expire after 24 hours, redacted activity after 90 days. An unfinished execution older than ten minutes is returned as unconfirmed. If an outcome is unconfirmed, inspect CreatorOS before attempting another write.

## Verification record

On 2026-12-22 the native client exercises used isolated profiles and the Google simulator. Each exercised `list_links`, `get_smart_bio`, `add_bio_link`, `publish_smart_bio`, browser approval, `get_operation` and browser disconnect.

| Client | Test method |
| --- | --- |
| Codex CLI 0.177.4 | Native app-server OAuth and tool-call RPC, five permission choices |
| Claude Code 2.1.353 | Native CLI login with a registered public ID, a new CLI process and deterministic loopback model responses |
| Hermes Agent 1.0.6, source 6875b4a | Native CLI OAuth and the Hermes MCP manager session with Python SDK 2.3.0, 68 tools discovered |

The official TypeScript SDK 1.32.3 uses its MIT-licensed CommonJS build with Zod 3. Loading the three server modules in a fresh local Node process took about 202 ms on one run. With MCP disabled the application skips those imports. The SDK lists 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05 and 2024-10-07 as supported protocol versions. The browser tests negotiate with the SDK client. We did not force every revision or run every action through each native client.

[Service tests](../tests/routes/mcp.test.js) exercise the catalog with isolated MongoDB and substitute provider responses where needed. [Browser tests](../tests/e2e/mcp.spec.js) cover consent, rejection, revision conflicts, replay, rotation, disconnection and reconnection. The live Google provider, paid models, Instagram delivery, external invitations, production hosting, Claude Desktop and Claude web are unverified. Codex and Hermes both refreshed an expired token after an application restart, completed the five-call flow again and disconnected. This test preserved the synthetic database across processes and shortened the initial access lifetime to 60 seconds.
