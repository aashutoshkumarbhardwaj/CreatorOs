# CreatorOS Assistant setup

## Provider

The assistant action planner uses one explicitly configured server-side provider.
Set `CREATOROS_AI_PROVIDER` to `openai`, `anthropic`, `gemini`, `openrouter`, or
`ollama`, then set its server-only API key and an explicit `CREATOROS_AI_MODEL`.
OpenAI-compatible endpoints may set `OPENAI_BASE_URL`; Ollama uses
`OLLAMA_BASE_URL`. Keep provider keys out of browser bundles and logs. A missing
provider fails closed; deterministic/local chat copy is not treated as an agent
response. This implementation does not automatically fall back to a different
provider.

Current adapter behavior: OpenAI-compatible chat completions (including
OpenRouter and Ollama), Anthropic Messages, and Gemini `generateContent` using
JSON responses. Provider streaming and user-selectable per-conversation model
routing are not implemented. Provider usage is recorded where the API returns
token counts; provider charges are left unknown until operator-managed price
data is configured.

## Durable tasks

Interactive agent runs use the authenticated Express API. Durable tasks also
need the existing MongoDB and Redis configuration. Start the app and a separate
worker process:

```sh
npm start
npm run worker:assistant
```

The worker requires `MONGODB_URI` and `REDIS_URI` or `REDIS_URL`. It is designed
to run as a separate long-lived Node process. Vercel serverless functions do not
run it. No worker host has been provisioned or deployed. `GET
/services/ai-assistant/api/agent/status` reports provider configuration;
`GET /services/ai-assistant/api/agent/tasks/:id` reports an owner-scoped task.

Jobs currently persist the request, state, result and cancellation request.
Cancellation is checked between model/tool steps; it cannot interrupt a model
provider request or an already running application service call. Progress is
coarse (queued/running/completed), not streamed tool-by-tool.

## Security and scope

Every registered tool validates input and calls an existing owner-scoped
service. Tool audit events store a hash of inputs, outcome, duration and error
code, not raw user content. Persistent assistant memory is opt-in, editable and
owner-scoped. Publishing Creator Pages, publishing Smart Bio drafts, and
activating an Instagram keyword workflow are approval-gated. Approval records
bind the exact normalized input and expire after ten minutes; replay and
cross-owner approval are rejected.

This build does not yet provide agency workspace roles, authenticated MCP
transport, external MCP client connections, document RAG, streaming responses,
scheduled agents, general artifact version management, or cross-service
multi-agent campaign workflows. Those require additional tenancy contracts,
protocol SDK/dependency review, storage/search decisions or service APIs.
Available tools are the deterministic list returned by
`GET /services/ai-assistant/api/agent/tools`.

The [MCP integration plan](../tasks/plan.md) describes proposed access for
external agents. The [client checklist](../tasks/todo.md) tracks compatibility.
The internal tool endpoint is for the existing CreatorOS assistant. Do not
paste a CreatorOS session cookie or Google credential into an agent.
