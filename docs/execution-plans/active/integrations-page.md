# Integrations page

Software dashboard slice: recreate the supplied warm, compact MCP setup reference inside the existing dashboard shell.

## Contract and scope

- Own only the Integrations EJS/CSS/browser script, read-only MCP status metadata and focused `integrations-page.*` tests.
- Preserve the consent form, selected permissions, scoped grant revocation and exact-payload review/approval routes. Preserve existing client select values/indices and test IDs.
- Warm light cards, compact type, numbered setup guide, client selector, copyable command/config, server/permission disclosure, read-only handshake, real grants, three copyable prompts and real activity table.
- Mobile stacks the setup/agent panels and prompt cards. Keep keyboard controls, readable contrast, disclosure and visible pending/error feedback. No page-wide horizontal overflow. Honor reduced motion and dark mode.
- The screenshot overrides the older zero-radius design guide for this page only. Leave shared shell and unrelated changes untouched.
- Never invent online status, latency, tool count, activity or native-client proof. Server configuration and owner-authorized grants are distinct from a verified browser handshake. A handshake must issue no access grant, token, tool call or audit event.

## Implementation steps

1. Read mounted MCP handlers/catalog/runtime and existing browser coverage; inspect supplied image.
2. Add server-sourced catalog count and protected, non-cacheable read-only configuration status.
3. Implement reference layout and progressive setup controls, retaining Codex, Claude, Hermes and Other.
4. Verify official Cursor/Windsurf config syntax before adding entries. Document installation/sign-in limitations, no secret-bearing config.
5. Run focused route/render/JavaScript checks; provide browser spec to root (root owns fixture port 3087). Review captures through root before declaring visual completion.

## Client documentation and limits

Verified against vendor documentation during this change:

- [Cursor MCP documentation](https://cursor.com/docs/context/mcp) redirects to [current Agents Window documentation](https://docs.grok.com/build/agents-window/mcp): remote JSON uses `mcpServers` / `url`; `.cursor/mcp.json`; optional static `auth.CLIENT_ID`; desktop callback `http://localhost:8787/callback`. Prepare a public desktop client ID because CreatorOS intentionally permits local callbacks only, whereas automatic registration may include a web callback.
- [Windsurf MCP documentation](https://docs.windsurf.com/windsurf/cascade/mcp) redirects to [Devin Local customizations](https://docs.devin.ai/desktop/devin-local/customizations) and [current configuration](https://docs.devin.ai/cli/extensibility/mcp/configuration). Current configuration uses `mcpServers` / `url` with Streamable HTTP, and OAuth for remote servers. Open the active configuration from the app; legacy releases use different locations/formats and are not promised compatibility.
- Native clients were previously exercised only against the local Google simulator. This UI does not establish real provider sign-in or native client interoperability. No external paid models or user accounts are used.

## Evidence

Implemented locally. The catalog reports 73 available MCP tools (71 service actions plus two review actions). `/integrations/status` is owner-protected, non-cacheable and read-only. Handshake checks configuration, both OAuth discovery documents and the unauthenticated MCP challenge without issuing a grant, token, tool call or audit event. Check connection refreshes real authorizations; it does not claim a native-client heartbeat. Disabled configuration has explicit unavailable feedback.

The final combined run passed 136 checks across seven Jest suites. Eighteen distinct Chromium journeys passed across final isolated batches; Integrations-specific coverage includes setup tabs/config copy, permissions, handshake, real grant/revoke/activity states, disabled mode, dark mode and six viewport widths. Existing MCP journeys retain local Google simulator consent, scope, exact-action approval/decline, stale reviews, revocation, rotation and 2FA checks. Build, syntax and 321-route inventory checks passed.

Independent implementation review and desktop/mobile/dark screenshot inspection completed locally. Captures are under `artifacts/harness/integrations-layout-verified`; clean logs are under `artifacts/harness/profile-integration-handoff`. No external models, production accounts or hosted deployment were exercised. Cursor/Windsurf native login and older-client configuration remain unverified; setup guidance follows the vendor documentation above. No push, deploy or commit performed.
