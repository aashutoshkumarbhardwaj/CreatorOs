# Caption and hashtag studio

Open `/suggestions` or follow **Captions & Hashtags** in the workspace. The
`/services/suggestion-tool` link preserves its redirect. This studio saves private
Content OS items; it does not post to social platforms.

## Creator workflow

1. Enter a topic (up to 500 characters in the studio), choose a platform,
   objective, format and voice. Advanced options retain extra platforms/tones,
   saved brand voice, language, length and emoji/keyword controls.
2. Generate three requested angles. The provider may return fewer usable drafts;
   the UI shows only actual results. Focus a draft to make it active, edit its
   text, insert topic tags/CTAs/keywords/emojis and use current character counts.
3. Copy a draft or combine it with tags within the editing budget. Clipboard
   failure is visible. Regeneration failures preserve previous edits; changing
   controls does not silently change the context of existing drafts.
4. Save any draft or the active draft to Content OS. Full text is stored in both
   the description and script body, with a private `idea` status and exact
   platform. Repeated identical saves with the same key return the same item;
   changed payloads with that key fail with 409. An edit creates a fresh save
   attempt. This never schedules or publishes.

Studio budgets are conservative editing limits, not claims of universal social
platform policy. Instagram uses a 2,200-character studio budget and at most five
suggested topic tags; X uses 280 characters/two tags. Threads, Facebook, Reddit
and YouTube Shorts round-trip through the Content OS editor and filters. Topic
tags have no measured trend, volume, competition or reach evidence. Draft angle
labels are editorial labels, not predicted performance scores.

Optional device history stores **original generation results**, not later edits.
It is off by default, scoped to the signed-in account, visible and clearable.
Turning it off removes that account's saved device history. Save edited work to
Content OS. Legacy unscoped local history is not read or imported.

## Server-side model setup

No key, model download or inference spending is performed by the browser.
Unconfigured generation returns an explicit unavailable response. Tests use
stubbed responses; they do not establish live model quality or availability.

Hugging Face offers an [OpenAI-compatible chat endpoint](https://huggingface.co/docs/inference-providers/en/tasks/chat-completion).
Its [routing documentation](https://huggingface.co/docs/inference-providers/en/routing)
states that an explicit provider suffix is not silently replaced. CreatorOS
requires an exact operator-approved model/provider pair for this adapter:

```dotenv
CREATOROS_AI_PROVIDER=huggingface
CREATOROS_AI_MODEL=organization/model:provider
HF_INFERENCE_ALLOWED_MODELS=organization/model:provider
HF_INFERENCE_TOKEN=
```

Replace the placeholders with a model/provider pair currently served for your
account, then store the inference credential privately on the server. Use a
dedicated token with Inference Providers permission, not the separate dataset
upload `HF_TOKEN`. The comma-separated allowlist must include the exact pair.
Unapproved models and `auto`, `fastest`, `cheapest` or `preferred` routing fail
closed. Browser requests cannot select a model or endpoint. Errors do not fall
back to another provider or to templates when a provider is explicitly selected.

[Qwen/Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B) is an Apache-2.0 open model
candidate. Its license and provider availability must be reviewed by the operator
before allowlisting a concrete pair; this is not a claim that every model on the
Hub is approved or that hosted inference is free. No model weights were downloaded.

An existing locally managed model can also use the gateway's Ollama adapter:

```dotenv
CREATOROS_AI_PROVIDER=ollama
CREATOROS_AI_MODEL=your-installed-model
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
```

The configured model needs JSON-output support. Legacy `OPENAI_API_KEY` /
`OPENAI_MODEL` configuration remains compatible when no explicit provider is
selected. Existing gateway adapters are available through `CREATOROS_AI_PROVIDER`
and `CREATOROS_AI_MODEL`. Provider output is bounded and treated as text; no
invented music recommendations are displayed. Rate limiting and shared daily
model-call/token accounting remain server-side.

## Persistence and verification

The optional `studioDraftKey` / `studioDraftDigest` fields are private. A partial
unique index on `{userId,studioDraftKey}` prevents concurrent duplicate saves and
excludes older items without a studio key. Deployments that disable automatic
index creation must build this index before enabling studio saves. Existing
records need no data rewrite. Content OS description validation now accepts
5,000 characters, consistent with the existing private workspace service; other
page/file word limits are unchanged.

Run the focused Jest and browser commands in the [execution plan](execution-plans/active/caption-studio-reference.md).
Source/visual findings and screenshots are recorded in the
[review evidence](review/caption-studio/README.md). Live providers, semantic
quality in each language, native agents, physical devices and hosted behavior
remain unverified for this change.
