# CreatorOS roadmap

Product direction: [product requirements](docs/PRODUCT.md). Evidence and current handoff: `PROGRESS.md`.
Tasks are ordered by dependency and delivered as verified vertical slices.
Existing analytics detail remains in `docs/CREATOR_ANALYTICS_2.md`.

## Phase 1 — Establish truth and repair critical journeys

- [x] **1. Audit current service paths.** Trace mounts → handlers → persistence
  → rendered views and tests. Record implementation versus verified integration
  status for every service. Verification: source inventory in `PROGRESS.md`.
- [x] **2. Repair short-link creation.** Save password/expiry/tags/force through
  validation; reject invalid input; preserve aliases and ownership; stop fetching
  destination HTML during creation. Verify against isolated MongoDB: create,
  duplicate/force, password, expiry, redirect, click history and analytics.
  Depends on 1. Files: validators, URL controller, focused integration tests.
- [x] **3. Finish creation UX.** Visible destination label, accessible advanced
  disclosure, pending/error/success states, no duplicate submissions, usable
  copy/QR path. Preserve current user performance changes. Verify real browser
  desktop/mobile flow and Smart Bio regressions. Depends on 2. Files: existing
  My Links EJS/browser/CSS plus focused browser regression.
- [ ] **Checkpoint:** focused regressions and production build pass; record
  screenshots and actual remaining failures before widening changes.
- [ ] **3a. Establish a passing regression baseline.** Investigate full Jest
  failures/OOM, Smart Bio preview stylesheet cancellations, and test-run login
  rate-limit interactions. Fix the responsible harness or application behavior
  with reproductions; preserve working Smart Bio. Do not loosen production
  limits for tests. Depends on 1. Verification: separate suites complete and
  browser publishing/assets pass before broader shared UI changes.
- [ ] **4. Remove misleading intelligence.** Replace assistant's hard-coded
  impression bands/viral promises and unsourced sponsorship benchmarks with
  explicit heuristic/unavailable states. Preserve response compatibility where
  possible. Verify API and rendered labels with missing credentials.
- [ ] **5. Resolve service entry points.** Audit CRM collaboration route versus
  actual CRM UI/API, upload UI versus image-only contract and service metadata.
  Fix one entry journey at a time; test routes and authorization.

- [~] **Smart Bio preservation and creator actions:** preserve revisioned
  drafts/published snapshots, templates, previews, redirects and analytics.
  Browser verification covers all 38 template preview stylesheets and the
  complete creator-to-public mobile journey. The authenticated assistant now
  has focused, revision-checked draft actions for links, ordering, template and
  design; these cannot publish. AI page generation, CRM/Creator Pages
  attachments, richer template layouts and central event unification remain
  open. Next: create a real AI configuration preview using configured AI
  infrastructure, then deepen template layout distinction by creator use case.

## Phase 2 — Titi and Creator Pages

- [x] **6. Link management correctness:** edit destination/security, archive,
  favorites, tenant-scoped server search/pagination, copy/share and QR exports.
  Verify each as a separate journey, including unauthorized access. Add UTM
  controls only inside optional settings; preserve query strings on redirect.
  Depends on 2–3. Review `/u/:handle` Smart Bio fallback collisions first.
  Verified locally with focused MongoDB/Jest and Chromium journeys at mobile and
  desktop sizes. Existing legacy security values remain unknown; older records
  are explicitly flagged for owner review rather than backfilled.
- [~] **7. File storage contract:** inspect existing Bio media/storage adapter;
  choose compatible object storage without provisioning paid services. Define
  metadata/ownership, limits, MIME+signature validation, signed private access,
  orphan cleanup and download event semantics. A validated local-development
  adapter, per-user 200 MB quota and owner-only downloads are implemented.
  Production object storage and signed URLs remain blocked pending a configured
  provider. Depends on 5.
