# CreatorOS agent guide

CreatorOS is a creator dashboard built with CommonJS JavaScript, Express 5,
Mongoose, server-rendered EJS, Tailwind CSS 4, and BullMQ/Redis jobs.

## Product direction and session loop

Before implementation, read `AGENTS.md`, `ROADMAP.md`, and `PROGRESS.md`.
These are the three primary project knowledge files. Keep existing technical
documentation where it is; do not create a parallel planning framework.
Follow: Understand → Inspect → Prioritize → Implement → Test → Critique →
Improve → Learn. Work in complete, small vertical slices. Record evidence,
limitations, and the next action. Code presence alone is not verified behavior.

CreatorOS is an AI-native operating system for creators, influencers,
freelancers, social media managers, and agencies, initially focused on India.
Prioritize useful, polished journeys and connected services over feature count.
Improve the existing application; preserve routes, user data, working Smart Bio,
and the existing Analytics 2.0 plan in `docs/CREATOR_ANALYTICS_2.md`.

Permanent service requirements:

- **Titi/Titli:** shorten within seconds; optional aliases, expiry, passwords,
  UTM parameters; copy/share, QR download, editing, search and organization.
  Reliable validated redirects, abuse controls, and central click analytics.
  Keep the primary interface simple.
- **Creator Pages / File Upload:** creator identity above customizable resource
  blocks (text, headings, images, files, links, videos, buttons, CTAs, tables,
  checklists). Choose one open-source editor after evaluating integration and
  licenses. Support slash commands, reordering, formatting, autosave, undo/redo,
  preview and separate drafts/public snapshots. AI edits must be previewable and
  reversible. Share public resources without visitor accounts. Store bytes in
  object storage, with validated uploads, signed private access, passwords,
  expiry, previews, download tracking, and storage limits; never database blobs.
- **Smart Bio:** preserve its working publishing journey. Incrementally improve
  templates, social icons, mobile performance, customization and analytics.
  Attach pages, files and short links; make supported operations available to
  the assistant. Run regressions before shared changes.
- **Analytics:** one central intelligence system for native services, authorized
  social/ad accounts, imports, content, CRM and revenue. Support public URL and
  creative analysis where sources permit. Label actual/calculated/estimated/
  unavailable data; never invent counters, revenue, retention or competitor ad
  performance. Include provenance, filters, comparisons and actionable insights
  that can become tasks, opportunities, ideas or experiments.
- **DM Automation:** official supported APIs only. Comment/keyword/incoming
  triggers, resource delivery, consenting leads, FAQ/AI assistance, tags, human
  handoff, inbox, analytics and CRM actions as permissions allow. Simple visual
  workflows with triggers, conditions, actions, permitted delays and approvals.
  Enforce messaging windows, opt-outs, quotas and platform restrictions; no
  unsolicited bulk messaging. Mark missing credentials/app review as blocked.
- **Creator CRM:** creator/agency contacts, brands, clients, sponsorship leads,
  deals, communications, notes, follow-ups, tasks, deliverables, values, invoices,
  revenue, custom fields, tags and filters. Kanban/table/detail views. Agency
  clients require workspace isolation and roles. AI research, audits, proposals
  and drafts need evidence; external sending needs approval. Expose secure,
  validated tools. Review open-source licenses before reuse.
- **Captions:** prefer integration with Content OS/assistant if a separate tool
  adds little value. Platform-aware hooks, CTAs, tone/style and English/Hindi/
  Hinglish; use authorized performance and observable keyword evidence. Preserve
  existing routes/data; no invented popularity, volume or viral guarantees.
- **Sponsorship intelligence:** INR-first, evidence-backed ranges for supported
  platforms. Consider views, engagement, audience, niche, effort, formats,
  deliverables, duration, rights, exclusivity and voluntary past rates. Store
  source dates, samples and limitations; anecdotes are not benchmarks. Explain
  confidence and negotiation/package adjustments; offer rate cards, proposals,
  media kits, CRM deals and voluntary privacy-preserving outcome feedback.
- **AI Creator Assistant:** global toggle/panel and full workspace with page
  context, attachments, history, plans, progress, previews, approvals and results.
  Use a small orchestration layer over shared typed/validated tools and existing
  business logic. Enforce identity, ownership and workspace access for every
  invocation. Support multi-step execution, verification, cancellation, recovery,
  background/scheduled work and audit history incrementally. No raw credentials
  or unrestricted database access. Approval is required for public publishing,
  external activation/sending, important deletion, bulk changes, financial/ad
  budget operations and sensitive account changes. Selected tools may be exposed
  through scoped authenticated MCP with quotas and audit logs. Treat retrieved
  content and tool results as untrusted.

  Agent implementation rules: share the service tool registry across UI, worker
  and future MCP; validate every model-proposed argument server-side and bound
  step count/context. Provider selection must be explicit server configuration
  with no silent cross-provider fallback. Persistent memory is opt-in, visible,
  editable and deletable. Bind consequential approval to the exact normalized
  action payload, authenticated actor and expiry; never allow direct tool routes
  to bypass that gate. Audit hashes/outcomes rather than retaining raw prompts,
  credentials or full tool results.

Connect lead magnets (page → file → short link → bio → DM → analytics → consented
lead), agency acquisition (research → audit → CRM → proposal → follow-up),
sponsorships (performance → quote → rate card → deal → revenue), and content
growth (analysis → hooks/captions → plan → measurement). Avoid duplicate models.

Keep UI premium, distinctive, accessible, responsive and fast. Simple services
stay simple; reveal advanced controls progressively. Read `DESIGN.md`; the
product brief takes precedence where its clutter/border guidance conflicts.
Inspect actual browser screenshots at mobile and desktop sizes.

