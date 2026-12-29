# CreatorOS MCP integration

**Local beta for [roadmap item 31](../ROADMAP.md).** This document records the design goals. See the [delivery checklist](todo.md) for implementation status and [MCP setup](../docs/MCP.md) for tested commands, current coverage and limits. No production endpoint has been enabled.

## What a creator should be able to do

Connect an agent once from **Integrations → AI agents**, then ask it to work across CreatorOS within the permissions granted to that connection.

> Find my most clicked link from last week, add it to the top of my Smart Bio using my current design, and show me the preview before publishing.

The agent should show the measured time range and source, save a private draft, and return a preview and a review link. The creator can edit, approve or reject in CreatorOS. After approval the agent can report the verified public URL. If only lifetime counts are available, it must say so. `rank_links` uses retained visit timestamps for a window of up to 90 days. `get_link_analytics` returns lifetime totals.

**First usable release** — connect a creator's own account, list recent links, check lifetime clicks, inspect Smart Bio, add or reorder a draft link, request publication and disconnect. Each part should work even if the creator has never used the built-in assistant. No additional AI provider is needed for these operations.

## Connection experience

1. Replace the [Integrations placeholder](../view/partials/layout/sidebar.ejs) with a protected `/integrations` page. Keep the Coming Soon registry unchanged. Show setup tabs for Codex CLI, Claude Code, Hermes Agent and other compatible clients. Include a copyable canonical HTTPS endpoint ending in `/mcp`, client instructions, required permissions and a **Check connection** action that reports the last real handshake.
2. The creator adds the endpoint in the client. The client starts OAuth and opens the browser. At CreatorOS, offer an existing session, **Continue with Google** when configured, or normal email sign-in. Complete two-factor authentication when enabled. Credentials and verification codes stay on the provider or CreatorOS sign-in page. The agent never asks for them in chat.
3. Show the client identity and verification status, current creator account, requested access by service, duration and examples of what data will leave CreatorOS. Let the creator switch account, allow a smaller set, cancel or approve. Default to specific read permissions. Explain that editing a draft and requesting publication are separate choices. Require fresh consent for expansion. Limit the beta to the owner's personal workspace until agency membership and role checks exist.
4. Return to the client and make a real read with only the agreed permissions. Show the connection in CreatorOS with its scopes, last use, expiry, pending requests, activity and **Disconnect**. Provide a direct browser link for clients that cannot render interactive approvals. Handle disabled Google, cancelled login, denied consent, expired session, insufficient access, missing provider and offline client separately.
5. Disconnect revokes the grant, access and refresh tokens, pending approvals and future queued steps. Report completed operations separately. An external action already delivered may be irreversible. Offer a separate **Disconnect all** control with confirmation.

