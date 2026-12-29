# Caption and hashtag studio reference

## Goal and acceptance

Rebuild `/suggestions` (also linked from `/services/suggestion-tool`) to match the supplied warm reference: compact controls beside three editable draft angles, platform/objective/format/tone presets, current character counts, regenerate/reset, active-draft hashtag/CTA insertion, copying and private Content OS saves. Preserve brand voice, language, length, emoji/keyword controls and optional history through progressive disclosure. Do not claim measured hook quality, hashtag reach or predicted save rates.

## Slices

1. Capture the current isolated browser journey and trace mounted handlers, generation, brand ownership, agent tools and Content OS persistence.
2. Add explicit Hugging Face gateway configuration with a server-approved model/provider pair, bounded requests and no automatic provider fallback. Keep legacy OpenAI configuration compatible. Normalize generated text as untrusted data and expose accurate source/availability.
3. Implement the reference studio with native labeled controls, busy/error/retry/empty/stale states, lossless idempotent private draft saves and account-scoped opt-in device history.
4. Verify provider contracts, authorization/CSRF, payload boundaries, long drafts, retry/replay and real browser editing/copy/insertion/save/reload. Inspect seven widths, keyboard and dark mode. Recheck Content OS and assistant/MCP compatibility.
5. Obtain independent source and paired visual review, correct findings, update records and handoff.

## Boundaries and research

Only isolated MongoDB/synthetic accounts and stubbed provider responses in tests. No real inference spending, external posting, model downloads, deployment or push. Secrets remain server-side. Existing private draft/owner/version and consequential-action approvals remain intact.

- [Hugging Face chat completion](https://huggingface.co/docs/inference-providers/en/tasks/chat-completion): OpenAI-compatible router endpoint and structured responses.
- [Provider routing](https://huggingface.co/docs/inference-providers/en/routing): explicit provider suffix avoids silent backend failover; configure an exact allowlisted model/provider pair.
- [Qwen3-8B model card](https://huggingface.co/Qwen/Qwen3-8B): Apache-2.0 open model candidate, subject to operator license/availability approval. Do not claim every Hub model is approved or free to host.
- Existing conservative per-platform hashtag budgets stay explicit; studio character budgets are editing limits, not claims of universal provider/platform policy.

## Baseline

Existing brand-voice/unconfigured-generation Chromium journey passed (7.3 seconds). Captures under `artifacts/harness/caption-studio-before`. Current UI is a fragmented three-column page; tag/CTA clicks copy rather than insert, clipboard failures report success, history is unscoped, and saves reject captions over 2,000 characters.

## Completed implementation

- Replaced the old inline application with scoped reference CSS and a dedicated browser script. Six primary platform choices/four voices stay compact; extra choices, owned brand voices, languages/length and opt-in device generation history are disclosed progressively. Individual draft focus, counters, editing, tag/CTA insertion, copy/copy-with-tags, regeneration, reset and honest pending/empty/error states are wired.
- Added an explicit Hugging Face gateway adapter using a separate inference token, exact allowlisted model/provider pair, fixed URL and bounded JSON requests. Explicit providers cannot silently switch to OpenAI/templates. Legacy OpenAI setup remains compatible. Shared model-call/token accounting is enforced on studio generation, and existing assistant/MCP caption inputs now accept TikTok and Threads.
- Added protected strict `/suggestions/drafts` saves with owner-scoped idempotency keys and digests, a partial unique index and changed-payload conflict rejection. Saves preserve full text in the description/script body and never schedule/publish. Content OS accepts 5,000-character descriptions and offers every persisted platform in its editor, filters, distribution and AI controls. Old records need no rewrite; deployments with disabled auto-index creation must build the new index before enabling the save endpoint.
- Raw topic/model text uses escaped JSON bootstrap or native DOM text/value assignment. Existing edits survive provider errors. Reset invalidates late requests. Clipboard errors and budget overflows are visible. Device history is explicitly original generation results, not later edits; legacy unscoped storage is not read.

## Verification and review

- 83 backend checks across eight suites passed (12.336 s): `captionStudio`, `captionProviders`, `suggestionController`, `suggestionSchema`, `aiGateway`, `cloudflareIntegration`, `contentOsController` and `mcp`. Tests cover exact model approval/pinning/no fallback, malformed/timeout responses, quota, owned context, CSRF, escaped HTML bootstrap, concurrent replay, conflicts, long text and all preset saves.
- Seven combined Chromium journeys passed (27.0 s) across `caption-studio`, `content-intelligence` and `content-reference`. Save → Content OS edit → reload covers X, Facebook, Reddit, YouTube Shorts and Threads, including a 2,500-character caption. Four studio journeys repeated after the copy-with-tags budget guard (17.3 s), with final single-journey visual handoff after the mobile Save-button layout. These batches overlap; do not sum them as distinct coverage.
- Captures cover 320, 360, 390, 768, 1366, 1440 and 1920 px, light/dark states and keyboard focus. Browser generation responses are explicitly stubbed, while sign-in, brand guidance, save/replay and Content OS persistence use the real isolated application.
- Build passed with 232 runtime files; the new browser script was checked separately. Route inventory now has 322 declarations. Whitespace checks passed. [Durable visual evidence](../../review/caption-studio/README.md) records screenshot conditions and limits.
- Independent `caption_studio_review` inspected source and actual before/after desktop/mobile/dark captures. Fixed missing Content OS preset controls and ambiguous history wording. It accepted the compacted layout and source boundaries with no remaining actionable findings.
- Closure review also accepted the fixture-isolation fix, final copy-with-tags budget guard, approved model normalization and all four latest captures with full-width mobile Save actions. No remaining actionable source or visual findings.
- Earlier failures: the new HTML-bootstrap security test found a missing literal escape and was fixed. A combined browser run encountered studio-created records in the older board search fixture (6 passed/1 failed); a dedicated synthetic studio owner fixed the interference, then all seven passed. These failures remain documented rather than counted as successful runs.

## Commands and handoff

With the documented installed `MONGOMS_SYSTEM_BINARY` and
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` environment variables:

```sh
npm test -- --runInBand --runTestsByPath tests/routes/captionStudio.test.js tests/services/captionProviders.test.js tests/controllers/suggestionController.test.js tests/middleware/suggestionSchema.test.js tests/services/aiGateway.test.js tests/services/cloudflareIntegration.test.js tests/controllers/contentOsController.test.js tests/routes/mcp.test.js
npm run test:bio:e2e -- tests/e2e/caption-studio.spec.js tests/e2e/content-intelligence.spec.js tests/e2e/content-reference.spec.js --trace=off
npm run build
node --check public/js/pages/suggestions.js
node scripts/harness/discover-routes.js --check
git diff --check
```

Prepared on `codex/caption-studio-design-guidance` for the requested combined PR;
the previous performance/MCP PR is merged and preserved. No manual deployment. Provider
credentials and an operator-approved model pair are needed for live generation.
No real provider/model-quality, native-agent, physical-device or hosted test was
performed. Next: review local changes, then verify a separately authorized rollout
with the required index and inference configuration.