- [~] **8. File sharing:** PDF/image/ZIP/OOXML upload → saved metadata → public
  token download; multiple uploads, rename/delete, private owner access and
  download counters are implemented locally. Previews, password protection,
  expiry, production object storage and content scanning remain open. Test
  anonymous and cross-account access.
  Depends on 7. Preserve existing upload routes and records.
- [x] **9. Creator Pages editor decision:** compare Editor.js, Tiptap, Lexical
  and BlockNote on EJS integration, accessibility, bundle, block support,
  maintenance and current licenses. **Decision: Tiptap core + StarterKit** for
  rich text over JSON blocks; its official docs support framework-free use and
  state the OSS editor is MIT licensed. EJS is compatible. This repository had
  no browser JS bundler, so this cycle added a narrowly scoped build entry
  before installing the editor. Editor.js has a natural block JSON shape and Apache-2
  license, but its block-tool model is a poorer fit for inline rich-text editing.
  BlockNote and Lexical both offer framework-agnostic cores, but their default
  UI/integration path is React-oriented; a custom EJS UI would add work without
  improving this first editor slice. Implemented as a bundled vanilla-JS
  integration; selected Tiptap packages and esbuild report MIT licenses.
  Sources: [Tiptap installation](https://tiptap.dev/docs/editor/getting-started/install),
  [Tiptap OSS license](https://tiptap.dev/docs/editor/getting-started/overview),
  [Editor.js license](https://editorjs.io/), [BlockNote vanilla guidance](https://www.blocknotejs.org/docs/getting-started/vanilla-js),
  [Lexical architecture](https://lexical.dev/docs/intro).
  Depends on 7.
- [~] **10. Resource publishing:** owned drafts + separate published snapshots,
  creator identity, Tiptap text/heading/link/image/YouTube/table/checklist blocks,
  slash commands, undo/redo, autosave, preview and anonymous public pages are
  implemented and browser verified. Drag reordering, design templates,
  CTA/button blocks, lead capture, Titi/Smart Bio attachment and central
  analytics events remain open. Depends on 8–9; keep Smart Bio records separate.
- [ ] **Checkpoint:** public lead magnet can be created, downloaded and linked
  from Smart Bio; visitor account is unnecessary; edits stay private until publish.

## Phase 3 — Assistant that performs verified actions

- [~] **11. Tool registry:** use existing Zod + CommonJS with JSDoc types;
  authenticated actor/workspace context, schemas, permission/risk metadata,
  structured results and execution audit. Initial authenticated endpoint and
  registry now expose `shorten_url`, `list_links`, `list_files`,
  `list_resource_pages`, `create_resource_page`, `edit_resource_page`,
  `get_smart_bio`, `update_smart_bio_draft`, `add_bio_link`,
  `reorder_bio_links`, `change_bio_template`, and `update_bio_design`. Draft
  tools enforce owner scope;
  upload/publish tools remain unavailable until file-byte and approval flows
  exist. Authenticated URL creation reuses its existing controller business
  path. Audit log persistence and model-driven tool calling
  remain open. Test validation, denial and real action results. Depends on 2, 6.
- [ ] **12. Assistant execution:** evaluate existing OpenAI client tool calling
  before adding Vercel AI SDK/LangGraph/Mastra. Bounded steps, saved tool runs,
  idempotency, cancellation/error recovery and honest missing-key state. Add
  Page draft tools are available; add `upload_file` and approved publishing
  after 7–10. Verify a real saved short link.
- [ ] **13. Approval previews + interface:** global panel/current-page context,
  persisted conversations and progress; bind publishing/bio updates to exact
  reviewed payload and revision. Add undo where possible. Test stale approvals,
  cross-user access, cancellation and publication denial. Depends on 11–12.

## Phase 4 — Creator business and authorized messaging

- [~] **14. Creator CRM foundation and transactions:** CRM reads persisted
  records without seeding invented brands, deals, invoices or media-kit
  metrics. Dashboard separates expected active deal value, payments received
  and outstanding invoice balances by recorded currency; new records default
  to INR while historical currency remains explicitly unknown. The contact
  slice adds owner-scoped profiles, company association, tags, custom fields,
  consent provenance, activity, bounded search/pagination, CSV import/export
  and duplicate-email rejection. Deal records capture stage history, pipeline
  type, priority, expected close date and lost reason; stale open deals are
  indicated. CRM follow-ups create actual owner-checked Task records. Invoice
  payments use an atomic partial-payment ledger and preserve expected versus
  received revenue. Private proposal drafts and CRM read/write assistant tools
  now use the existing Creator Pages and Task services; no proposal is
  published and AI-created contacts default to unknown consent. No existing
  CRM records were deleted. Mongo/Jest verifies 6 suites / 43 tests; Chromium
  verifies the end-to-end creator flow including a persisted stage transition,
  CSV and mobile layout. Still open: contact merge, attachments,
  custom pipeline editor and conversion history reporting, real agency
  workspaces/roles/invitations/audit, sponsorship and campaign lifecycles,
  recurring reminder delivery, full finance (expenses/retainers/GST), CRM
  automation, real AI discovery/outreach and agency client documents. Existing
  sample records cannot be reliably distinguished from edited user data and
  remain untouched for owner review. Depends on 5.
- [ ] **15. Agency tenancy:** explicit client workspaces, role checks and shared
  tasks/reporting. Migrate safely; test client isolation before agent exposure.
  Depends on 14. Missing workspace semantics must not be presented as isolation.
- [~] **16. Instagram supported workflow:** existing webhook signature checks
  and delivery reservations are present. This cycle fixes queue-unavailable
  false acknowledgements and removes the process-local retry gate; stable
  BullMQ job IDs plus the existing unique delivery reservation remain the
  deduplication path. Still open: official account authorization/app review,
  supported comment private replies, enforced message windows/opt-outs, human
  handoff and live delivery proof. Depends on 10, 14.
- [x] **16a. DM ingestion reliability baseline:** absent Redis now fails closed;
  webhook events receive stable IDs for queue de-duplication; queue exports
  expose configuration/worker state; request logs omit message text. Focused
  webhook, signature-mount, queue and send-client tests pass. This does not
  establish live provider delivery or Vercel worker execution.
- [~] **16b. DM entry and honest local draft UX:** `/services/dm-automation`
  now renders the actual EJS page. Browser drafts/simulator are explicitly
  local-only; seeded counts, fake conversion chart, fake leads and implied live
  status were removed. CSP-safe delegated events and mobile/desktop sizing were
  fixed. Chromium verifies the draft → simulated keyword reply journey with no
  provider calls. This is not a connected-account or live automation feature.
- [~] **16c. Instagram provider lifecycle:** official Instagram Business Login
  OAuth is implemented with single-use hashed state, code + long-lived-token
  exchanges, encrypted tokens, professional-account eligibility, scope capture,
  multi-account ownership, token refresh, account health and per-account webhook
  subscription. Persisted DM keyword workflows are account-scoped and paused by
  default; activation requires the actual messaging scope and webhook health.
  Incoming messages route to the connected account, enforce 24h, keyword modes,
  rate quota and idempotent delivery. Separate comment workflows select owned
  posts, fetch actual comment timestamps and enforce one private reply within
  seven days; Reels are blocked because current Meta comments webhooks do not
  support them. OAuth/simulated-provider tests pass. Live delivery, app review,
  token refresh on a real account and comment webhook eligibility remain
  unverified. Persisted opt-outs and STOP/START suppression handling are now
  implemented; consented CRM capture and human handoff remain open.
- [~] **16d. Worker and provider architecture:** Vercel/web app no longer starts
  the DM Worker. `npm run worker:dm` and a Compose `dm-worker` service run BullMQ
  separately, with concurrency, global and Redis-atomic per-account limits,
  retry jitter, dead-letter queue, heartbeat/health endpoint, graceful shutdown
  and ambiguous-delivery `unknown` records that suppress blind retries.
  `load-tests/dm-webhook.js` supports 10k/100k controlled signed events, but was
  not run: Redis and k6 are unavailable. Recovery drill, stale-DLQ reconciliation,
  production supervision and measured capacity remain open. No scalability
  claim is made.
- [~] **17. Workflow UI + platform capability map:** actual account connection,
  persisted DM drafts, pause/activate, eligible media list and separate comment
  draft UI exist; API tests enforce owner isolation. This is a simple guided
  form, not a visual node editor; React Flow/Activepieces evaluation and full
  inbox/AI/templates/agency tools remain open. Instagram is the only implemented
  provider. Facebook Messenger, X and LinkedIn are capability-labeled as
  unavailable/restricted; no unsafe browser automation or paid X API call.
  See `docs/DM_AUTOMATION_SETUP.md` for official sources, exact callbacks and
  external gates.

## Phase 5 — Central intelligence (continue Analytics 2.0)

- [~] **18. Native event coverage:** dated URL redirect visits and Smart Bio
  view/link events now share one trend in the existing analytics summary, with
  distinct series, source status and explicit 180-day Bio retention. Pre-first-
  event and expired history is null, not zero. Resource views/downloads and
  permitted DM delivery events remain open; define provenance and timezone
  rules as those sources are added.
- [x] **18a. Native event dashboard slice:** Mongo aggregation, owner-scoped Bio
  page lookup, event-baseline gaps, range filtering and three-series SVG chart.
  Browser-tested CSP, URL analysis, empty state and 390px layout; Mongo-backed
  integration test verifies persisted event counts.
- [x] **19a. Public URL analyzer foundation:** the existing authenticated
  analyzer classifies supported links and returns YouTube public counters only
  when configured. Source capabilities are documented in
  `docs/CREATOR_ANALYTICS_2.md`; provider credentials and private account data
  remain unverified.
- [ ] **19. Imports and connected accounts:** validated/deduplicated reports;
  reviewed official OAuth adapters, encrypted tokens, refresh/revocation and
  queued sync. Start with authorized YouTube/Instagram, then Meta Ads; never
  present estimates as provider metrics.
- [ ] **20. Actionable insights:** evidence-linked comparisons and creative
  analysis → CRM opportunity/task/content experiment; client report generation.
  Use background jobs for expensive analysis. Depends on 11, 14, 18–19.

## Phase 6 — India pricing and account-aware content

- [~] **21. Pricing evidence:** India Instagram Reel asking-rate cohorts have
  source/date/sample/geography/license/methodology/limitations in a versioned
  benchmark model. Keep market-size reports and creator asking rates distinct;
  add no cohort without an adequate sample. Extend platform, niche and regional
  coverage only from sourced data. See the 2026-12-17 Sponsorship cycle in
  `PROGRESS.md`.
- [~] **22. Sponsorship journey:** the first verified slice compares INR
  conservative/median/high asking rates by audience cohort, labels uncertainty,
  separates user-entered costs and agency fee, supports explicit scenario quotes,
  and creates a CRM sponsorship deal draft with evidence. The broader
  conservative/negotiation/premium ranges,
  uncertainty, rights/exclusivity/effort adjustments, packages → rate card → CRM
  opportunity; voluntary anonymized deal outcome feedback remain. Platform/niche/
  regional coverage only when evidence supports it. Depends on 14, 18, 21.
- [ ] **23. Content tools:** preserve captions routes/data while integrating
  useful English/Hindi/Hinglish platform hooks/style/CTAs into Content OS and
  assistant. Use real past metrics when available; no hashtag-volume inventions.
  Depends on 4, 12, 18–19. Decide standalone navigation after journey review.
- [~] **23a. Content Intelligence foundation:** persistent owner-scoped brand
  voice profiles, context-aware structured drafts for ideas/hooks/scripts/
  captions, platform-aware hashtag caps and explicit AI-inference provenance;
  caption drafts can be saved into the existing Content OS. A small typed
  assistant registry exposes profile, voice, caption, hashtag, hook, script and
  private draft actions. No connected-account analytics, competitor research,
  URL/media analysis, content calendar planning, or publishing is implied.
  Provider-backed generation needs `OPENAI_API_KEY`; this session had no key.

## Phase 7 — Connected workflows and measured reliability

- [ ] **24. Connected workflow slices:** lead magnet, sponsorship, acquisition
  and content growth through the shared tools. Each gets progress, preview,
  approval and error recovery tests. Depends on the relevant earlier services.
- [ ] **25. Scoped MCP:** expose selected registry tools using reviewed MCP SDK,
  scoped tokens, rate limits and audit; test hostile content and tenant isolation.
  Depends on 11–13, 15. Never expose credentials or database primitives.
- [~] **26. Reliability/performance:** startup/browser profiling and safe lazy
  loading completed locally in the 2026-12-17 cycle; production and DB profiling
  remain blocked by production DNS/access. See
  `docs/PERFORMANCE_ENGINEERING.md`. Next: inspect
  indexes/retention against representative staging data and run a staging load
  profile. Historical initial local test
  targets (NOT capacity claims): 50 concurrent dashboard users; redirects at
  100 requests/s; 5 concurrent bounded uploads; 100 queued DM jobs/minute;
  10 agent sessions with 2 concurrent provider requests. Measure p50/p95/errors,
  queue lag, memory and DB cost. Define size/latency budgets before each run;
  never load-test production without approval.
- [ ] **Checkpoint:** security/accessibility review, relevant tests/build and
  mobile/desktop verification; document external blockers. User approves any
  push, deployment, paid infrastructure or destructive operation.

## Architecture choices and risks

- Keep Express 5/EJS/CommonJS, Mongoose, Zod and BullMQ. Existing JSX does not
  establish that React powers a service. No new framework is justified yet.
- First repair uses existing dependencies only; no license changes or new cost.
- Production credentials, API review, worker hosting and object-storage choice
  are gates, not assumed working integrations. Avoid real account mutations in
  tests. Keep public publishing behind explicit user actions/agent approvals.
- Preserve pre-existing workspace edits, particularly `index.js`, My Links,
  navigation and performance tests. Never claim their changes as this cycle's.

## Phase 9 — Ecosystem integration and production readiness

- [~] **33. Cross-service audit:** verify each service against its actual route,
  model, worker and test evidence. The latest audit slice fixed production mock
  authentication/domain-verification paths, removed the legacy AI endpoint's
  development fixture success, and restricted browser CORS origins. A complete
  journey-by-journey inventory and all remaining remediation are still open.
- [ ] **34. Workspace boundary:** define a shared workspace membership and
  authorization contract before introducing agency access. Owner-scoped records
  are not equivalent to agency tenant isolation. Migrate incrementally with
  explicit owner/workspace references and cross-tenant regression tests; do not
  bulk rewrite existing user records without a reviewed migration.
- [ ] **35. Integration events and campaigns:** define versioned domain events,
  idempotency and durable retry rules; map currently measured resource, short
  link, bio, CRM, sponsorship and DM events. Choose a transactional outbox only
  after its consistency requirement is proven for an actual journey. No shared
  campaign model or causal attribution claim exists yet.
- [ ] **36. Operations readiness:** establish configured staging dependencies,
  worker supervision, backups/restore drill, observability, dependency audit,
  and API/browser/load targets. Local tests are not capacity evidence. Do not
  describe the production deployment as ready until these checks pass. The
  standalone Compose file now requires secrets, keeps database/Redis ports
  private, and configures dedicated DM/assistant worker processes; YAML parses,
  but Docker Compose validation and runtime/recovery checks remain blocked by
  the missing Compose plugin and hosting dependencies. The generic `worker.js`
  mock-completion handlers were disabled and development Compose now uses the
  actual assistant worker; its fail-loud migration guard is subprocess-tested.
- [ ] **37. Product shell:** audit current navigation and dashboard before
  replacing it. Build permission-aware search/dashboard composition only after
  services expose stable workspace-scoped contracts; preserve existing entry
  routes and actual empty states. The current URL-focused homepage no longer
  contains sample counts or sample links and uses bounded persisted metrics;
  a 30-day persisted-event chart and responsive navigation drawer now have
  Mongo/mock/browser regression coverage. Cross-service dashboard composition
  remains open.

## Phase 8 — Global assistant and tool harness

- [~] **27. Shared provider gateway:** configured OpenAI, OpenAI-compatible
  (OpenRouter/Ollama), Anthropic Messages and Gemini JSON adapters; server-side
  keys only, bounded requests, explicit provider selection, no silent fallback.
  Token call quotas and reported tokens exist. Model streaming, provider price
  accounting, fallback routing, model selection and live credentials remain.
- [~] **28. Typed tool execution:** uses the existing owner-scoped registry for
  verified Titi, Creator Pages, Smart Bio, DM draft/validation, CRM, Content
  Intelligence, sponsorship math and worker checks. High-impact resource/Bio
  publishing and Instagram keyword activation are exact-input, expiring,
  one-use approval gated. Execution audit excludes raw inputs/results; write
  retries use a 24-hour actor-scoped idempotency record. Missing tool schemas,
  agency role/workspace boundaries, file upload tools and broad analytics tools
  remain.
- [~] **29. Global UI, context and memory:** shared floating panel and full-page
  controls preserve current page state; route hints, persistent approved memory,
  conversation history, tools, execution history and provider status are
  available. Full-screen task workspace, streaming, attachments, account-aware
  context, editable memory UI in the global panel, artifact lifecycle and richer
  approvals remain.
- [~] **30. Durable assistant tasks:** separate BullMQ queue/worker, task
  persistence, checkpoints, cancellation between model/tool steps and restart
  recovery support are implemented. Requires `MONGODB_URI`, `REDIS_URI` or
  `REDIS_URL`, a configured provider and separate worker hosting. This session
  had no Redis/provider and did not run worker-failure/load tests. Cancellation
  cannot interrupt an in-flight provider/service call; task progress is coarse.
- [ ] **31. MCP server/client** — [Integration plan](tasks/plan.md) and
  [delivery checklist](tasks/todo.md). Start with a scoped remote server,
  browser consent, owned links and private Smart Bio edits. Verify publication
  approvals and revocation in each client. Transport and external client tests
  remain unimplemented. Outbound MCP connections are a separate project.
- [ ] **32. RAG, scheduled agents, custom skills, artifacts, specialized agents
  and evaluation dataset:** defer until agency workspace contracts and the
  queue/provider integrations are verified. Do not represent ordinary memory
  as document retrieval or custom skills as executable agent workflows.

## Performance engineering follow-up

- [x] Lazy-load route-specific heavy SDKs and defer assistant/chart assets.
- [x] Add local route profiling, dynamic-response Server-Timing, and a
  loopback-only synthetic burst harness.
- [x] Record throttled browser measurements and local startup import samples in
  `docs/PERFORMANCE_ENGINEERING.md`; preserve historical `performance.md`.
- [ ] Obtain reachable staging/production telemetry for real Lighthouse, API,
  database explain, Redis/worker, and sustained load measurements.
- [ ] Profile CRM/dashboard render blocking with a browser trace and make the
  next change only from the measured trace.

## Autonomous engineering

Resume the [current engineering run](docs/execution-plans/active/local-harness.md). Use the [quality scorecard](docs/QUALITY_SCORE.md) to choose a workflow with missing evidence once reproduced defects are resolved.
