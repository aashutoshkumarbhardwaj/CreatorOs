# CreatorOS product requirements

CreatorOS is an AI-native operating system for creators, influencers,
freelancers, social media managers, and agencies, initially focused on India.
Prioritize useful, polished journeys and connected services over feature count.
Improve the existing application; preserve routes, user data, working Smart Bio,
and the existing Analytics 2.0 plan in `docs/CREATOR_ANALYTICS_2.md`.

Permanent service requirements:

- **Titi/Titli:** shorten within seconds; optional aliases, expiry, passwords,
  UTM parameters; copy/share, QR download, editing, search and organization.
  Reliable validated redirects, abuse controls, and central click analytics. Optional Super Link offers mobile app handoff with an exact web fallback; device and browser restrictions remain explicit.
  Keep the primary interface simple.
- **Creator Pages / File Upload:** creator identity above customizable resource
  blocks (text, headings, images, files, links, videos, buttons, CTAs, tables,
  checklists). Choose one open-source editor after evaluating integration and
  licenses. Support slash commands, reordering, formatting, autosave, undo/redo,
  preview and separate drafts/public snapshots. AI edits must be previewable and
  reversible. Share public resources without visitor accounts. Store bytes in
  object storage, with validated uploads, signed private access, passwords,
  expiry, previews, download tracking, and storage limits; never database blobs.
  Page bodies allow100 words on free plans and500 on current paid plans, with no
  minimum. Resolve this from the owner's stored subscription in every save and
  publish path, including agents. Descriptions keep their separate500-word limit.
  Preview and published readers paginate at approximately100 words in the same
  region; preserve indivisible tables and list items even when longer. Show no
  pager for short content; keep all text readable without JavaScript.
  Save through one revision-checked editor queue. Preserve pending edits before
  debounce in bounded, owner/page/tab-scoped device recovery for7 days; never
  label a device copy as cloud-saved. Failed saves keep edits and expose retry,
  download, and explicit cloud/local conflict review. No automatic publication.
  Do not silently evict another unexpired recovery copy when storage is full.
  Put creator profile and social controls above page title, short description
  and body. Keep name/username compact and show up to six unique icon links,
  including a website, in preview and public readers at every viewport size.
  Use compact28px icon targets directly below and aligned with the username;
  wrap within the identity column when space is limited.
  Older larger custom selections stay stored and may shrink without growing;
  unrelated edits remain saveable, but publication requires six or fewer.
  Reconcile lost save acknowledgements and independent draft fields against the
  owner's current revision. Rich content and profile selection are atomic;
  same-field conflicts preserve both copies for in-place review. Retain
  independent remote changes when choosing local. Serialize resolution actions
  and require a new publish review after synchronization changes displayed data.
  Preserve older oversized bodies and allow incremental shortening; reject growth
  and publication until within the limit. Never silently truncate stored content.
  Keep CreatorOS credits at the bottom of short readers, following longer content.
- **Smart Bio:** preserve its working publishing journey. Incrementally improve
  templates, social icons, mobile performance, customization and analytics.
  Real draft links open their saved destinations without analytics. Expanded
  and saved previews default to phone width, including Full screen. Optional
  Super Link follows draft/public snapshot boundaries.
  Attach pages, files and short links; make supported operations available to
  the assistant. Run regressions before shared changes.
- **Shared social profiles:** Settings owns up to 60 validated public HTTPS
  profile URLs. Smart Bio and Pages remember successful additions for reuse.
  Pages inherit up to six defaults unless the creator chooses page-specific icons;
  Settings and Smart Bio retain their own limits. A website shares the six-icon
  page budget. Unselected library options do not count as visible page icons.
  Empty legacy drafts inherit too. Icons sit horizontally below name/username
  and open the exact account destination. Explicit Settings removals must not
  reappear through unchanged older drafts. Preserve intentional hidden selections.
  Settings changes never republish existing public snapshots. Publishing an
  inherited draft requires saving the displayed, current defaults first.
  Creator Page publish confirmations must flush the editor's existing save queue
  and send the current draft version. A failed save or edit during that save
  blocks publication; a missing/stale publisher bundle requests reload. Keep
  the explicit confirmation and optional AI SEO choice.
  A shared searchable picker must recover owner-stored profile/block links and
  page text links through explicit, source-paginated import even when Settings
  is already configured. Keep Saved separate from unselected discoveries. New
  valid draft destinations are remembered without injecting unreviewed icons
  into the same draft or reviving Settings removals. Both editors and Link Library
  reuse the central list; Settings supports edit/remove. See [shared library](SHARED_LINK_LIBRARY.md).