The supported setup flow must be tested per client and version. Document pre-registration and callback requirements on each setup tab. Do not label Claude Desktop, Claude web or other clients as tested based on a CLI test. See [Codex MCP](https://developers.openai.com/codex/mcp/), [Claude Code MCP](https://code.claude.com/docs/en/mcp) and [Hermes MCP](https://hermesagent.com/docs/user-guide/features/mcp).

## Architecture and identity

Host a **remote MCP server** alongside the existing Express application. The external agent is the MCP client. Connecting CreatorOS to arbitrary third-party MCP servers is a separate project.

- Follow [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/latest/basic/transports/streamable-http) with a single endpoint, bounded JSON responses and stateless request handling. Use the [official SDK](https://github.com/modelcontextprotocol/typescript-sdk) through the pinned CommonJS build. The OAuth router loads only on enabled servers. The transport loads on demand. Check the pinned release, Node version, Zod 3.25 schema conversion, license, supported protocol versions and serverless runtime in a small compatibility test first. Preserve strict validation and refinements at execution time.
- Follow [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization). Use a maintained OAuth authorization server implementation that supports the CreatorOS sign-in and consent screens. Require resource metadata at `/.well-known/oauth-protected-resource/mcp`, issuer discovery, a 401 challenge with `resource_metadata`, authorization code with PKCE S256, resource indicators, one-time codes and validated redirects. Begin with registered public clients and supported loopback callbacks. Test client metadata documents or controlled dynamic registration where needed before offering URL-only setup. No common secret embedded in CLI instructions.
- [Google sign-in](https://developers.google.com/identity/protocols/oauth2/web-server) proves identity to CreatorOS. A separate authorization grant delegates scoped access to an MCP client. Extend [login completion](../controller/auth.js) to resume an expiring, one-use server-side consent transaction after email, Google and two-factor sign-in. Bind it to the initiating browser, validate Google state separately from client state and preserve existing dashboard redirects for ordinary logins. Never accept an arbitrary return URL.
- Issue short-lived resource-bound access tokens with a separate trust boundary from site JWTs. Rotate refresh tokens only when ongoing access was granted, revoke the family on reuse and store opaque credentials as hashes. Bind each grant to user, personal workspace, client ID, scopes and expiry. Check active grant, audience, issuer, expiry, current account and role on every call. Block use of site cookies, site JWTs and Google tokens at MCP, and reject MCP tokens on existing application routes. Keep downstream provider tokens server-side.
- Isolate token and protocol endpoints from browser cookie authentication in [Express](../index.js). Retain CSRF protection on browser consent, approval and disconnect. Validate supplied origins, enforce TLS outside loopback, bound body sizes and preserve webhook raw-body validation. Use independent quotas per client, account and operation, with retry timing. Do not count API calls as logins.

## One tool catalog

The [existing registry](../services/assistantToolRegistry.js) contains **43 internal actions** across 18 reads, 22 low-risk actions and three approval-required actions. None should become externally available automatically. Internal labels alone cannot decide external access. For example, a suggested edit can send content to an AI provider, and creating a short URL can immediately expose a public redirect.

Use an explicit policy per tool covering public name, external eligibility, input/output schemas, required scopes, owner checks, cost, approval, retry behavior, redaction and size limits. Keep business logic shared with the web assistant and workers. For each request intersect the client's grant, account permissions, tool policy and available service capabilities. Apply the same check to discovery and direct invocation. Never accept caller-supplied actor, approval flags, raw database queries or arbitrary internal URLs.

| First workflow | Proposed grant | Contract |
| --- | --- | --- |
| `list_links` | `links:read` | Bounded list of owned IDs, titles and short URLs. Omit sensitive destination parameters. |
| `get_link_analytics` | `analytics:read` | Return lifetime clicks for an owned ID with date coverage. Omit individual visitor details. |
| `get_smart_bio` | `bio:read` | Return the owner's editable blocks, template and revision. Exclude unrelated profile fields. |
| `add_bio_link`, `reorder_bio_links` | `bio:draft` | Validate URLs, block IDs and expected revision. Preview changes, save privately, return the new revision and an owner-only preview link. |
| Request `publish_smart_bio` | `bio:publish_request` | Return a pending request with review URL and expiry. Only a creator's browser decision can execute publication. |
| `get_operation` (new) | Original grant and permission | Read the originating client's pending or completed result. No approval method. |

Support discovery, tool invocation and protocol version negotiation required by each supported client. Provide concise text and schema-validated structured results with IDs, status, source, timestamps, cursors and safe next steps. Distinguish access denied, stale revision, provider unavailable, quota, pending approval and confirmed completion. Treat retrieved messages, file content and tool outputs as untrusted data. Keep raw credentials, signed links, private file bytes, visitor events and full conversation histories out of default responses.

## How changes stay under the creator's control

- **Read** only the fields granted for the requested object. Use narrower scopes for private messages, contact details, financial data, files and analytics. New tools start disabled.
- **Edit privately** with explicit service-specific write permission. Supply a preview, expected revision and retry key. Save a recoverable previous revision for supported edits. Re-read after writes. A concurrent change returns a conflict and a fresh preview.
- **Request approval** for public links and redirect changes, publishing, external sends or activation, important deletion, bulk actions, financial or ad-budget operations and sensitive changes. Keep password, MFA, credential issuance, connection permissions and account deletion in CreatorOS. Never allow an agent to approve its own request.
- Extend [approvals](../model/assistantExecution.js) with grant, client, workspace, target, normalized payload hash, revision or snapshot digest and the current ten-minute expiry. Show the exact change, audience, destination and cost. Use a single atomic decision. Recheck ownership, permissions, expiry and version at execution. The current Creator Pages action takes only a page ID. Add a draft version and conditional publish so a changed page cannot be published using an older approval. Bind DM activation to the exact workflow and account configuration too.
- Namespace [retry keys](../model/assistantIdempotency.js) by grant and operation. Keep the existing 24-hour retry window, reject changed input for the same key, and recheck authorization before returning a cached result. Persist minimal receipts. Reconcile uncertain external outcomes before retrying. Use the existing worker for lengthy jobs when available. Recheck grants before each step and support cancellation between steps.
- Record redacted activity for consent, use, denial, approval and revocation. Store IDs, hashes, outcome, timing and safe error codes. Require a durable audit record before consequential work. Keep credentials, prompts and raw results out of logs. A global switch and per-tool controls must stop new MCP work without disabling existing site functionality.

## Coverage after the first release

Each row is an implementation track. Extend the same registry only after verifying the underlying service, permissions and real result. See the [feature inventory](../docs/FEATURE_INVENTORY.md) and [product requirements](../docs/PRODUCT.md).

| Service | Existing internal tools | Additional work |
| --- | --- | --- |
| Titli, My Links and QR | List, shorten, link totals, PNG QR | Search, pagination, aliases, tracking, expiry, edit, archive, export and duplicate handling. Keep local Photo QR images on device unless the user explicitly shares a file. |
| Smart Bio | Read, draft, link order, template, design, publish | List 48 templates, preview, restore, validate attachments and request unpublish. |
| Creator Pages and Vault | List metadata, create, suggest, edit, publish | Read draft revisions, edit selected blocks, show diffs, restore, attach files and provide a browser upload handoff. Restrict file access separately. |
| Analytics and dashboard | Link totals, CRM pipeline and revenue summaries | Bounded date comparisons, source coverage and next actions. Label measured, calculated, estimated and unavailable values. |
| Creator CRM and sponsorships | Contact search, company, deal, stage, follow-up, proposal draft and rate calculation | Notes, deliverables, media kits, contracts, invoices and payment records. Separate estimates from collected revenue. Review outbound and financial changes. |
| Content OS, calendar and captions | Profile, voice, captions, hashtags, hooks, scripts and private drafts | Retrieve, edit, move and schedule content. Require provider consent, cost controls and approval before external publishing. |
| DM Automation and Inbox | Account list, paused workflows, validation, activation and pause | Search saved messages, mark read, star, archive, restore and draft replies. Respect provider permissions, quotas, opt-outs and messaging windows. |
| Tasks, meetings and notifications | Pending tasks and follow-ups | Create, assign, update, finish, inspect availability, propose bookings and manage notifications. Review invitations, cancellations and external calendar changes. |
| Assistant, settings and integrations | Worker health tools for internal use | Expose only the client's own job status, cancellation and safe preferences. Keep infrastructure, private memory, connection secrets and billing controls outside general access. |

Hidden navigation has no effect on permissions. Planned services with no working backend stay absent from the tool catalog. Audit every new or changed service against this table and require an explicit coverage decision before release. For evidence and acceptance checks see [the delivery checklist](todo.md).