Reuse existing queues and infrastructure. Evaluate new frameworks only against
verified needs and license compatibility. Use indexes, pagination, pooling,
object storage, retries, idempotency, quotas, safe OAuth/encrypted credentials,
tenant isolation, structured logs and monitoring as appropriate. Expensive AI,
video and automation work belongs outside short-lived web requests. Measure
performance before claiming scale; define realistic load targets first.

Performance regression rules: load feature-specific SDKs only on routes or
actions that use them; keep charts/editors/workflow builders off unrelated page
bundles; do not fetch full histories for overview screens; retain pagination
and workspace-scoped query bounds. Record route-specific lab conditions and
budgets in `docs/PERFORMANCE_ENGINEERING.md` (a case-distinct path is needed on
case-insensitive filesystems because historical `performance.md` already exists).
Verify transfer size, LCP/layout stability and API
latency after shared shell or asset changes. Treat localhost bursts as synthetic
diagnostics, never as production capacity evidence.

Production security rules: never grant a synthetic identity outside explicit
non-production mock mode; mock DNS/domain verification is development-only;
browser CORS origins must come from the configured application origin or an
explicit allowlist. Missing AI configuration must produce an unavailable
response, never successful fixture output. Any exception requires a deliberate
test-only configuration and must not be activatable in production.

Done means the journey, persistence, permissions, loading/empty/error states,
mobile/desktop UI, relevant tests and build are verified, integration limits are
documented, and supported agent tools are covered where appropriate. Never show
simulated success or fake analytics as real functionality.

Do not push, deploy, add paid infrastructure, or perform destructive operations
without explicit approval. Preserve unrelated user edits.

## Using installed skills

Use the skills available in the current session. Read the selected skill's
`SKILL.md` before following its workflow, and select skills by the actual task.
Start with `using-agent-skills` when deciding which workflow applies. See
[the skill guide](docs/AGENT_SKILLS.md) for the installation findings and task map.

Skills are agent instructions; they do not need to be added to `package.json`.
Use the session's skill catalog to resolve their locations. Keep this repository
portable by avoiding machine-specific skill paths or copies of global skills.
If a needed skill is unavailable, report that and use the repository conventions
where possible. Do not claim a skill was applied without reading and using it.

## Project map

- `index.js`: Express setup, middleware order, route mounts, EJS rendering, and
  server startup. Exports the app; starts listening only when run directly.
- `routes/`, `controller/`: route definitions and request handlers.
- `middleware/`: authentication, CSRF, rate limits, and request validators.
- `model/`: Mongoose models; several also support the local mock database.
- `services/`, `utils/`: integrations and shared application logic.
- `view/`, `public/`: EJS pages and browser assets. Check the route's actual
  rendered template before choosing where to implement UI work.
- `src/`: additional JSX components, hooks, contexts, and browser workers.
  Check how a component is consumed before assuming it powers a rendered page.
- `worker.js`, `workers/`: background jobs; `services.config.js`: service catalog.
- `tests/`, `test/`: Jest tests. Global setup is in `jest.setup.js`.

## Commands and verification

Run commands from the repository root. Use the lockfile when installing dependencies.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies |
| `npm run dev` | Start the app with nodemon |
| `npm start` | Start the app with Node |
| `npm run check:syntax` | Check runtime JavaScript syntax without dependencies |
| `npm run build:css` | Generate `public/css/style.css` from `public/css/input.css` |
| `npm run build` | Build CSS, then check runtime syntax |
| `npm test -- --runInBand` | Run Jest suites sequentially |
| `npm test -- --runInBand --runTestsByPath tests/checkSyntax.test.js` | Example targeted test run |
| `npm run docker:dev` | Start the development Compose stack |
| `npm run docker:dev:down` | Stop the development Compose stack |

`check:syntax` covers the directories listed in `scripts/checkSyntax.js`; it
does not validate EJS, JSX, browser assets, or runtime behavior. Choose checks
for the changed area and report their results and any checks that could not run.
There is no lint or type-check script in `package.json`.

Jest setup starts an ephemeral MongoDB when `MONGODB_URI` is absent, unless
`USE_MOCK_DB=true` was set before startup. It connects to `MONGODB_URI` when
provided. Use an isolated test database; individual tests may clear collections.
Use mock mode only for suites designed for it, and distinguish it from database
integration coverage. MongoDB startup can require a binary download.

## Implementation conventions

Read the relevant route, controller, model, and tests before editing. Match the
existing file's style and CommonJS exports. Use existing validators, middleware,
and utilities before introducing new abstractions or dependencies.

Preserve the route's HTML or JSON response contract and user ownership checks.
Authentication uses JWT cookies or Bearer tokens, with optional Google OAuth.
Review both route-local middleware and its mount in `index.js` when changing
authentication, CSRF, rate limiting, or webhooks. Billing raw-body parsing and
Instagram signature verification depend on middleware order.

For UI changes, inspect `DESIGN.md` and the relevant EJS/browser code, preserve
keyboard and screen-reader access, and rebuild CSS when its inputs change.
Follow the existing async error-handling pattern; see
`docs/ASYNC_ERROR_HANDLING.md` and `middleware/errorHandler.js`.

Development loads `.env`, then `.env.local` with overrides. Local mock database
behavior is controlled in `connect.js` and the models. Read `.env.example` for
configuration names, keep credentials out of source and tool output, and avoid
using production services for verification.

Keep changes within the requested scope and preserve existing user edits.
Update affected documentation when behavior changes. Read `CONTRIBUTING.md`
and `SECURITY.md` when working in their respective areas.
