# Cloudflare Integration Guide (R2, Workers AI, AI Gateway, Access & MCP Edge)

CreatorOS supports Cloudflare as an **opt-in** layer for object storage, AI/agentic inference, authentication hardening, and MCP edge routing — with **zero extra runtime dependencies** and automatic fallback to existing adapters when unset.

## 1. Cloudflare R2 Object Storage (`utils/cloudflareR2.js`)

Replaces Hugging Face dataset storage for Smart Bio media (`services/bioMediaService.js`) and file uploads (`routes/fileUpload.js`) when configured.

```env
R2_ACCOUNT_ID=your_cloudflare_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET=creatoros-media
# Optional: custom public domain or r2.dev URL (no trailing slash).
# Leave blank to return 1-hour SigV4 presigned GET URLs instead.
R2_PUBLIC_BASE_URL=https://media.yourdomain.com
```

Setup checklist:
1. Create an R2 bucket (`wrangler r2 bucket create creatoros-media`).
2. Create an R2 API Token scoped strictly to `Object Read & Write` on that bucket.
3. Attach a custom domain (recommended) or configure CORS for browser reads.
4. Keep `R2_SECRET_ACCESS_KEY` strictly server-side.

## 2. Workers AI & AI Gateway (`services/aiGateway.js`)

Use Cloudflare Workers AI directly **or** proxy OpenAI / Anthropic / Gemini / OpenRouter through Cloudflare AI Gateway for edge caching, rate limiting, and usage logs.

```env
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_API_TOKEN=your_workers_ai_token
CREATOROS_AI_PROVIDER=cloudflare
CREATOROS_AI_MODEL=@cf/meta/llama-3.3-70b-instruct-fp8-fast

# Optional: route ALL supported AI providers through AI Gateway
CLOUDFLARE_AI_GATEWAY_ID=creatoros-gateway
# Required only when Authenticated Gateway is enabled
CLOUDFLARE_AI_GATEWAY_TOKEN=
```

When `CLOUDFLARE_AI_GATEWAY_ID` is set, requests automatically route through `https://gateway.ai.cloudflare.com/v1/<account>/<gateway>/<provider>`.

## 3. Cloudflare Zero Trust Access Auth (`middleware/cloudflareAccess.js`)

Verifies `Cf-Access-Jwt-Assertion` RS256 tokens against Cloudflare's cached JWKS (`iss`, `aud`, `exp`, `nbf`, automatic key-rotation refresh on unknown `kid`).

```env
CLOUDFLARE_ACCESS_ENABLED=true
CLOUDFLARE_ACCESS_TEAM_DOMAIN=your-team.cloudflareaccess.com
CLOUDFLARE_ACCESS_AUD=your_application_audience_tag
# Enable only when traffic strictly arrives through Cloudflare proxy
CLOUDFLARE_TRUST_PROXY=true
```

When `CLOUDFLARE_ACCESS_ENABLED` is unset or `false`, the middleware is a no-op and existing JWT/session auth behaves identically.

## 4. MCP Edge Worker (`cloudflare/mcp-worker/`)

A ready-to-deploy Cloudflare Worker proxying `/mcp` and `/.well-known/oauth-*` to `CREATOROS_ORIGIN`, adding `X-Request-Id` and W3C `traceparent` headers while preserving CreatorOS's OAuth PKCE, grant rotation, and approval gates.

```sh
cd cloudflare/mcp-worker
npx wrangler deploy
```

Health probe: `GET https://<worker-domain>/__edge-health` returns bound R2/KV/AI status without exposing credentials.

## Rollback

Unset the corresponding `CLOUDFLARE_*` / `R2_*` variables and redeploy (or run `wrangler rollback` for the edge Worker). Existing Hugging Face uploads, direct AI provider keys, and loopback MCP remain fully functional.