- **Integrations:** expose client setup, server/permission details, read-only
  discovery handshake, real authorizations, disconnect, copyable prompts and real
  activity. Distinguish configuration, verified handshake and authorized clients;
  do not fabricate online status, latency or events. Preserve scoped consent and
  exact-payload approval. Missing configuration must remain visibly unavailable.
  MCP consent must show the actual signed-in account and five permission groups,
  with global/group selection and individual review of only requested scopes.
  Ongoing access is explicit and optional; group presentation must not expand
  grants or replace the separate approval for consequential actions. Preserve
  native consent submission when enhancement scripts are unavailable.
- **Analytics:** one central intelligence system for native services, authorized
  social/ad accounts, imports, content, CRM and revenue. Support public URL and
  creative analysis where sources permit. Label actual/calculated/estimated/
  unavailable data; never invent counters, revenue, retention or competitor ad
  performance. Include provenance, filters, comparisons and actionable insights
  that can become tasks, opportunities, ideas or experiments.
  Give Overview, Links & traffic, Smart Bio, Pages & files, analyzer and speed
  separate useful reports. Native period/account/link filters, refresh, export
  and history must agree. Keep period events separate from lifetime counters;
  missing history/source failures stay unavailable rather than zero. Do not
  expose global operator telemetry as creator data. Bound owner-scoped reads,
  summaries and caches; avoid unsolicited polling. See [analytics operations](ANALYTICS_WORKSPACE.md)
  for retention, provenance and the staging capacity verification contract.
- **DM Automation:** official supported APIs only. Comment/keyword/incoming
  triggers, resource delivery, consenting leads, FAQ/AI assistance, tags, human
  handoff, inbox, analytics and CRM actions as permissions allow. Simple visual
  workflows with triggers, conditions, actions, permitted delays and approvals.
  Enforce messaging windows, opt-outs, quotas and platform restrictions; no
  unsolicited bulk messaging. Mark missing credentials/app review as blocked.
  Keep the overview compact with three recorded summaries, trend provenance,
  searchable/filterable automation rows, public-comment replies, audience and
  safety/account views. Status switches pause or open the saved activation review;
  they cannot bypass approval. Retain templates, inbox/chat tools and the separate
  local simulator. Mobile layouts preserve table semantics and touch targets.
- **Creator CRM:** creator/agency contacts, brands, clients, sponsorship leads,
  deals, communications, notes, follow-ups, tasks, deliverables, values, invoices,
  revenue, custom fields, tags and filters. Kanban/table/detail views. Agency
  clients require workspace isolation and roles. AI research, audits, proposals
  and drafts need evidence; external sending needs approval. Expose secure,
  validated tools. Review open-source licenses before reuse.
  Keep summaries, follow-ups and grouped lanes tied to actual CRM records. Preserve
  stages, currencies, profiles, custom fields, raw text and unchanged consent
  provenance during edits. Clearing optional values must persist; unknown currency
  must not be silently reassigned. Private agent edits require owner/relationship
  checks and current versions. Do not implicitly expand financial write permissions.
- **Captions:** prefer integration with Content OS/assistant if a separate tool
  adds little value. Platform-aware hooks, CTAs, tone/style and English/Hindi/
  Hinglish; use authorized performance and observable keyword evidence. Preserve
  existing routes/data; no invented popularity, volume or viral guarantees.
  The studio keeps compact controls beside editable draft angles, active-draft
  tag/CTA insertion, current editing budgets and private full-text Content OS
  saves. All offered presets remain editable after saving. Provider selection
  stays on the server; Hugging Face uses an exact operator-approved model/provider
  pair with no automatic rerouting. Device history is opt-in and clearly states
  whether it stores generation results or edited work. Failures preserve edits;
  retries must not create duplicate saved drafts.
- **Content OS:** maintain a responsive five-stage production board, real summary
  counters, sponsor/due/search/platform/folder filters and editable four-step
  checklist progress. Retain calendar, ideas, scripts, folders, AI and integration
  views; keep scheduled/published records accessible. Browser and agent edits use
  current versions to prevent lost changes. Date editors must round-trip the
  creator's local time to the same stored instant. Expose validated owner-scoped
  draft/folder tools through the assistant and MCP, while preserving reviewed
  scheduling and publishing. Exports must select a specific item and label payload
  downloads honestly rather than claiming an external connection or delivery.
- **Sponsorship intelligence:** INR-first, evidence-backed ranges for supported
  platforms. Consider views, engagement, audience, niche, effort, formats,
  deliverables, duration, rights, exclusivity and voluntary past rates. Store
  source dates, samples and limitations; anecdotes are not benchmarks. Explain
  confidence and negotiation/package adjustments; offer rate cards, proposals,
  media kits, CRM deals and voluntary privacy-preserving outcome feedback.
  The calculator keeps a compact account/deliverable form beside a quote card
  with anchor, range, effective CPM, breakdown and source notes. Preserve manual,
  evidence and heuristic distinctions in the UI and exports. Reset synchronizes
  all platform controls; changed inputs invalidate old quote actions. Optional
  campaign duration is saved as context only, never an implicit rate multiplier.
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
stay simple; reveal advanced controls progressively. Read [the design specification](../DESIGN.md); the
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

Workspace navigation must give immediate accessible feedback while a native page
request is pending, preserve modified clicks/downloads, browser history and
unsaved-edit confirmation, and clear loading state after arrival or cancellation.
Skeleton geometry must match the destination content. Loading presentation must
never gate native navigation, requests or ready-data rendering on animation
frames, a timer, minimum duration or animation completion. Cosmetic animation
respects reduced-motion preferences; cancellation cleanup may use a zero-delay
task but must never schedule data work or navigation.
Initial Content OS rendering reuses safely escaped owner-scoped response data;
refreshes after mutations still read current versions. Authentication is checked
afresh on every request and private HTML/bootstrap data remains `private, no-store`.
Legacy Vercel build configurations explicitly emit public static assets before
the function fallback. Version changed shared CSS/JS URLs together so existing
browser caches cannot mix old loading behavior with new markup.
Shared shell stylesheets must be discovered in the document head before content
paints. Never bypass stylesheet readiness with a fixed timeout. Workspace anchors
must keep native document navigation; do not cache private HTML in an app-managed
page cache, replace panes or replay scripts to simulate navigation. A returning
or expired session must follow the normal server authentication path. Keep
loading feedback visible for a normal pending request and clear it after a
canceled departure or restored tab without imposing a minimum duration.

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


## Public discovery and customer proof

- Public feature guides describe actual capabilities and setup requirements;
  authenticated service routes remain private. Use the configured public origin
  consistently for canonical/share metadata, published Bio URLs and sitemaps.
- The root sitemap index must discover all bounded published-content shards.
  Exclude drafts and published SEO opt-outs, use publication dates only and
  return a retryable error when persistence is unavailable. Do not invent dates.
- Keep auth/workspace/error routes noindex in addition to real authorization.
  Do not rely on robots directives to secure private information. Cacheable
  form-free marketing GETs must not issue visitor-specific cookies.
- Customer examples and testimonials require approved display content and
  publication permission. Never mine private records or invent endorsements.
  Omit the customer rail when no approved material exists. Demonstration product
  screenshots must be identified as demonstrations, not customer proof.
- See [public SEO operations](SEO.md) for origin setup, customer schema and the
  authorized hosted verification/Search Console handoff.
