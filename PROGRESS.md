# CreatorOS progress

## Sponsorship automatic estimates and AI review

- Replaced the default benchmark-only dead end with automatic benchmark/metric selection.
  Nine platforms and all16 formats now produce labeled ranges with audience size or
  average views, without requiring a manual quote. Empty metrics prompt for input.
  Explicit benchmark/manual modes, source provenance and duration context remain.
- Added authenticated, rate-limited AI advisory reviews through the configured gateway
  and per-creator usage accounting. Shared assistant/MCP schemas accept Threads,
  performance metrics and duration. MCP review requires AI and finance scopes.
  Reviews preserve calculated amounts and report missing/invalid provider responses.
- 134 checks/five Jest suites and seven Chromium journeys passed. Build259 and
  route inventory360 passed. Covered saving, isolation, quotas, actual agent tool
  invocation, copy/download/CRM, public calculation, stale actions, errors, seven
  viewport widths and dark mode. Provider responses were mocked, never paid calls.
- Local implementation only. Live inference, production deployment, native agent
  connection and physical-device verification remain pending. See the
  [execution plan](docs/execution-plans/active/sponsorship-automatic-estimates.md).

## Production Instagram configuration warning

- Approved follow-up PR1663 is open; diagnostic source1aacdae is deployed with
  Production settings. CI retains the recorded ten failing suites/19 tests;
  Instagram suites pass. Accepted tester retry now identifies business identity
  discovery as the failure, after token inspection succeeds. No account storage
  is verified. Field-specific refinement passes108 tests/eight suites and build269;
  independent review accepted. Current Facebook session lacks app-admin setup
  access. No identities, portfolios or permissions were invented or bypassed.

- Accepted tester retry reached the real OAuth callback, which logged
  `INSTAGRAM_PROVIDER_INVALID_RESPONSE`; a stored account is not verified.
  Isolated negative cases reproduced14 indistinguishable validation failures.
  Added fixed operation/validation codes without provider payloads or changes to
  validation.105 tests/eight suites, build269 and independent source review pass.
  Diagnostic publication/deployment and a new real connection retry are pending;
  this change does not yet establish the external failure's exact cause.

- Follow-up: PR1661 was already merged by the owner. Read-only Atlas audit found
  zero documents in all five encryption-dependent Instagram collections; no
  records, keys or cluster settings were changed. External queues/backups remain
  unverified. The owner saved the key privately; runtime accepts its format.
  Corrected the exact Instagram callback and redeployed the same merged source:
  live diagnostics now return `ready: true`. Both apex and www still return200.
- Split Google callback configuration by environment, preserving Preview. After
  the owner saved the exact callback on the matching Google client, real Google
  login returned to the authenticated apex dashboard. Connect Instagram opened
  the correct Meta app/configuration/callback and official Instagram sign-in.
  Tester authorization, secure stored-account metadata and live integration
  remain pending. [Production audit](docs/review/instagram-readiness/PRODUCTION_AUDIT.md)
  records CI failures, Redis/worker gates and the disclosed key-inspection issue.

- Authenticated Vercel audit confirmed missing Configuration ID and token key;
  existing App ID/Secret/callback/verify-token names are present. Added the supplied
  public Configuration ID to Production. No shared variables or local key found;
  owner unsure of previous key, so no key was created/replaced. Deployment was
  current mainc59631c; warning was not caused solely by stale source.
- Removed apex→www routing so the registered callback responds directly. The
  separate www redirect save was rejected by approval review, canceled, and the
  owner chose both hosts serving Production. Public HEAD checks confirm both200,
  direct callback/webhook400 without parameters and preserved old host200.
- Shared actual validator now drives SSR, authenticated no-store diagnostics and
  Connect; field-specific missing/invalid results replace the static stale-query
  warning. Legacy mode shares common validation; encryption remains strict and
  unchanged.90 tests/eight suites, three isolated browser journeys, build269 and
  inventory371 pass; independent source/visual review accepted. Corrected source
  publication/deployment and real Meta login remain pending. [Evidence and secure
  key instructions](docs/review/instagram-readiness/README.md).

## Production domain and Instagram Unified Login — local implementation

- Isolated worktree `codex/production-domain-instagram` preserves unrelated work.
  Canonical runtime/SEO/MCP defaults now use creatorstool.in; redirects are gated
  because live HEAD checks found Vercel apex→www, including the webhook. New hosted
  contact/deletion URLs still return404. No deployment or secrets changed.
  The user authorized publication of the scoped PR; skills/configs stay excluded.
  PR1660 conflict follow-up merges main87c6b1d, preserving both documentation
  additions and all32 defect records. Build268, inventory370 and29 focused checks
  pass after resolution; compact profile source remains identical to main.
- Added Meta Unified Login with Facebook configuration, assigned assets, actual
  system-user token metadata, encrypted storage, per-account legacy dispatch and
  staged migration. Browser-bound state, exact callback host, permission-specific
  activation, reconnect checks and restricted app-role test access are explicit.
- Signed ingress retains both aliases and DB-free GET; bounded batches await
  durable enqueue. Inbox synchronizes encrypted incoming/automated/reviewed manual
  replies, tags, custom fields and handover. Acceptance differs from MID read
  receipts. Public legal/lifecycle processing has scoped data deletion with job
  waiting, authorization locks and version-checked reconnect writes.
- Independent source and settled visual reviews accepted after fixing lifecycle
  subject/reconnect races, missing manual job scope and stale OAuth upserts.
  173 checks/21 Jest suites (one existing skip), five final Chromium journeys
  across two isolated groups, build268 and inventory370 pass. Local results and retained failures are in [evidence](docs/review/domain-instagram/README.md).
  Two older browser tests fail unchanged main; no test disabled or production gate
  weakened. Provider tests use a simulator; live Meta/Google login, production
  settings, exact lifecycle subjects, cloud worker and capacity remain unverified.
- [Rollout/App Review package](docs/INSTAGRAM_UNIFIED_ROLLOUT.md) includes exact
  Vercel variables, public app/configuration IDs, callback URLs, manual actions,
  feature status and rollback. Skills/local configs stay excluded.

## Compact Creator Page social icons

- Reduced circle targets44→28px (36%) and symbols20→14px. The row now begins
  directly below and aligned with username, wrapping in the identity column;
  avatar stays top-aligned. Shared CSS versions updated for preview/public.
- Baseline layout test failed, then8 browser journeys passed, including both
  48-template/five-width loops, resizing, exact destinations, keyboard, disclosure,
  Settings reuse and publish guards. Build257/inventory359 and source syntax pass.
  Independent source/paired visual review accepted without findings.
  [Plan](docs/execution-plans/active/compact-page-profile.md) and
  [comparison](docs/review/compact-page-profile/README.md). Isolated PR based on merged PR1658; no deployment. Sponsorship work, skills and
  local agent configs are excluded.

## Creator Page profile consistency and safe retries

- Moved profile/social setup above page title, introduction and content. Grouped
  name/username beside the caret for a 2px gap; dedicated wrapping icon row retains
  44px targets. Reproduced a cosmetic-filter collision with the old generic class
  and replaced it with a named resource navigation component. Public deployed
  assets matched baseline; private production pages were not accessed.
- Six visible page icons, including a website, are enforced in UI/service/publish
  paths. Settings 60/Smart Bio 15 stay separate. Larger legacy custom selections
  remain stored and can save/shrink; readers show six and publication requires six.
- Reproduced database commit/lost reply→stale 409. Matching/disjoint changes now
  reconcile against owner-checked latest drafts. Same-field conflicts retain both
  copies for in-place review; Restore preserves independent remote fields even
  after reload. Serialized resolution controls close a delayed-response race.
  Synchronization that changes displayed data requires another publish review.
- 57 checks/six Jest suites and 29 distinct browser journeys passed across isolated
  groups, including all 48 templates in both services at five widths, eight preview
  widths, lost replies, concurrent edits, legacy links and recovery. Independent
  source/paired visual review accepted; build 257/inventory 359 and scoped syntax/
  whitespace checks passed. [Plan](docs/execution-plans/active/page-profile-consistency.md)
  and [evidence](docs/review/page-profile-consistency/README.md).
- Follow-up to merged PR #1657; publication of this scoped PR is authorized. No deployment. Unrelated sponsorship edits
  in this shared checkout are preserved. Skills/configs remain excluded. Native
  installed filters, devices and hosted concurrent editing remain unverified.

## Creator Page saving, recovery and reader pages

- Reproduced hidden503 errors and loss before the800ms autosave. Removed competing
  enhancement writes; one versioned queue now reports session/storage errors and
  retains edits through reload. Device recovery is immediate, bounded and scoped
  to owner/page/live tab, with retry/download and explicit restore/keep-cloud.
  Original copies survive failed replacements and cloud saves. Publish approval,
  saved-profile selection and private/public snapshots remain intact.
- Enforced100 body words for free and500 for current paid accounts in shared
  save/publish services. AI generation uses the same owner allowance before page
  creation. Descriptions retain500 words; older long drafts can shrink without
  truncation. Shared rich-document pagination replaces the same preview/public
  region, approximately100 words per page, with no extra data reads and usable
  no-JS/missing-asset fallback. Long list items/tables remain whole.
- 58 checks/six Jest suites and ten final recovery Chromium journeys passed;
  three profile/header and four isolated library journeys also passed. Review corrected cloned-tab keys,
  cloud continuation, list semantics, early input, source retention and ignored
  copy history. Independent paired visual review accepted. Build/syntax257 and
  inventory358; intermediate failures/limitations retained in evidence.
- [Operations](docs/CREATOR_PAGE_RECOVERY.md), [plan](docs/execution-plans/active/creator-page-save-recovery.md)
  and [evidence](docs/review/creator-page-save-recovery/README.md). Prior profile
  header changes are preserved on `codex/profile-header-disclosure`. The user
  authorized one PR for both changes; no deployment, real user DB access or hosted
  durability claim. Skills/configs remain excluded.

## Social icon row and creator-description chevron

- Matched the marked profile area: icon-only direct social links below identity,
  compact44px targets and a caret beside the name. One small shared controller
  handles preview/public show-hide, keyboard and accessible labels. Empty
  descriptions hide/disable the caret; text selection does not collapse it.
  Glass artwork, saved selections and publish/save rules remain unchanged.
- 26 backend checks/two suites and three combined browser journeys passed,
  covering seven widths, exact destinations, keyboard, clear/restore, reduced
  motion and existing profile/publication flows. Build/syntax256, inventory358
  and independent source/settled visual review passed. Initial reveal captures
  were replaced with readable settled text/caret evidence; no app delay added.
  [Plan](docs/execution-plans/active/profile-header-disclosure.md) and
  [screenshots](docs/review/profile-header-disclosure/README.md).
- Local branch `codex/profile-header-disclosure` preserves the prior saved-profile
  sync work. No push, deployment or real user data. Hosted/device checks remain
  outside local verification; skills/configs remain excluded.

## Universal social profiles and reusable link library

- Added owner-scoped, source-paginated import from Bio profile/block/legacy links,
  Page profiles/text links and shortened-link destinations. Newly added validated
  draft links are remembered; unchanged links never resurrect Settings removals.
  One searchable checkbox picker now serves Settings, Bio, Pages and My Links.
  Settings supports URL editing/removal; drafts keep their own icon selection.
  Public icons remain horizontal below name/username, inline and directly linked.
  Published snapshots, glass reader styling and save-before-publish approvals
  are preserved. See [operations](docs/SHARED_LINK_LIBRARY.md).
- Fixed review findings: missing CSRF meta in three consumers, unsaved candidates
  shown as Saved, raw/normalized creation divergence and newly remembered links
  feeding unreviewed icons back into empty Bio drafts and blocking publication.
  Final independent source and paired visual review accepted these corrections.
- 47 checks/five Jest suites and ten combined Chromium journeys passed, plus
  one matching capture/import replay. Covered real new-URL imports in all three
  consumers, owner/CSRF/revisions, paging, removals, limits/conflicts, exact
  destinations, mobile/dark/keyboard, normalized create and link-only publishing.
  Build/runtime syntax256, changed browser syntax and inventory356 passed.
  One intermediate combined run had two transient Settings assertions; isolated11
  and final combined46/47 passed, with raw logs retained for recurrence analysis.
- Forty simultaneous public GETs preserved exact counts, and a100-request warm
  HTTP probe checked normal public reads without library dependencies. These are
  diagnostics, not10,000-user certification. The guarded staging script is parsed,
  not executed; hosted capacity/devices remain unverified. [Plan](docs/execution-plans/active/universal-social-library.md)
  and [evidence](docs/review/universal-social-library/README.md).
- Local branch `codex/universal-social-library`; no push or deployment. Analytics
  PR1650 remains separate. Skills and local agent configuration remain excluded.

## Analytics usability, useful reports and bounded reads

- Reproduced repetitive tabs and partial date refresh, then replaced the page
  with six distinct creator reports: Overview, Links & traffic, Smart Bio,
  Pages & files, Link analyzer and Page speed. Compact hierarchy, one selectable
  chart, period metrics, bounded rankings and collapsed lifetime context replace
  the repeated card wall. Native/keyboard/history navigation, scoped filters,
  Refresh/CSV, selected Bio Details and real resource destinations now agree.
- Replaced full-history transfers and automatic polling with owner-first Mongo
  aggregates, bounded source concurrency/rows/timeouts, same-key coalescing and
  a bounded15-second cache with optional Redis. Eight distinct active builds
  per process cap overload; retryable503 avoids an unbounded wait queue. Added
  the Post Creator-owner index. Fixed UTC/retention and User-versus-Creator
  ownership; source failure, unknown history and zero remain distinct. Version2
  Bio lifetime counters remain unavailable instead of displaying false zeros.
  Global operator telemetry is administrator-only; creator speed explains its
  missing owner data. No unsupported provider/demographic metrics are invented.
- Local checks:60 tests/ten Jest suites and twelve final functional Chromium
  journeys passed, plus one temporary paired visual-capture check. Six analytics
  journeys, two dashboard and four Bio profile regressions cover seven report
  widths, keyboard/history, no-JS, dark/reduced motion, scoped export, submissions
  pagination, exact destinations, pending/error/retry and no duplicate initial
  reads. Build/syntax256 and inventory355 passed. Independent source findings
  corrected; final independent source and paired visual review accepted.
- Disposable200-link/50,000-event helper workload: database replies fell from
  114,273,055 to110,000 bytes across25 builds; p95 600.88→78.08/67.49 ms in two
  final repeats. These are local diagnostic samples. Ten-thousand same-key
  promise coalescing is not10,000-user capacity. The guarded staging workload
  and monitoring/stop/rollout plan are prepared but not executed. Live Redis,
  hosted latency/capacity, providers and devices remain unverified.
- [Operations](docs/ANALYTICS_WORKSPACE.md), [plan](docs/execution-plans/active/analytics-usability.md)
  and [visual/test evidence](docs/review/analytics-usability/README.md) record
  reproduction and limits. The broader legacy Bio drag test fails identically
  on unchanged baseline; no Bio runtime fix or unrelated test rewrite was added.
  Prepared on `codex/analytics-usability` for a user-requested PR; no deployment.
  Skills and agent configurations remain local and ignored.

## Public SEO, complete feature discovery and landing page

- Rebuilt the landing page around real product previews, fourteen feature guides,
  connected creator workflows, agent permissions and native FAQs. Preserved
  CreatorOS paper/ink/teal, responsive layouts and honest demonstration labels.
  Added a consent-filtered manual customer rail; it stays omitted until approved
  names, quotes and public URLs arrive. No invented endorsements or private-data
  scan. [SEO setup](docs/SEO.md) includes the approved-content schema.
- Root sitemap index now discovers all bounded published Bio/Creator Page shards
  plus product guides; real publication dates replace invented daily/draft dates.
  Published opt-outs/drafts remain excluded, errors return retryable 503, origins
  and canonical/social metadata agree, and private/error routes are noindex.
  Cacheable form-free GETs issue no visitor cookie; login and all state changes
  retain CSRF. Existing ownership/publication approvals remain intact.
- Final local checks passed: 61 tests/six Jest suites, six combined Chromium
  journeys at nine widths, build/syntax254, route inventory355 and documentation,
  JSON and whitespace checks. Independent source/paired visual review accepted
  after correcting domain divergence, cookie/cache interaction and a nonworking
  legacy effect control. Final touch targets/contrast/focus refinements are
  browser-covered. Copy lint0/0; broader Taste audit remains FAIL26/20warnings
  and is not claimed passed. [Evidence/limits](docs/review/public-seo-landing/README.md)
  and [plan](docs/execution-plans/active/public-seo-landing.md).
- Branch `codex/public-seo-landing` remains local/uncommitted; no push, deployment
  or Search Console action. Skills/local configs remain ignored and installed.
  Other workspace-shell edits observed during handoff remain untouched and are
  outside this SEO validation. Approved customer material and authorized hosted
  indexing/field performance checks are the remaining handoff work.


## Styled first paint, idle navigation and sidebar spacing

- Reproduced a 260 ms partial-navigation CSS race (shortener exposed without its stylesheet) and an indefinitely pending fetch leaving the dashboard busy. Removed private HTML caching, partial page swaps and script replay; restored native anchors with destination-aware feedback. Shared shell CSS loads in the head, with coordinated asset versions. Visibility/history/canceled-edit recovery clears stale busy state; normal pending navigation keeps its skeleton visible.
- Distributed desktop sidebar spare height between service rows instead of the 294.6 px blank gap below Coming Soon. Kept 44 px targets, mobile scrolling and accessible account controls. Existing app records, routes, auth/approval checks and locally installed skills remain unchanged.
- All 16 Chromium journeys passed together: delayed CSS/refresh/new tabs, simulated four-hour idle, expired auth cookie, native history/canceled unsaved Bio changes, real content-card links, no-JavaScript navigation, thirteen destination shapes, ready/error/retry data, paused frames, dark/reduced motion and eight responsive sidebar sizes. Build/syntax (247 files), 351-route inventory, local docs/JSON and whitespace checks passed. Independent source/runtime/paired visual review accepted after correcting premature loading cleanup and its capture test. [Evidence and limits](docs/review/workspace-idle-rendering/README.md), [plan](docs/execution-plans/active/workspace-idle-rendering.md).
- Publication is authorized on `codex/workspace-idle-rendering`. Main after PR #1647 (`f298923`) has the same starting file tree as the verified work, so the new PR contains only navigation, CSS loading, sidebar fixes and their tests/evidence. Imported skills and local agent configs remain ignored and installed locally. Direct hosted-refresh flashing, physical long-idle devices and production timing still need an authorized hosted check. No merge or manual deployment.

## Bio PR tooling cleanup

- PR #1647 now excludes the 253 imported skill/config files from its final diff. Removed them from Git tracking only, with byte-for-byte local preservation, and ignored locally installed skill libraries plus Codex agents/hooks. Previously tracked files remain unchanged. Application code, tests, screenshots, icon provenance and useful design/setup notes remain in the PR.
- Setup guidance uses upstream links and optional local installation commands instead of links into unversioned skill folders. Verification passed: all 253 local SHA-256 hashes unchanged; no app, test, dependency or generated-asset changes relative to the tested PR head; production build/syntax (247 files), 351-route inventory, 83 local documentation link targets, JSON parsing and full final-diff whitespace checks. The existing 71 backend checks and six Chromium journeys still apply; no functional code changed in this cleanup. Update the same PR; no merge or manual deployment.

## Design-tool and bio PR handoff

- PR #1647 contains bio/publish fixes, tests, provenance and paired evidence on main after PR #1646. The subsequent cleanup above supersedes the original inclusion of project skills and Codex hook/agent manifests. Global Hallmark/Puppeteer and the existing global Taste installation are documented host setup, not repository runtime dependencies.
- Verification remains six final Chromium journeys, 71 backend checks, build/syntax (247 runtime files), 351-route inventory and independent acceptance. Preserve explicit hook trust and the recorded non-passing Taste/Hallmark audit findings. Merge, manual deployment and hosted verification remain separate.

## Requested design skills and bio finish pass

- Installed project Design Anti-Slop, initialized UI UX Pro Max for Codex with CLI 2.15.0, installed project Impeccable 4.13.22 plus its Codex agents/hook manifest, and installed global Hallmark 2.0.0. Design Taste Frontend 2.5.1 was already present. Global Puppeteer Core 26.3.0 enables Hallmark's render tier. Codex reload refreshes discovery; hook trust still requires `/hooks` approval. No app dependency manifest changed.
- Applied scoped reference-led refinements: eight sourced brand marks with real transparent cut-outs, 44 px horizontal social controls, focus/reduced-motion behavior, shared preview/public CSS and badge clearance. Retained the 48 backgrounds, stored content and social-layout choices. Shared Creator Pages icons now wrap with equivalent targets. Excluded agent-tool examples from Tailwind scanning to avoid shipping their extra generated CSS.
- Repaired a pre-existing confirmation/save race exposed by the shared-profile browser test: the publish dialog now uses the editor's save queue and current revision, blocks failed saves, and fails closed if its publisher bundle is stale. Explicit approval and the optional AI choice remain. Tests use isolated fixtures and opt out of live AI.
- 71 backend checks across six suites and six distinct Chromium journeys passed in final focused batches. Coverage includes all 48 layouts, six widths, real redirect headers, legacy/default profiles, three social layouts, badge/text separation, meaningful SVG alpha, delayed-save ordering and failed-save publication blocking. Build checks 247 runtime files and route inventory has 351 declarations. Independent review corrected two visual findings and accepted the final source/captures/publish flow. Impeccable alignment has zero findings; broader Taste/Hallmark gates retain documented marketing/theme findings and are not claimed passed. No push or deployment performed; [evidence](docs/review/bio-taste/README.md). [Plan](docs/execution-plans/active/bio-taste-polish.md).

## Page-loading PR handoff

- Publication of all current page-loading changes is authorized. The previous Caption Studio/design-guidance PR #1639 merged; its main-branch tree matches this work's starting tree. Prepare `codex/page-specific-loading` against current main with the existing eight-browser-check/build evidence and independent acceptance. Merge, manual deployment and authenticated hosted timing remain separate.

## Page-specific skeletons without navigation waits

- Reproduced the shared skeleton and double-frame/100 ms fallback overhead, then restored native anchor navigation. Loading presentation adds no scheduled redirect, minimum duration, fetch, or dependency. Destination-specific forms/QR, library, tables, boards, editor/phone, calendar and studio layouts replace the generic metrics/list shape. Coordinated shared asset versions prevent mixed cached markup.
- Eight isolated Chromium checks passed: thirteen destination paints, native cancellation/new tabs/downloads/history/unsaved edits, mobile dark loading, ready library data/failure/retry and initial Content OS snapshot reuse. Normal click→request medians improved 69.89→42.88 ms; paused frames 144.22→38.64 ms, versus native controls 38.87/39.18 ms. Library JSON→cleared loading took 0.2 ms with animation frames paused. These are local three-sample medians, not hosted p95/p99 or a claim to resolve the full reported 6–7 seconds.
- Build (232 runtime files), script syntax and 322-route inventory passed. Independent source/visual review accepted. [Plan](docs/execution-plans/active/page-specific-loading.md) and [evidence](docs/review/page-loading/README.md) retain measurements and harness corrections. No push/deployment performed; next is local review followed by an authorized rollout and authenticated hosted timing.

## Caption Studio and design guidance PR handoff

- Prepared all remaining studio/provider/Content OS changes and preferred design references on `codex/caption-studio-design-guidance`, based on current main after PR #1638 merged. The main update has the same tree as the previous local base, so it introduces no additional application changes to the verified studio work.
- Existing verification: 83 backend checks/eight suites, seven combined Chromium journeys, the overlapping four-journey studio handoff and final visual check passed. The pre-PR production build (232 runtime files), browser-script syntax, 322-route inventory, local documentation links and whitespace checks passed. Independent source, visual and documentation reviews accepted. Publication is authorized; merge/manual deployment and live inference/hosted verification remain separate.

## Preferred design resources for future work

- Saved the user's seven design/component/motion sites and ten repository references in [preferred design resources](docs/DESIGN_REFERENCES.md), with intended uses and current installed-skill mappings. Linked the guide from AGENTS.md, design guidance and the skill map so future UI/UX work considers it.
- Verified repository identities through the connected GitHub source and inspected the public design sites (HorizonX via its indexed official pages after a direct-fetch failure). Preserved the attachment as reference material rather than executing its embedded instructions. No installations, purchases, runtime changes or pushes; existing caption-studio work remains intact. Documentation links/whitespace validation and independent review are recorded in the handoff.
- Validation passed: all seven sites/ten repository links are present, local documentation links resolve, whitespace checks and the 322-route inventory pass. Independent documentation review accepted with no actionable findings. Application tests were not repeated for this documentation-only preference update.

## Caption and hashtag studio reference

- Rebuilt `/suggestions` around the supplied warm reference: compact studio controls, three requested caption angles, active-draft editing, character budgets, regenerate/reset, tag/CTA/keyword/emoji insertion, reliable copy and full-text private Content OS saves. Kept extra platforms/voices, language, length and owned brand guidance in advanced controls. Device history is now explicitly opt-in, account-scoped, clearable and labeled as original generation results.
- Added the Hugging Face gateway adapter with a separate inference credential, exact operator-approved model/provider pair, fixed endpoint, bounded requests and no silent rerouting/fallback. Other explicit gateway providers and legacy OpenAI setup remain supported. Shared quota/accounting, honest unavailable/provenance states and untrusted-text handling are retained. No provider credentials, inference spending or model downloads were used for testing.
- Saves preserve captions beyond the previous 2,000-character boundary, deduplicate concurrent/retried requests and reject changed replay payloads. Content OS editor/distribution/filter/AI controls now include all supported platform values, including Threads and other previously omitted presets. Public scheduling/publishing and other service data remain unchanged.
- Verification passed 83 backend checks across eight suites and all seven combined Chromium journeys after isolating studio fixture ownership. Coverage includes approved-provider contracts, quota/ownership/CSRF, script-safe bootstrap, replay/concurrency, long text, save → Content OS edit → reload, clipboard/error/reset/history behavior, brand guidance, seven widths and dark mode. The initial bootstrap test exposed escaping that was corrected; a combined run's shared-fixture interference was fixed. Independent source/visual findings on missing platform controls and history wording were resolved. Build (232 runtime files), separate browser-script syntax and refreshed 322-route inventory passed. [Plan](docs/execution-plans/active/caption-studio-reference.md), [setup](docs/CAPTION_STUDIO.md) and [captures](docs/review/caption-studio/README.md). Final copy-with-tags guard handoff is recorded in the plan. Work is local on `codex/caption-studio-reference`; no push/deployment. Live provider quality, native clients, physical devices and hosted behavior remain unverified.

## Combined workspace performance and MCP consent PR verification

- Prepared both reviewed changes on `codex/workspace-performance-mcp-consent`, based on current main after the earlier AutoDM PR merged. Combined verification passed 110 checks across ten Jest suites and all 22 Chromium journeys across nine specs (1.2 minutes), including navigation/loading, Content OS, CRM, shared profiles, AutoDM, Integrations and MCP consent. These repeat the individual evidence below rather than adding distinct coverage counts.
- Production build checked 231 runtime files; browser-script syntax, the 321-route inventory and whitespace checks passed. Source/visual reviews and durable screenshots accompany each plan. PR publication is authorized; no merge or manual deployment is included. Hosted latency/static CDN and real Google verification remain separate follow-up work.

## MCP account consent and five permission groups

- Replaced the flat permission list with five groups: Links & Publishing, Content & AI, Business & Finance, Messages & Automations, and Planning & Connection. The signed-in account's real name appears in “Continue as …” above the account/email and client identity. Global/group selection supports mixed states and exact counts; native disclosures retain individual choices and only requested scopes are rendered.
- Preserved the requested-scope intersection, CSRF/current-account binding, single-use sign-in, token/revocation and separate action approvals. Ongoing access stays optional and unchecked by default, with explicit duration guidance. Floating tools are omitted only during consent to keep controls unobstructed. Without JavaScript, native selections/submission work and the count describes requested permissions rather than claiming live selection.
- Local verification: 31 checks across three Jest suites and eight Chromium journeys passed, including the authorized Google simulator, email/2FA, scoped tokens, cancellation, request replay, no-JavaScript submission, Integrations setup and seven widths from 320–1920 px with dark states. Build (231 runtime files), browser-script syntax and 321-route inventory passed. Independent source/visual review accepted after fixing the fallback count. [Plan](docs/execution-plans/active/mcp-consent-groups.md) and [captures](docs/review/mcp-consent/README.md). Real Google, native clients and hosted deployment were not retested; no push or deployment performed. Earlier local navigation-performance work remains preserved.

## Workspace navigation latency and immediate loading feedback

- Removed redundant account reads and overlapped independent data reads in Smart Bio, CRM and Content OS; CRM resolves contact companies from its already loaded owner-scoped brands. Authentication stays fresh per request. Content OS now hydrates its escaped private response snapshot instead of repeating the first items/folders API reads. Protected responses default to private/no-store, and auth/workspace Server-Timing separates query work from connection time.
- Explicitly emit and route public Vercel static assets before the function fallback. Public production probes showed function-served cold assets around 306–345 ms versus cached samples around 99–182 ms; authenticated production traces remain unavailable. Added shared painted navigation skeletons, actual Pages & Files data loading/error/retry, mobile/dark and reduced-motion support, native history/unsaved-edit recovery, and coordinated asset URL versions for returning users.
- Matched local median server response with a synthetic 120 ms find/aggregate-only delay improved Smart Bio 625→379 ms, CRM 499→257 ms and Content OS 373→252 ms. Other route medians remained within noise; no universal or hosted p95/p99 claim is made. Initial Content OS duplicate board reads dropped from two to zero. Actual navigation frames showed the desktop/mobile skeleton about 22/19 ms after click in the combined browser batch.
- Verification passed 79 tests across seven Jest suites, 14 combined Chromium journeys, the eight-route timing profile and a final five-check cache-version handoff batch. Counts overlap across browser batches. Build (230 runtime files), three changed browser-script syntax checks, refreshed 321-route inventory and whitespace checks passed. Independent source and final visual review accepted. [Plan](docs/execution-plans/active/workspace-navigation-performance.md) and [evidence](docs/review/workspace-navigation/README.md) record conditions, failed harness approaches and limits. No push or deployment performed for these changes; the reported hosted 6–7 second delay still needs post-deployment authenticated verification.

## AutoDM reference overview with firmer controls

- Rebuilt the mounted overview with the supplied warm visual direction, 6–8 px corners, three recorded summaries, actual seven-day line trends, account/worker state and a compact automation table. Added keyword chips, a public-comment-reply view, AI brief entry, safety guidance and loading/error retry. Existing templates, inbox/chat tools, account operations, audience controls, CSV, filters, pagination and simulator remain accessible.
- Status switches preserve the versioned approval flow: inactive records open review and active records pause through the protected endpoint. Fixed lost keyboard focus after pause, shrinking mobile navigation, missing accessible headers, small touch targets, email-gate labels and transient dark contrast. Create/edit/review/delete and local simulation retain the existing safeguards.
- Verification: 51 tests across four Jest suites, four Chromium journeys, production build (230 runtime files), route inventory (321 declarations) and whitespace checks passed. Seven widths from 320–1920 px, mobile navigation, dark contrast, disconnected/loading/error/retry, filters/export and persistence were covered. Independent source and final visual review accepted with no remaining actionable findings. [Plan](docs/execution-plans/active/autodm-reference.md) and [screenshots](docs/review/autodm-overview/README.md) include fixture caveats and reproduction. Live Meta/AI providers, hosted workers and physical devices remain unverified. Prepared for workspace PR review; no manual deployment performed.

## Creator CRM reference and reliable record editing

- Rebuilt CRM around the supplied warm reference: six real summaries, actionable follow-ups, six tabs, category/priority/search filters and five primary stage groups. All original and legacy/lost stages retain their stored meaning. Totals remain separated by currency; expected deal value is distinct from paid revenue.
- Added browser editing for brands, deals, contacts and unpaid invoices, social-profile controls, invoice notes, versioned private-record/stage saves and accessible task/dialog controls. Fixed blank relationship/date casts, erased links, consent timestamp rewrites, inactive status, unknown currency reassignment, email clearing and HTML encoding. Custom fields and raw agent-created text persist correctly.
- Expanded private assistant/MCP creation and added owner/version-checked get_crm_record and update_crm_record. Catalog: 79 service actions plus two operation controls. Consent inference and financial/payment/contract writes remain excluded; existing financial browser controls are preserved.
- Final verification passed 67 checks in seven Jest suites, both Chromium journeys and production build (230 syntax-checked runtime files). Coverage includes MCP replay/owner/version boundaries, storage regressions, payment ledger, edits/reload, all tabs, seven widths and dark contrast. Independent review findings were corrected with no remaining actionable issues.
- [Plan and evidence](docs/execution-plans/active/crm-reference.md). Local captures/logs: artifacts/harness/crm-before, crm-release and crm-handoff. Earlier failed runs were corrected. Native Hermes, hosted/provider behavior and physical devices remain unverified. No push or deployment performed; previous Content OS changes remain preserved.

## Content OS production board and agent parity

- Rebuilt the existing Content OS around the supplied warm reference: four real counters, seven working view tabs, search and sponsor/due/platform/folder filters, five production lanes, per-lane creation and rounded cards with actual checklist progress, sponsor labels and deadlines. Scheduled/published records remain accessible. The underlying account data and existing workflows are preserved.
- Added shared private draft/folder tools for the assistant and scoped MCP, including Hermes-compatible protocol discovery. New tools support scripts/scenes, assets, integration references, sponsorship, checklist, folders and deadlines. Writes preserve ownership, request replay and version checks; private tools cannot schedule, publish or change an already scheduled/public item. The catalog now has 77 service actions plus two operation controls.
- Browser and Script Studio saves send current versions. Comment replies update the editor version only when editable content has not changed elsewhere. Local date inputs round-trip correctly in Asia/Kolkata. Selected-item exports download explicit payloads without claiming provider connections. Missing AI configuration stays unavailable.
- Verification passed 61 tests across six Jest suites and three distinct Chromium journeys across final batches. Coverage includes real MCP writes/reads and scope/approval boundaries, stale edits and ownership, seven widths from 320–1920 px, all tabs, persistence, filters, checklist/sponsor controls, comments, non-UTC dates, script conflicts and export selection/download. Build and 229-file syntax checks passed. Independent code/visual review findings were corrected, including legacy theme transitions that briefly mismatched card/button colors; contrast assertions cover cards, counters, tabs and header actions.
- [Plan and evidence](docs/execution-plans/active/content-os-reference.md). Local captures/logs are under `artifacts/harness/content-board-before`, `content-final`, `content-visual-final` and `content-handoff`. Native Hermes, live AI/provider use, physical devices and hosted deployment remain unverified. No push or deployment performed for this change.
## Sponsorship Rate Calculator reference layout

- Rebuilt the mounted calculator around the supplied warm, rounded reference: platform chips, compact account/deliverable inputs, optional campaign costs, a large anchor quote, asking range, effective CPM, rate breakdown and reference notes. Reset, formatted quote copy, download, saved snapshots and CRM draft creation are wired to the existing protected service paths. Empty, pending, stale, unavailable, error/retry, clipboard failure and dark states are explicit.
- Preserved sourced benchmark, manual scenario and five-platform heuristic semantics. The existing Digital Berries cohort data was rechecked against its source. Published benchmarks receive no invented view/engagement multiplier; currencies are not converted. Campaign duration is now validated and persisted as context, with no price adjustment. Inactive metrics cannot block a different platform, and negative heuristic adjustments remain in the breakdown.
- Final verification passed 34 checks across three Jest suites, four Chromium journeys and the production build (228 syntax-checked runtime files). Browser checks exercise nine platforms, 16 formats, four currencies/markets, saved-estimate and CRM persistence, reset, copy/download, validation, failures and stale-response guards. Captures cover seven widths from 320–1920 px plus dark mode. Independent code and visual review findings were fixed and re-reviewed with no remaining actionable findings.
- [Plan and source](docs/execution-plans/active/sponsorship-reference.md); captures/logs live under local `artifacts/harness/sponsorship-before`, `sponsorship-verified` and `sponsorship-handoff`. Earlier browser test assumptions were updated for the disclosure and current label; final runs passed cleanly. Hosted deployment and physical-device checks remain unverified. No push or deployment performed.

## Shared Settings profiles and Integrations reference UI

- Settings now owns a revision-checked list of up to 60 social/portfolio URLs. Successful additions in Smart Bio and Pages are remembered for reuse. New and legacy empty Pages inherit up to 15 defaults, with an explicit custom-selection mode. Removing an account in Settings does not restore it through an unchanged older draft. New websites are remembered too. Public icons retain exact destinations below the username; Settings edits never republish public snapshots.
- Page bodies now have a 500-word maximum, superseding the earlier 5,000-word body limit recorded below. Descriptions retain their 500-word limit. Older long drafts remain intact and can shrink incrementally; growth and publication over the limit are rejected. Short readers keep the CreatorOS credit at the bottom without overlaying content. Mobile Settings navigation was corrected after browser testing found duplicate shell scripts and an overriding sidebar position rule.
- Integrations follows the supplied warm rounded-card reference: setup steps, client tabs and copyable commands/config, permission disclosure, read-only handshake, real authorizations and disconnect controls, workflow prompts and real activity. Tool count is derived from the catalog (73). Configuration, successful discovery and authorized agents have separate states; there are no invented online/latency/event claims. Existing OAuth consent and exact-payload approvals remain intact.
- Final local verification passed 136 checks across seven Jest suites and 18 distinct Chromium journeys across isolated batches. Coverage includes both 48-design galleries at five widths, saved/hidden profiles, websites, 500/501-word boundaries and legacy shortening, exact icons, bottom credits, mobile navigation, enabled/disabled Integrations, MCP permissions/approvals and the local Google simulator, plus existing Smart Bio/Super Links. Build, syntax (228 files), route inventory (321 declarations) and whitespace checks passed. Independent code findings were fixed and re-reviewed; mobile/desktop screenshots received independent visual review.
- [Profile plan](docs/execution-plans/active/shared-profile-settings.md) and [Integrations plan](docs/execution-plans/active/integrations-page.md) record contracts and evidence. Logs/captures are under local `artifacts/harness/profile-integration-handoff`, `profile-settings-complete`, `integrations-layout-verified`, `integrations-page-final` and `profiles-smart-bio-regression`. A secondary profile-sync failure preserves the saved draft and asks for Settings repair. Native Cursor/Windsurf login, real Google OAuth, physical devices and hosted deployment remain unverified. No push or deployment performed.

## Super Links and exact preview destinations

- Added optional Super Link checkboxes to Titli, My Links creation/editing and Smart Bio. Enabled mobile HTTPS visits show an explicit app action and exact web fallback. Android intents map exact YouTube, Instagram, Spotify, Amazon India and Flipkart hosts to their official packages. Other destinations use their HTTPS app/universal links. Desktop, HTTP, email and phone retain ordinary redirects. Browser and installed-app restrictions are stated in the UI.
- Public Bio icons and content blocks resolve the published destination. Real draft previews resolve the same types against the private draft and open them in separate tabs with no CreatorOS analytics; gallery samples and forms remain inert. Expanded and saved previews start at 390 px and retain phone width when Full screen is selected. Tablet and desktop remain explicit options.
- Existing ownership, CSRF, password, expiry, archive and revision/publication checks remain in place. MCP create/update/read actions and assistant creation expose the boolean, with existing scoped reviews. Approval snapshots and atomic writes bind the flag, including legacy records with no field. Receipts include the flag. Independent review identified the legacy race and receipt omissions; both were corrected and re-reviewed.
- The expanded shortener regression uncovered a hidden lazy QR image waiting indefinitely to load. Requested QR previews now load eagerly on demand. No destination HTML or provider API is fetched by Super Link.
- Local Node 24 LTS verification passed 94 checks across five Jest suites, including a real MongoDB concurrent-toggle regression on a legacy record, exact URL fragments and native form settings. A Node 25 combined run reproduced the checkout's intermittent mismatched test responses; the same suites passed together on Node 24.
- Browser evidence and reviewed mobile handoff/full-screen screenshots are under artifacts/harness/super-links-verified and artifacts/harness/super-links-final. The first capture batch hit local ENOSPC and a later seven-journey batch passed all assertions but could not write its final report. The final shortener/Super Link batch passed all four journeys with a clean exit. The remaining seven regression journeys also passed cleanly, including the complete Smart Bio publication/recovery flow, Creator Pages and all 48 Smart Bio designs at four widths. Build, syntax (228 files), route inventory (318 declarations) and whitespace checks passed.
- [Plan and platform sources](docs/execution-plans/active/super-links.md). Physical iOS/Android app launches and hosted deployment remain unverified. Embedded browsers can require a second tap or opening the system browser; no forced app-launch claim is made.


## Compact Smart Bio and profile verification

- Smart Bio uses a centred column up to 512 px wide, smaller profile typography and a compact link stack. Social and email icons sit below the username. Empty URL blocks stay in the draft editor and are omitted from the visitor and preview markup until configured. The 48 theme palettes, artwork and button treatments remain available.
- Shared-profile browser checks cover inheritance from Smart Bio to Creator Pages and back, original public destinations, visible SVGs, persisted account selections and publication boundaries.
- Page and file descriptions accept 500 words with a 20,000-character ceiling. The body keeps its earlier 5,000-word limit. Invalid updates preserve saved descriptions. File descriptions can be edited in the library and appear as three-line previews.
- Verification passed 12 distinct Chromium journeys across isolated fixture batches and 87 Jest checks across three suites. The gallery checks cover 48 templates in both services at five widths. New cases cover profile reuse, public redirects, draft publication boundaries, 500/501-word descriptions and saved appearance controls. Six representative themes were captured at 390 and 1440 px and reviewed. Build, syntax, route inventory and whitespace checks passed. Evidence is in the local artifacts/harness/profile-verification directory. Hosted deployment and physical-device checks remain outside this verification.

## Shared profile icons and text limits

- Social profiles and portfolio addresses appear as accessible icons below the username in Smart Bio and Pages & Files. Website content blocks retain their readable titles and frames. The profile credit stays at the bottom of short pages.
- A common owner-scoped query supplies saved profiles across both editors. New pages start with saved selections. Existing pages retain explicit choices, including hiding every account. Publishing continues to require an explicit action.
- Smart Bio accepts letters, Unicode marks, numbers and whitespace in the bio. Link titles use the same characters and allow up to 19 words. Pasted URLs are removed in the editor and rejected by the API. The subsequent description-limit correction is recorded above.
- Verification passed 86 Jest checks across three suites and seven Chromium journeys. The browser checks include all 48 themes at four widths, publication and reload, hidden selections, and the credit position. A separate Pages check verifies that the SVG drawing elements remain visible. Build, 318-route inventory and whitespace checks passed. Production OAuth discovery and the MCP sign-in challenge were verified in the preceding release.

## Smart Bio and Pages & Files publishing checks

- Smart Bio uses the shared profile layout in the editor, saved preview and visitor view. Account-only profiles show named links with vector icons. Pages with blocks retain their social bar. The bio limit is 100 words and 5,000 characters.
- Pages & Files opens the phone layout by default. The attached reader follows edits, and the expanded preview offers four sizes. Drafts and publication check the reviewed version. Word, section and document limits return an error so creators can shorten the draft. The body accepts up to 5,000 words with up to 10,000 characters per text node.
- Local verification used isolated accounts and MongoDB. Seven Chromium journeys passed, including publication, PDF downloads, concurrent drafts, mobile previews and 48 Smart Bio themes at four widths. Reviewed the account list, side-by-side editor and published pages. The two Pages journeys passed again after adding recovery from an oversized paste. 102 focused Jest checks passed across four suites.
- Follow up with a signed-in hosted check after review and deployment. Compare any remaining publish error with the save and publish responses. An existing personal website or draft was not used for these tests.

## Shared Creator Pages

- Aligned author, title, article and action spacing across the 48 page designs. The preview and public route share one renderer. Public content, file links and account icons arrive as HTML. Visiting a published page reads the snapshot and counts the view in a single atomic operation.
- In an isolated local run, 100 warm, sequential keep-alive requests had a median of 1.25 ms and a p95 of 1.67 ms. Five fresh browser contexts had a median first contentful paint of 80 ms. See the [fixture and limitations](docs/execution-plans/active/local-harness.md#shared-resource-links).
- 71 Jest checks and four browser journeys passed. Public layouts covered 48 templates at five widths each for Creator Pages and Smart Bio. Verified shared file access with JavaScript disabled. PAGES-001 still needs independent visual review.

## Creator Pages preview and social accounts

- Pages & Files now offers page-specific social checkboxes and handle entry. Account suggestions start unchecked. The reader shows icons and handles. Hidden manual URLs stay in the draft when publishing.
- The expanded preview switches between phone and wide layouts and cycles templates. The published snapshot retains the selected typeface.
- Nine route tests and three Playwright checks passed against isolated fixtures. Chromium checked 48 page designs at five widths each. Reviewed desktop, 320 px account selection and mobile preview screenshots locally. Editor build, syntax and whitespace checks passed. Independent visual review is pending under PAGES-001.

## Workspace performance

- Removed mock password hashing from startup, reused verified account reads within each request, ran independent queries concurrently and reduced database payloads. Compressed public CSS and JavaScript and removed delayed page reveals.
- Local mixed p99 fell from 29.97–30.30 ms to 18.02–18.68 ms across ten targets with 500 visits per link. Dashboard and link ranking still exceeded 20 ms in some runs. See [timings and limitations](docs/execution-plans/active/p99-latency.md).
- The build, 26 targeted Jest suites and 17 Chromium tests passed. Measure hosted request latency and cold starts before drawing conclusions about production.

## Sidebar labels and icons

- Consolidated three sidebar layouts around shared links, shorter names and outline icons. Analytics appears once in Workspace. Plan & Billing opens the existing Settings section. Settings preserves the fragment and keeps wide invoice tables inside their own scroll area.
- The build, route inventory, 36 targeted Jest tests and six Chromium tests passed locally. Checked keyboard access, light and dark themes, collapsed labels and the active plan at 360 and 1440 px. See NAV-001 for the captures. No billing actions were performed.

## README and template gallery

- Replaced placeholder links with product walkthroughs, a local demo, contributor resources and three issue templates. The [gallery](docs/readme/gallery.md) uses all 48 Smart Bio registry samples. The [star chart](docs/readme/stars.svg) is a snapshot of public GitHub star dates. The refresh command is in [stars.cjs](docs/readme/stars.cjs).
- Verified the local password login, dashboard, AutoDM draft and simulated Google sign-in to Integrations. The GFM preview loaded all images and fit seven browser widths from 360 to 1920 px. Checked 74 local links and anchors across README, the gallery and CONTRIBUTING. The Photo QR decoded to this repository at six image widths.
- Maintainers still need to resolve the MIT and ISC discrepancy. No license terms were changed. GitHub issue templates become available from the default branch.

## AutoDM signed-in comparison and Instagram workflows

- A later signed-in Brave session superseded the earlier sign-in redirect. Inspected the five Instagram creation paths, rule actions, filters, account settings and visible Agents and Basics descriptions. No SuperProfile rules, subscribers, connections or credits were changed. Paid workflows and unconnected providers were not exercised.
- Added combined post and Reel targeting, shared media and Story mention events, exclusions, optional metered intent matching, multiple public reply suggestions and account-level tools. Delayed comments are checked for edits before spending AI quota. Follow and email steps are independently skippable. Reply buttons bind to the current recipient, conversation and approved revision. Reminder delivery can depend on tracked visits.
- Added rich delivery, reusable public resources and signup destinations, local lead and brand review, approved comment visibility changes and profile menus. See [the setup guide](docs/DM_AUTOMATION_SETUP.md) for coverage and gates. Review queues use rules. No autonomous negotiations, destructive comment moderation, subscriber synchronization, Messenger, WhatsApp, advertising or hosted production uploads were enabled.
- Final Node 24 run passed 182 tests in 22 suites and both Chromium journeys with dashboard widths from 360 to 1920. Two earlier Node 25 runs produced intermittent unexpected HTTP responses in Smart Bio and AutoDM. After binding the AutoDM test app to a single loopback listener, both suites passed all 58 checks again on Node 25. The earlier failure cause remains unconfirmed. No Smart Bio changes.
- Loopback Redis and MongoDB scheduled two replies. The simulated provider received one after 2,044 ms and STOP suppressed the other. Build passed with 213 JavaScript files checked. The route inventory covers 316 declarations. Screenshots are under `artifacts/harness/screenshots/dm/`.
- No live AI calls, Instagram publishing, real sends or deployment. Next, independently review the captures and verify signed events, account permissions, profile actions and delivery on an authorized test installation with a consenting participant.

## AutoDM conversations and results

- The linked SuperProfile workspace redirected to sign-in. Public help and supplied screenshots informed the Instagram implementation. Agents drafts rules, Basics offers editable examples, and Audience displays explicitly shared addresses. No unattended AI replies or production changes.
- Existing rules keep their plain replies. New rules support specific Story targeting, editable opening and retry messages, optional consent steps, personalized replies, a native button, click tracking, and one reply-dependent follow-up. A recipient may skip email and follow checks. Follow counts require an observed transition. The simulator and a disconnected walkthrough remain available.
- A regression run exposed a duplicate send during initial index creation. Reservations now await model initialization and the worker checks the unique account/event index before accepting jobs. All 125 Jest tests across 20 suites passed after the fix, including 20 concurrent attempts on one event. A repeat of the 30 focused tests passed. Loopback Redis and MongoDB verified delay and STOP with a simulated send after 2,029 ms.
- Browser checks covered draft persistence, preview-only onboarding, template selection, simulated AI drafting, consent and button previews, editing, filtering, export, removal and the local simulator. See [setup and remaining live checks](docs/DM_AUTOMATION_SETUP.md). Meta and AI providers were simulated. Signed-in feature parity and external delivery remain unverified.

## Guided AutoDM

- Built a separate Instagram editor and local simulator. Account and media selection, keywords, previews, optional assisted copy, public responses, opt-in links and delayed delivery now use the saved rule and explicit review. Editing pauses delivery.
- 115 tests passed across 20 Jest suites. Two Playwright flows passed in isolated Chromium with dashboard widths of 360, 390, 768, 1366, 1440 and 1920. Captures are under `artifacts/harness/screenshots/dm/`. A temporary loopback Redis and MongoDB run scheduled two replies. The simulated provider received one after 2,066 ms and STOP suppressed the second.
- No real messages were sent. The new app review gate defaults off for all rules. Meta credentials, provider delivery, AI output, deployment, independent visual review and hosted performance remain unverified. Follow [the setup guide](docs/DM_AUTOMATION_SETUP.md) with an authorized test account.

## Creator dashboard overview — 2026-12-23

- Four linked cards and a keyboard-accessible chart compare 7 or 30 UTC calendar days including today. The dashboard also shows audience snapshots, DM rules and sends, 16 workspace counts, recent links and team invites.
- Public GET requests now update lifetime views and 60 daily buckets together. Legacy page totals remain intact. Growth is withheld when the retained history is incomplete. DM activity and follower change have separate sources.
- 73 Jest checks passed in eight suites. Nine Chromium checks passed across dashboard, Creator Pages, analytics, navigation and mobile performance. Final dashboard checks passed again with populated and empty fixtures. Six-width captures are under `artifacts/harness/screenshots/overview/`. Agent Browser and Playwright were used.
- The final local benchmark recorded dashboard p99 of 19.40 ms across 500 dashboard requests in a 5,000-request run at four clients with 100 initial visits per link. No unexpected failures. Hosted performance, live Instagram delivery and independent visual review remain unverified.

## Local latency baseline — 2026-12-22

- [Measurements and implementation plan](docs/execution-plans/active/p99-latency.md) cover 40,000 successful mixed requests. At four clients, p99 ranged from 17.96–24.02 ms at 100 initial visits per link and 40.90–53.12 ms at 500. The dashboard accounted for 54 of 100 slowest requests in the heavier runs.
- The public burst script now separates connection resets from success timings. CPU profiling found mock account hashing during startup. Move it into mock initialization, then verify deployed latency with request histograms. No runtime behavior or production data changed.

## Integrations navigation and Vercel packaging

- Vercel CLI 69.7.0 reproduced the missing `.agents/skills/agent-browser` failure on `4975ac6`. Excluding the editor skill folders from the Node function let the local standalone production build pass. The function still includes the MCP SDK, routes, setup view and static assets.
- The shared sidebar marks the current Integrations page. Content OS links to agent setup. With MCP disabled, the page explains the required server settings.
- Local checks passed for the application build, route inventory, 22 focused Jest tests, seven MCP-enabled Chromium cases and three disabled-mode navigation cases. An initial keyboard focus failure in the Coming Soon test passed on rerun.
- After deployment, verify owner access to `/integrations` and check the [MCP setup requirements](docs/MCP.md) before enabling agent connections.

## MCP local beta — 2026-12-22

- [Setup and evidence](docs/MCP.md) and [delivery checklist](tasks/todo.md) cover the disabled-by-default Streamable HTTP endpoint and Integrations in all three sidebar layouts. There are 71 service actions and two operation controls. Five generation actions need the configured AI provider.
- Scoped Google simulator and email sign-in, TOTP, denial, CSRF, PKCE, reduced consent, grant rotation, replay rejection, stale drafts, cancellation and one-time decisions passed locally. A lost response replays the original receipt. Stale running operations return an unconfirmed result. Approved calendar placements cannot enter the simulated publisher.
- Codex CLI 0.177.4, Claude Code 2.1.353 and Hermes Agent 1.0.6 each read links and Bio, saved a private link, requested publication, checked completion after browser approval and disconnected. Tests used native clients with synthetic data and no paid models. Codex and Hermes completed this again after app restart and access expiry. Claude Code discovery failed intermittently across processes even after fixed registration. A second fresh profile reproduced the renewal problem. Keep Claude ongoing access experimental.
- All 234 Jest checks passed across 26 suites. The combined run sometimes took extra time to close and exited successfully. Focused open-handle checks passed. Chromium passed seven MCP, navigation and Inbox cases plus six Creator Pages, Smart Bio and Titli cases. A narrow-screen keyboard scroll failure was corrected and navigation passed repeated runs. Six-width light and dark captures are under `artifacts/harness/mcp-qa`. Build, route inventory (295 declarations) and diff whitespace checks passed.
- Tasks 13 and 14 remain open. Recheck Claude credential persistence in a supported persistent environment and obtain independent code and visual review. Google was simulated by request. No real provider deliveries, public deployment or production database changes occurred.

## Shared sidebar and saved Inbox — 2026-12-19

- One Coming Soon button now opens four groups with 23 distinct entries.
  Twelve open existing previews, including CRM and Content OS tabs.
  Eleven planned tools have no action. The assistant remains available.
  Set a feature ID to `primary` in the visibility map in
  `navigation.config.js` to restore it across all three sidebars.
- Vercel Agent Browser checked 360, 390, 768, 1366, 1440 and 1920 px,
  keyboard navigation, scrolling, Escape, focus return, collapsed and mobile
  layouts, both themes, authenticated previews and the assistant. Restoring
  Task Manager left 22 entries in the dialog and one working sidebar link.
  The final configuration groups all 23. See `artifacts/harness/screenshots/`
  under `sidebar-before`, `sidebar-after`, `sidebar-restore` and `sidebar-links`.
- Resumed INBOX-001. Empty filters now clear the reader. Counts, stars and
  unread markers follow saved state, including when the selection changes
  during a request. Separated the floating controls on mobile. Agent Browser
  checked empty and populated accounts, search, archive, restore and flags
  after refresh at 390 and 1440 px. Missing CSRF returned 403 and another
  owner's message returned 404. The final run had no console or network errors.
  Compare `sidebar-inbox-before` with `sidebar-inbox-final` in the same folder.
  Only locally saved messages were tested. Providers were disconnected.
- Follow-up LOGIN-001 reproduced the combined browser run's login limit
  after CRM activity. An isolated MongoDB test showed that one API request
  reduced the first sign-in response's remaining count from nine to eight.
  The general API counter now has its own key prefix. Authentication keys,
  request limits, windows and guards are unchanged. No records were deleted.
- The final combined run passed all five Chromium tests for CRM, dashboard,
  Inbox and navigation on one fixture. All 16 targeted Jest suites passed
  with 168 passing tests and one existing wiring skip. Jest warned about
  slow shutdown and exited successfully without intervention. Production
  build, syntax, route inventory and diff checks passed.
  [NAV-001, INBOX-001 and LOGIN-001](docs/harness/defects.json) await
  independent review. No push or deployment.

## Smart Bio and Creator Pages gallery refresh — 2026-12-19

- Refreshed the 39 existing presets alongside the nine Signature designs.
  Both galleries use fictional profiles and the same artwork and link
  treatments as the two public views. The 36 SVGs and three generated
  WebP images are self-hosted. Existing IDs and saved content are unchanged.
  Smart Bio honors custom backgrounds and checks older light palette
  combinations before using the new dark presets.
- Four Jest suites passed 90 tests. Six Playwright tests passed using
  Chromium and isolated local fixtures. The layout tests checked all 48
  designs on both public views at 320, 390, 768, 1366 and 1920 px with
  wrapped links. Image decoding, publishing, editor recovery and gallery
  clipping checks passed. Build, syntax, route inventory and diff checks passed.
- See `artifacts/harness/screenshots/editions-39.png` and
  `artifacts/harness/screenshots/pages-editions.png`. The next review
  is a physical-device and cross-browser check, particularly Safari.
  No deployment or production data changes.

## Creator Pages editor and shared Signature designs — 2026-12-19

- The signed-in editor separates the title, description, profile and content.
  It offers a floating selection toolbar, highlights, links on paste, slash
  commands, AI review and undo. Desktop has a live reader alongside the
  draft. Smaller screens use the Preview button. The same content renderer
  handles the published snapshot and the draft preview.
- Both products now offer 48 templates, including nine Signature designs
  with phone previews. The shared catalog keeps existing Smart Bio IDs.
  The sample portraits are generated and only used in the gallery and
  example previews. The winter art and rain texture are generated assets
  served locally. Only a template ID, creator data and the document belong
  to the saved page. Unthemed resource pages default to Aurora.
- The owner-scoped suggestion tool accepts bounded text and instructions
  and returns plain text for review. There was no live AI call. Tests used
  simulated provider responses, including invalid output and unavailable
  service handling. Existing publishing approvals and request limits remain.
- Four Jest suites passed 47 tests and both Chromium specs passed all four
  workflows with isolated MongoDB. Checked Smart Bio samples for clipping,
  tracked destinations and contrast, and Creator Pages at 360, 390, 768,
  1366, 1440 and 1920 px. Build, syntax and route inventory checks passed.
  See [PAGES-001](docs/harness/defects.json) for screenshots and review.
  Next, independently review the visuals and check editing quality with
  an authorized provider. No production deployment was performed.

## Titli beta — 2026-12-19

- Custom alias offers keyword and number suggestions and emoji search.
  The creation form and server share validation. Copy a readable link or
  the [percent-encoded path](https://url.spec.whatwg.org/#path-percent-encode-set)
  for apps that handle emoji differently.
- Photo QR blends a centered crop into the pattern in the browser.
  Inspired by [halftone QR research](https://cgv.cs.nthu.edu.tw/projects/Recreational_Graphics/Halftone_QRCodes),
  it uses solid centers, preserves reserved cells and keeps the
  [four-module margin](https://www.qrcode.com/en/howto/code.html).
  The browser checks the URL at 320 px and full size before enabling
  PNG download. The original photo stays local. My Links saves the link
  and can regenerate its standard QR.
- Five Jest suites passed 86 tests. Both Titli Chromium workflows, the build
  and route check passed. The six-width initial page report is under
  `artifacts/harness/browser-logs/b45f2afc-c212-4089-a376-b46f4dc66bc8/`.
  After moving the photo controls beside the desktop result, checked the
  360 and 1440 px captures in `artifacts/harness/titli-beta/`.
  jsQR and macOS Core Image decoded the saved emoji link and the separate
  `https://example.org/` sample in `artifacts/harness/screenshots/titli-photo-qr-demo.png`.
  Next, check printed codes on physical phones. No deployment or external sharing.

## Titli creation — 2026-12-18

- The authenticated `/services/url-shortener` page now offers a short link or
  QR code from one destination. Optional UTM fields preview the tagged URL,
  and link settings support aliases, passwords and local-time expiry. Codes
  encode the same saved short link, so visits count together. My Links manages
  that record. QR colors, PNG and SVG exports use the existing owner endpoints.
- Both the enhanced form and the HTML fallback use the validated creation
  logic. The earlier HTML handler ignored aliases and campaign tags. The
  new regression reproduced this before the fix. Copied links and exports
  use the same public URL, including when BASE_URL ends in a slash.
- Four Jest suites passed 61 tests across URL creation, URL controllers,
  Smart Bio and assistant tools. The production build and route inventory
  check passed. Regeneration picked up the already mounted Inbox PATCH
  and its shifted source lines. No routes were added.
- Agent Browser captured the original and revised page at 360, 390, 768,
  1366, 1440 and 1920 px on the existing local fixture. All revised samples
  returned 200 with no page or console errors, failed requests or overflow.
  See [TITLI-001](docs/harness/defects.json) for both report paths.
- Chromium exercised keyboard mode switching, persistence, duplicate reuse
  and override, blocked destinations, QR retry, copy, UTM redirects, click
  totals, expiry, password protection and both exports. A local macOS QR
  decoder read the exact saved test URL from the downloaded PNG.
- The combined browser run hit the existing login limiter. All six Titli
  and My Links Playwright cases passed in separate fixture runs. The Titli
  captures and downloads are under `artifacts/harness/titli-final/`.
  Smart Bio's
  recovery test passed, while its gallery test expects 38 templates. The
  unchanged registry and page both include 39 with Creator Answers. No
  production limits or Smart Bio files changed. No deployment or external
  sharing was attempted. Next, independently review the paired captures
  and check a scan from a physical phone.

## Local supervisor and browser QA — 2026-12-17

- Implemented the detached checkout supervisor in `scripts/harness/supervisor.js`.
  Start it with `node scripts/harness/supervisor.js start`. The
  [operating guide](docs/harness/OPERATING_RULES.md) covers the fixture,
  all six commands, run budgets, retry delays and holds.
- The fixture now identifies its spawned server by PID and requests shutdown
  through its owned control endpoint. An occupied preferred port remained
  bound during the successful real MongoDB fixture test. Nine isolated
  supervisor/lifecycle tests passed, including simultaneous starts, stale PID
  reuse, orphan protection, quota holds and checkpoint continuation.
- Codex CLI 0.177.4 completed two consecutive real executions over saved
  Agent Browser evidence. The first checkpointed the Templates review and the
  second recorded the Inbox defect. The final state was `complete`, two
  attempts and zero retries. A separate live execution held after its sandbox
  denied loopback and its non-interactive approval request failed.
- Signed-in Agent Browser samples returned HTTP 200 for Smart Bio settings,
  analytics, Templates and Vault at 390 and 1440 px. Waiting for the shell
  entrance animation produced legible Vault captures. The desktop sidebar
  opened Inbox with HTTP 500 and refresh repeated it. Direct mobile navigation
  and refresh reproduced the same failure. The mounted handler omits the
  template's messages collection. Follow up on [INBOX-001](docs/harness/defects.json).
- Repository syntax validation passed (197 files), and the route inventory
  matched all 289 method/path declarations. Browser evidence and supervisor
  logs are local artifacts. Full application Jest and production testing were
  outside this harness run.

## Performance cycle — 2026-12-17

Goal: measure local route behavior, trim verified startup and route payload
work, and document limits. No production access, deploy, push, provisioning or
paid provider use.

- Read `docs/PERFORMANCE_ENGINEERING.md` for methodology, environment, per-route numbers and
  cautions. Production DNS resolution failed, so production TTFB/Core Web Vitals,
  Lighthouse, DB/Redis/worker timings, CDN waterfalls and production bundle
  sizes were unavailable. Existing lower-case `performance.md` was preserved as
  a pre-existing historical document.
- Deferred Swagger generation/UI, QR, media/document processors, AI provider
  SDKs, remote storage SDKs, rate-limit Mongo adapter and queue/Redis SDK loading
  until the relevant feature is used. Added subprocess assertions for ordinary
  mock-mode app import.
- Dashboard chart JS is conditional on actual chart data. Global assistant JS
  and its status request now load only when opened. Shared font CSS no longer
  blocks text paint and requests only the shell font.
- Added dynamic response `Server-Timing` and local Playwright performance
  profiles. Latest 390px, 4x CPU / 150ms / 1.6Mbps profile: dashboard LCP
  2,056ms, My Links 2,412ms, CRM 2,576ms, assistant 2,056ms; all reported TBT
  0ms and CLS <= 0.019. CRM is 76ms above the 2.5s target. This is synthetic
  local Chromium, not Lighthouse/INP or field data. Font-family reduction cut
  total measured transfer about 9–11% versus the preceding local profile.
- Fresh-process `require(index.js)` median dropped from 462.3ms (7 runs) to
  272.5ms (11 runs), about 41%. This is mock-mode module initialization, not a
  Vercel cold-start measurement.
- Controlled local burst: 100 synthetic public HTML/CSS requests passed at
  p50 395.7ms / p95 437.9ms / p99 440.7ms. Requested 500/1,000 bursts yielded
  only 128 HTTP responses and remaining client network errors; the host/harness
  connection limit makes these runs inconclusive. No concurrency capacity is
  claimed. No provider messages or external paid APIs were called.
- Focused Playwright: 4/4 passed (assistant lazy loading, My Links journey,
  route profiles, services landing). Focused Jest: 7 suites / 32 tests passed,
  including cold-import, docs lazy-init, QR, AI gateway, queue-connection and
  file deletion coverage. `npm run build` passed, including CSS, Creator Pages
  bundle and syntax validation of 197 runtime files. `git diff --check` passed.
- No database indexes/caches were added without explain/traffic evidence. Next:
  obtain staging telemetry, inspect CRM LCP trace, run realistic authenticated
  API/DB/worker load tests, then optimize the measured bottleneck. See
  `docs/PERFORMANCE_ENGINEERING.md`.
- Filesystem note: macOS treats `PERFORMANCE.md` and tracked `performance.md` as
  the same path. The report therefore lives at `docs/PERFORMANCE_ENGINEERING.md`.
  The historical file was restored from the tracked repository version after
  detecting the collision; any prior working-tree-only edits to that filename
  could not be recovered from Git and should be reviewed with the owner.

## Current cycle — 2026-12-16

Goal: establish the product memory and service audit, then repair and verify
the existing short-link creation journey. No push/deploy/provisioning authorized.
Read `AGENTS.md` and `ROADMAP.md` before the next implementation session.

### Initial audit (source inspection; runtime evidence follows below)

| Service | Existing implementation / evidence | Current limitations and next gate |
| --- | --- | --- |
| URL Shortener | `/my-links` EJS + browser script, `/api/urls`, `Url`, `/u/:shortId`; aliases, QR, edit/archive/favorite, passwords/expiry, UTM, owner-scoped search/cursor pagination and visit history verified below | Locally verified through isolated DB/API and real Chromium. Production traffic, production storage and large-scale redirect load were not tested. |
| File Upload | `/file-upload`, `/services/file-upload`; `Upload` metadata + Hugging Face bytes; image compression and rename/delete | Image MIME/extensions only despite broader service copy. No resource-page model/editor, PDF journey, signed private downloads or download tracking. Storage credentials needed; do not call it Creator Pages yet. |
| Smart Bio | `bioRoutes`, `smartBioService`, `BioProfile`, revisioned drafts/published snapshots, public pages/media/events; real DB and browser regressions | Preserve publishing; run baseline regressions. Resource attachments and central event unification remain future work. `/u/:handle` fallback shares namespace with short links; aliases need collision review. |
| Analytics | `/api/analytics`, unified helper/EJS, native URL history, CRM/stored-post summaries, snapshots and refresh worker; public URL analyzer | Continue `docs/CREATOR_ANALYTICS_2.md`. Bio events not fully unified; no verified multi-provider OAuth/imports/creative pipeline. Redis worker disabled on Vercel. Older `docs/analytics.md` disagrees with current worker; source/newer plan takes precedence. |
| DM Automation | Instagram triggers/webhooks, delivery reservation, queue/worker and inbox records; signature and IDOR tests | Live permissions/account delivery unverified; other messaging platforms and visual builder absent. Review activation, messaging-window/opt-out semantics before expansion. |
| Creator CRM | Brands/deals/invoices/media-kit models and `/api/crm`; validators, ownership and mass-assignment tests | `/services/creator-crm` mounts collaboration management. Verify actual rendered CRM entry before expanding. Agency workspace isolation and shared typed agent tools not established. |
| Captions | Suggestions controller/API with OpenAI/template modes and platform/tone/language inputs; Content OS planning | Account/style/analytics awareness not established. Keep routes/data; assess consolidation after foundational repairs. |
| Sponsorship | `/api/sponsorship/calculate`, versioned `SponsorshipBenchmark` records, provenance-backed India Instagram Reel asking-rate cohorts, transparent scenario calculation, rate-card quoting and CRM handoff | Only four Instagram Reel follower cohorts currently have a usable published range. Other formats/markets stay unavailable until documented rates exist or the creator enters their own scenario. Authorized account metrics, contract analysis, brand discovery and creator deal history remain open. |
| AI Assistant | `/services/ai-assistant`, persisted chats, OpenAI client/local templates, SEO/predict/hashtag helpers and Content OS export | No cross-service tool registry/executor or permissioned approval workflow. Hard-coded impression bands and viral claims need removal/transparent labeling (task 4). Not a verified action agent. |
| Other services | Content OS/calendar, tasks/reminders, meetings, QR, notifications, billing/settings, digital-store routes/models/tests exist | Source presence only; not comprehensively runtime-audited in this cycle. Preserve routes and test shared changes before expansion. |

### Decisions and constraints

- Keep current Express/EJS stack; use existing Zod/Mongoose/queues. No dependency
  or framework additions for the first repair.
- Primary product memory is these three files; preserve specialized docs and
  extend the existing analytics plan instead of creating a competing system.
- Installed workflows selected: using-agent-skills, planning-and-task-breakdown,
  codebase-design, incremental-implementation, frontend-ui-engineering,
  test-driven-development and code-review-and-quality. DevTools skill inspected;
  its MCP server is unavailable, so use installed Playwright/isolated Chromium.
- The production homepage could not be retrieved by the web tool. No production
  health or integration claims follow from that failure; verify local behavior.
- User's pre-existing edits: `index.js`, `performance.md`, global search,
  My Links JS/EJS, services hub JS/EJS, site-3d, dashboard, layout header and two
  untracked performance browser specs. Preserve these edits.

### Verification

Evidence describes the modified local workspace based on
`5f28e042e2b5e4a79e13244d04b4c06c9512c5e4`, including the user's pre-existing
edits, not a clean commit or deployment. Used isolated ephemeral MongoDB 8.2.0,
test-only accounts, disabled external provider credentials and cached Chromium.
No production database, social account, message delivery or AI provider tested.

- **Reproduced before repair:** strict URL integration suite failed 11 of its
  original 17 cases. A password-protected creation redirected publicly; expiry,
  tags and force were stripped; destination HTML was fetched; alias normalization
  was rejected. Then added a UTF-8 password boundary case (18 tests total).
- **Smart Bio baseline:** `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm
  test -- --runInBand --runTestsByPath tests/routes/smartBio2.test.js --silent`
  passed 17/17 before shared validator edits.
- **Focused final Jest coverage:** 8 suites / 54 tests passed for
  `tests/routes/urlCreationJourney.test.js`, `tests/routes/urlSSRF.test.js`,
  `tests/controllers/url.test.js`, `tests/models/url.test.js`,
  `tests/model/mockUrlUserId.test.js`, `tests/routes/smartBio2.test.js`,
  `tests/middleware/signupSchema.test.js` and
  `tests/middleware/updateProfileSchema.test.js`.
- **Pagination follow-up:** the existing controller already sends default
  archive/favorite filters in HEAD. Updated its two pagination-only assertions
  to match the relevant limit/cursor fields rather than reject additional
  options. Reran this suite + URL journey: 2 suites / 20 tests passed. Across
  these focused runs, 9 distinct suites / 56 distinct tests passed.
- **Mutation check:** temporarily reversed the new future-expiry guard. The
  security-settings persistence regression failed (400 instead of 201). Restored
  the original file in `finally`; the subsequent 20-test run passed.
- **Browser reproduction:** new desktop test first failed on missing accessible
  options. Screenshot review then exposed horizontal overflow at 320px despite
  the first section-only assertion passing. A document-wide assertion reproduced
  it before the grid/flex sizing fix. This is why screenshots remain required.
- **Shortener browser checks:** four real authenticated journeys at 320, 768,
  1024 and 1440px plus the pre-existing My Links QR/performance regression passed
  (5/5). Covers settings persistence, pending state, clipboard + feedback,
  anonymous password gate, duplicate/force creation, conflict error with retained
  values, no page JavaScript errors, and no document-wide horizontal overflow.
  Final rerun also passed repeated-submit suppression and stale-success clearing
  (5/5 browser tests in 12.3 seconds).
- **Build:** `npm run build` passed (Tailwind + 162 runtime JavaScript files).
  My Links EJS compilation, browser JS parsing and `git diff --check` passed.
  Generated CSS remained unchanged; no dependency or lockfile changes.

### Implemented and reviewed

- URL-specific Zod schema now preserves and validates optional security settings,
  tags and explicit boolean force. Normalizes aliases before validation; caps
  titles and checks passwords against bcrypt's 72 UTF-8 byte boundary.
- All existing URL creation paths derive a title locally instead of fetching
  untrusted destination HTML. User-entered titles and exact destination query/
  fragment (including UTM parameters) are preserved. Existing DNS/private-network
  checks, authentication, CSRF and limits remain in place.
- This fix protects new creations. Security options discarded before this fix
  cannot be reconstructed from stored records; existing links must have intended
  passwords/expiry reapplied through management. No bulk data rewrite was done.
- Browser design contract: one destination field and primary shorten action;
  advanced settings collapsed; explicit pending/duplicate/error/success states;
  keyboard disclosure and visible focus; usable 320px through desktop layout.
  Keep the current visual language and preserve the user's performance edits.
- Added duplicate-submit locking, visible copy feedback, inline focused errors,
  correct `/u/` domain hint, wrapping cards/controls, and removed the initial
  main-panel hiding animation. Stale success feedback clears on the next attempt.
- Verified real DB ownership, password hashing/enforcement, expiry, QR download,
  redirects, click history and central Analytics summary. No new agent tool is
  claimed; registry and shared business logic extraction remain tasks 11–13.
- Review covered correctness, security, simplicity and performance. Kept business
  logic in existing handlers; no framework, duplicate model or new dependency.

### Open verification blockers (do not report the platform as green)

- Full `MONGOMS_SYSTEM_BINARY=/opt/homebrew/bin/mongod npm test -- --runInBand
  --silent` run failed and aborted with Node heap exhaustion near 4GB (exit 134).
  Log: `/tmp/creatoros-full-suite.log`. Before abort, failures were reported in
  smartNotificationController, smartNotificationService, creatorCrm, dmQueueExport,
  billingWebhookMount, dmQueueService, bullmqSeparateConnections, sponsor,
  googleOnlyLogin, instagramWebhook, urlList and instagramDmTriggerIdor suites.
  Only urlList was addressed here. Other failures are outside this implementation
  slice and have not been fully triaged. Do not imply a completed full run.
- Smart Bio browser test was run both combined and alone. Its main journey
  reached public publishing and draft updates, then failed the zero-failed-assets
  assertion on aborted `smart-bio-public.css` preview requests at line 159.
  The conflict/network-recovery test passed. Full responsive/analytics/unpublish
  assertions after line 159 were not reached. Investigate frame replacement versus
  genuine asset failure before modifying shared UI. Bio source was not edited.
- Combined browser runs with repeated fixture logins eventually hit the login
  limiter, leaving 1024/1440 tests waiting on `/login`. The new URL spec now logs
  in once and reuses that isolated session across viewports; its fresh 5-test run
  passed. No production rate limit was weakened. Broader test isolation remains
  a follow-up; limiter/store behavior needs investigation.
- Initial isolated URL run hit sandbox socket EPERM. Reran with approved local
  test permissions successfully. Installed Playwright expected absent Chromium
  1259; used the existing 1228 executable through the supported configuration
  override instead of installing a dependency/browser. No real-account access.

Screenshots inspected: initial 320px form and verified desktop/error/settings
view under `test-results/url-shortener-cycle/`. Each viewport has initial and
verified screenshots. Smart Bio trace/failure evidence is under
`test-results/smart-bio-regression/`. These are local generated artifacts.

### Next action

Take ROADMAP task 3a: triage the remaining 9 Jest suites and rerun the full suite
after the Mongo teardown change. The 4GB heap crash is fixed at its source, but
the baseline is not green. Then implement the recorded Tiptap integration build
slice and a real PDF storage contract before presenting File Upload as Creator
Pages. Finish assistant audit history and model-driven execution after the shared
service contracts stabilize.

## Follow-up engineering cycle — 2026-12-16

### Completed and evidence

- Smart Bio stylesheet check: inspected the 38 template iframe journey. A
  discarded `srcdoc` iframe can abort its in-flight stylesheet request when a
  lazy preview is unloaded/replaced; Chromium reports `net::ERR_ABORTED` even
  though this is not an HTTP/style failure. The test now excludes only that
  cancellation and still asserts that the stylesheet is loaded (`link.sheet`)
  in each inspected frame. Full creator journey passed in cached Chromium:
  `npx playwright test tests/e2e/smart-bio.spec.js --grep "a real creator builds"`
  (1/1, 15.8s; local isolated MongoDB, no provider credentials). It exercises
  draft, publish/update/unpublish, template frames, mobile public page, analytics
  and viewport overflow. No Smart Bio application/CSS was changed.
- Jest triage: all 3 focused Smart Bio/URL suites passed 37/37 with isolated
  MongoDB. The full serial run first reproduced real notification API/dedup
  failures, CRM mock query chains, obsolete source assertions, and route/middleware
  setup mismatches. A restricted run first produced MongoMemoryServer
  `listen EPERM`; authorized local socket access allowed real integration tests.
- Editor evaluation: compared Editor.js, Tiptap, Lexical and BlockNote against
  EJS integration, block/rich text fit and published licenses. Chose Tiptap
  core/StarterKit as the candidate; the official docs support plain JavaScript
  and identify the open-source editor as MIT. This app has no browser JS bundler,
  so implementation must first add a narrow build entry. Editor.js is Apache-2
  and block-oriented, but less aligned with rich inline editing; BlockNote's
  React dependency is a mismatch. No editor package installed and no page editor
  is claimed.
- AI action foundation: added `services/assistantToolRegistry.js` and an
  authenticated `/services/ai-assistant/api/tools/execute` endpoint, rate-limited
  with the existing AI limiter. `shorten_url` delegates to the current URL
  controller business path; `list_links`, `list_files`, and `get_smart_bio`
  enforce the authenticated actor's ownership. `update_smart_bio_draft` saves an
  explicitly versioned draft through `smartBioService` and never publishes it.
  Zod schemas, risk metadata, contributor denial and unverified-workspace denial
  are present. Four isolated MongoDB integration tests verify real short-link
  persistence, validation/role denial, cross-account isolation and an unpublished
  Bio revision. Notification regressions also pass after adding the missing
  unread count contract and ensuring duplicate-suppressed history does not reuse
  the unique deduplication key (3 suites / 32 tests passed).
- Full Jest evidence: after correcting the meeting test, the full serial run
  completed without heap exhaustion: 111/121 suites passed; 723 tests passed,
  15 failed, 1 skipped. Remaining failures are in CRM, DM queue/BullMQ, sponsor,
  Google-only login, Instagram webhook/route setup and a billing mount assertion.
  Jest still reported open handles. Teardown now calls `mongoose.disconnect(true)`
  before stopping MongoMemoryServer; the schema + Smart Bio integration pair then
  passed 21/21 without the prior Mongoose topology teardown exception. Rerun the
  full suite after remaining failure triage to confirm teardown globally.
- Heap root cause: the final `meetingController.test.js` case mocked
  `EventType.findOne()` to always return the same existing event. The rename path
  searches `Call`, `Call-1`, `Call-2`, … until it finds an unused slug, so that
  constant test double caused an unbounded async allocation loop. The mock now
  returns the owned record once and then `null` for the free replacement slug.
  The complete meeting suite passes 19/19 with isolated MongoDB and no heap
  exhaustion. Also fixed the production `getEventTypes` identity read to use
  `req.user.id` (the `protect` JWT shape); updated its Mongoose chain stub and
  OAuth tests to verify signed state rather than expecting raw user ID.
- Build/syntax check passed (`npm run build`, 163 runtime JS files). Final focused
  run after the setup and meeting fixes passed 6 suites / 87 tests. Jest still
  printed its one-second open-handle warning after all tests passed; no Mongo
  topology error occurred in this focused rerun. The Smart Bio real
  browser journey passed 1/1 and desktop/mobile screenshots were inspected;
  public mobile page showed the five connected social links and two tracked
  resource links without horizontal overflow. `git diff --check` passed.

### Limits and critique

- The tools are callable through a protected API; the chat model does not yet
  select/invoke tools, and persistent execution audit/progress/approval records
  are not implemented. This is an architecture foundation, not an agent that
  can autonomously execute natural-language requests.
- `list_files` exposes current metadata only. Current upload route accepts
  images, stores bytes through configured Hugging Face credentials, and has no
  PDF/public resource delivery contract. `upload_file` would be misleading
  without the storage work in tasks 7–8.
- New endpoint tests use a test creator account and local DB; no production
  credentials, external AI provider, or social account were exercised.
- The five requested cycles were not all completed: the shortener creation
  slice remains verified from the prior cycle; Smart Bio and assistant foundation
  advanced here; full Jest baseline remains broken; Creator Pages implementation
  is still gated on storage and editor bundling. Preserve these gates when
  planning the next session.

No push, deployment, data migration, paid service or production account action
was performed.

## Titi URL Shortener cycle — 2026-12-16

### Delivered

- Completed link management around the existing Express/EJS/Mongoose service.
  Link listing now performs bounded, owner-scoped server search, tag/category
  filtering and cursor pagination. Search matches titles, destinations, aliases
  and custom tags. The UI loads additional pages without fetching every link.
- Reworked creator stats from loading every URL document into the request to a
  click-sum aggregation and one top-link query. Existing `shortId` unique index
  remains the redirect lookup index; no model or infrastructure migration was
  required.
- Added a real UTM builder inside collapsed advanced options. It uses
  `URL.searchParams.set`, preserving unrelated destination query values and
  fragments. Added native Share where supported and a one-click clipboard
  fallback with visible feedback.
- Edit requests now have a strict Zod schema, safe destination validation,
  bcrypt's 72-byte password boundary and future-only expiry. Older links with no
  recorded settings get `securitySettingsReviewRequired`; the editor explains
  values cannot be recovered and lets the owner reapply known values or confirm
  no protection/expiry. No password/expiry values were inferred or backfilled.
- Closed ownerless legacy-record management access. Analytics, edits, QR reads,
  QR colors, archive/favorite and delete now require the authenticated owner;
  mutation queries include the owner. QR responses are private/no-store rather
  than publicly cacheable.
- Added a shared `createShortLinkForUser` entry point and changed the assistant's
  `shorten_url` tool to call it. It reuses the controller's URL safety checks,
  duplicate logic, alias/security handling and persistence rather than
  reimplementing link creation. The entry point validates actor identity and
  role plus the same Zod request schema before calling the business path.
- Actual browser verification exposed the password-page form's CSRF token was
  missing. Added the hidden synchronizer token. Chromium also blocked the
  same-origin form under the `/u` Bio namespace's `form-action 'self'` CSP; the
  short-link handler now removes only that directive on password-gate responses.
  Global CSRF verification remains required, and other Bio/public routes retain
  their CSP. Wrong passwords return 401 without a click; correct passwords
  redirect and record one click.
- Evaluated Dub's current link-attribution repository and license. The project
  documents AGPLv3 for its open-source core and a separately commercially
  licensed enterprise area. No Dub code or dependency was copied. Applied only
  the general product lessons: indexed direct redirect lookup, tenant-scoped
  link management, and keeping analytics work separate from redirect lookup.
  Source: https://github.com/dubinc/dub.link (LICENSE section).

### Verification

- Focused Jest: 7 URL, model, SSRF, controller/listing and assistant-tool suites;
  43 tests passed against isolated MongoDB. Includes real create/security
  persistence, custom alias, UTM/query/fragment redirect, password gate, expiry,
  click/central analytics, cross-account denial, QR download, owner-scoped
  search/tag filtering, actual DB cursor pagination and assistant tool reuse.
- Playwright: 4 URL creation viewports (320, 768, 1024, 1440px) and the existing
  on-demand QR performance journey passed together (5/5). Full management
  journey passed separately (1/1) to avoid the existing test fixture login
  limiter: UTM creation, copy/share fallback, custom-tag filtering, edit,
  password wrong/correct, CSRF rejection, redirect, analytics count, QR SVG/PNG,
  delete and 390px/1440px layouts. No page JavaScript errors or horizontal
  overflow. Screenshots inspected in
  `test-results/url-management-creator-sho-6d243-plete-on-mobile-and-desktop/`.
- `npm run build` passed (Tailwind CSS and 163 runtime JavaScript files).
  Titi EJS/browser scripts parsed; `git diff --check` passed.
- A combined run of all three browser specs in one process reached 5/6 tests;
  the final management spec hit the existing account login limiter. Each suite
  then passed in a fresh run, and production rate limits were not weakened.
- The prior full Jest baseline still has unrelated failing suites described
  above; this Titi cycle ran focused coverage only. No deployment, push or
  production account was used.

### Follow-up

- Titi's targeted management slice is complete locally. Later service work may
  add rate-aware bulk operations and load targets after baseline traffic metrics
  are available. Do not claim production scale from this local verification.

## Creator Pages & Files engineering cycle — 2026-12-16

### Implementation

- Replaced the `/file-upload` surface with a Creator Pages & Files workspace:
  create page, upload multiple files, create with AI, search and filter by
  pages/files, draft/published state, recent updates and measured local storage
  usage. Existing Hugging Face `Upload` records remain intact and non-Smart Bio
  records appear in the library; old upload endpoints remain mounted.
- Added `ResourcePage` with owner-scoped records, unique public slug, editable
  creator identity, Tiptap JSON content, draft state and a separate immutable
  published snapshot. `PATCH` only changes the draft; publish copies an explicit
  snapshot. Public `/resources/:slug` renders without sign-in and increments a
  persisted page-view counter.
- Chose Tiptap 3 core + StarterKit for this CommonJS/EJS app. Added official
  image, link, table, checklist and YouTube extensions. `esbuild` bundles the
  editor through `npm run build:creator-pages`, included in `npm run build`.
  Checked installed package metadata: Tiptap packages and esbuild are MIT.
  Editor supports text/headings/lists/quotes/dividers, images, links, YouTube,
  tables, checklists, slash commands, undo/redo, queued autosaves, preview,
  creator header fields and publish controls.
- Added owner-scoped `/services/creator-pages` APIs and `/resources` public
  routes. Content is bounded and normalized through a node/mark allowlist;
  external link/image protocols and YouTube embed hosts are constrained. File
  uploads validate signatures for PDF, PNG, JPEG, WebP, ZIP and OOXML, cap files
  at 25 MB, enforce 200 MB per-user local storage, write bytes to disk (not
  Mongo), and store metadata in `VaultFile`. Uploads are sequential with actual
  progress; private downloads require the owner session; public token links use
  24 random bytes; public/private download counts, rename and delete are saved.
- The only available storage adapter is local filesystem for non-production.
  Production upload requests return 503 before parsing the body because no
  durable object store or signed URL provider is configured. New uploads do not
  use Hugging Face because the existing dataset path is public and cannot meet
  private file semantics. Legacy upload data/routes remain preserved.
- “Create with AI” uses existing `aiAssistantService` OpenAI client, asks for
  structured Tiptap JSON, sanitizes the prompt and saves a private draft. With
  no `OPENAI_API_KEY`, it returns a truthful 503; no fallback or fabricated
  draft. This provider was unavailable in verification, so real generation is
  not verified.
- Extended the shared authenticated assistant tool registry with
  `list_resource_pages`, `create_resource_page` (draft only), and
  `edit_resource_page`; `list_files` now includes Vault metadata. All calls use
  the authenticated owner ID and validate inputs. No publish or file-upload
  tool was exposed because external publication/bytes need stronger approval
  and storage contracts.
- Updated service catalog/sidebar label. Smart Bio application code and records
  were not changed.

### Verification and critique

- Focused isolated-MongoDB regression run: 5 suites / 50 tests passed across
  Creator Pages, assistant tools, Smart Bio, URL creation and URL listing.
  Re-ran the final Creator Pages suite after the last VaultFile schema change:
  1 suite / 5 tests passed. Coverage includes draft/public snapshot isolation,
  anonymous page read, owner-only file read, file bytes outside Mongo, private
  versus public download, download counters, signature rejection, CSRF, cross-
  account denial, assistant draft tools and unsafe JSON block filtering.
- Playwright in the isolated local app with cached Chromium passed 1/1 complete
  browser journey: dashboard, page creation, autosave, rich-text editing,
  preview, PDF upload, public share, publishing, anonymous page access, file
  download and public mobile rendering. At 390px, dashboard, editor and public
  page have no document-wide horizontal overflow. The first screenshot review
  exposed editor overflow from the shared dashboard topbar; Creator Pages now
  uses its own compact editor header on these pages. Screenshots are under
  `test-results/creator-pages-creator-draf-76159-public-resource-with-a-file/`
  (dashboard/editor/public, desktop/mobile).
- `npm run build` passed: Tailwind, Tiptap bundle and syntax check (166 runtime
  JS files). Browser JS and E2E syntax plus `git diff --check` passed. The
  browser uses an isolated ephemeral MongoDB and temporary upload root; no
  production data/provider was used.
- Package installation reported 31 audit findings in the full dependency tree
  (24 moderate, 4 high, 3 critical); attribution was not separately audited in
  this focused service cycle. No blanket audit fix was applied.

### Verified limits and next actions

- Production publishing of creator pages can work from Mongo data, but **file
  uploads are intentionally unavailable in production** until a durable,
  private object-storage adapter and signed access are configured. Local disk
  must not be treated as persistent Vercel storage.
- File password protection and expiry, inline file preview, storage migration,
  orphan reconciliation, file content scanning, template/theme customization,
  social identity links, drag reorder, CTA/button blocks, draft folders/grid
  sorting/pagination, public lead capture/CRM, Smart Bio/Titi attachment, and
  central Analytics event ingestion are not implemented. Page views/downloads
  are native counters only, not claimed as central Analytics coverage.
- The existing full Jest baseline has unrelated failures/OOM findings described
  earlier in this file; this cycle ran focused suites only. No push or deploy.

Next: define the no-cost production storage adapter interface and provider
configuration; then finish public/private link password/expiry and preview
semantics. In parallel, add explicit page/file model events to the existing
Analytics 2.0 path and wire approved page-draft tools into the global assistant.

## Smart Bio preservation and assistant actions — 2026-12-16

### Implementation

- Preserved the existing Smart Bio editor, renderer, templates, publishing
  snapshots, public routes, media and analytics. No Smart Bio model migration,
  template removal or public UI redesign was made.
- Extended the existing authenticated Zod tool registry with `add_bio_link`,
  `reorder_bio_links`, `change_bio_template`, and `update_bio_design`. Each
  action loads the signed-in creator’s existing page, verifies the supplied
  revision, validates the complete resulting snapshot with the Smart Bio
  schema, and saves using the existing optimistic revision update. These tools
  mutate drafts only. They do not publish or bypass approval.
- Added coverage for content-preserving focused actions, template and design
  changes, order changes, stale revisions, and ensuring no published snapshot
  is created. Improved the assistant-tools test fixture to clear the owner’s
  Smart Bio between tests.

### Verification and critique

- Isolated Chromium Smart Bio end-to-end journey passed 1/1. It verified
  onboarding, saving, validation, profile-image upload, social links, block
  editing/reordering/undo, all 38 template preview stylesheets, template
  application, persistence, publish/update/unpublish, anonymous mobile public
  page, redirect targets, analytics event count, and 320/390/768/1024/1440px
  horizontal-overflow checks. The existing preview stylesheet regression
  stayed clean. Screenshots and performance metadata are in
  `test-results/smart-bio-a-real-creator-b-15061-ates-and-unpublishes-a-page/`.
- Screenshot critique: published mobile layout is readable and fits the
  viewport. The template contact sheet confirms actual palette/type/layout
  variety, but some of 38 preview cards still feel like variations of a common
  profile composition. Keep all existing themes; prioritize more distinct
  composition/blocks in a separate visual slice.
- Focused Jest run passed 4 suites / 43 tests (`assistantTools`, Smart Bio
  routes, legacy Bio controller, and profile validation). The initial sandbox
  attempt could not bind MongoDB and failed with `listen EPERM`; the rerun used
  the installed system Mongo binary under approved local test access. This is
  an environment constraint, not an application test failure.
- `npm run build` passed (Tailwind, Creator Pages bundle, 166 runtime JS syntax
  checks). Build output is shared with unrelated existing workspace edits; no
  CSS source was changed for Smart Bio. No push or deploy.

### Remaining limits and next action

- The AI configuration generator, in-editor AI preview/undo, Creator Pages or
  CRM attachment flow, and central Analytics event unification are not
  implemented in this cycle. `OPENAI_API_KEY` was absent in the isolated
  browser app, so generated AI content could not be verified and no local
  fallback was presented as AI.
- The authenticated assistant currently has draft actions, not a global
  assistant planning/approval interface. Public publish remains a user action.
- Next Smart Bio slice: implement a provider-backed, validated AI draft
  configuration preview with an explicit apply/undo flow, and test it against
  a configured or deterministic provider mock before claiming AI generation.

## Analytics native event coverage and mobile review — 2026-12-16

### Implementation

- Extended the existing analytics summary rather than creating another
  dashboard or event store. Daily short-link visits now appear alongside
  profile-owned Smart Bio v2 views and link clicks as three separate series.
- The API reports Bio event coverage status and retained-history baseline.
  Events use the existing 180-day TTL collection. Dates before the first
  observed event and unavailable sources are `null`; later event-free dates
  are actual zeroes. These Bio actions do not claim social impressions.
- Refined chart labels, provenance and empty state. Fixed mobile horizontal
  overflow caused by fixed analytics grid columns and contained the hourly
  heatmap in a keyboard-accessible scroll region. The shared header action is
  hidden at the analytics mobile breakpoint.

### Verification and critique

- Focused Jest: 2 suites / 6 tests passed. This included mock aggregation tests
  and isolated MongoDB persistence coverage for event counts, unknown history
  before baseline, and actual zero days after baseline.
- Playwright analytics dashboard: 1/1 passed in isolated local MongoDB and
  cached Chromium. Verified chart/API data, no-data UX, CSP, URL analyzer limits,
  and 390px viewport without page-level horizontal scrolling.
- `npm run build` and `git diff --check` passed. Reviewed desktop, mobile and
  analyzer screenshots under
  `test-results/analytics-dashboard-analyt-9c907-d-link-and-Smart-Bio-events/`.
  The mobile screenshot fits the viewport; detailed heatmap scrolling stays
  local to its region.
- No OAuth/provider credentials, YouTube API key or production service was used.
  The browser ran with an isolated test account; it does not establish live
  production event volume. Resource/download and DM events remain unintegrated.
  No push or deploy.

Next Analytics task: improve the existing authenticated URL analyzer into a
verified public YouTube intelligence slice, first testing provider-key behavior
with documented source provenance and clear unavailable states. Then add
resource-page events to this same Analytics 2.0 path; do not duplicate the
event pipeline.

## DM Automation ingestion reliability — 2026-12-16

### Findings and implementation

- Audited the existing Instagram webhook, signature middleware, trigger model,
  BullMQ service, worker, delivery reservation and trigger ownership tests.
  This is currently an Instagram inbound-message keyword path; it is not yet a
  verified comment-to-DM flow, connected-account OAuth experience, unified
  inbox or visual workflow engine.
- Fixed a message-loss path: when Redis was absent, the fallback queue only
  logged a skipped job and returned success. It now rejects with
  `DM_QUEUE_UNAVAILABLE`, allowing the webhook to return 503 for provider retry
  instead of acknowledging work that was discarded.
- Removed five-minute process-local event suppression. It could acknowledge a
  retried event after an earlier job had failed permanently. Events keep their
  deterministic SHA-256 IDs as BullMQ job IDs; worker-side `DmDelivery` already
  has a unique `(creatorId, eventId)` reservation to avoid a second completed
  send. Queue retries are still at-least-once; transport ambiguity and real
  provider idempotency need further handling.
- Exported `dmWorker` and a `queueConfigured` status alongside the existing
  queue. Removed raw inbound message text from webhook/worker logs. Corrected
  the source assertion that expected single-quoted queue connection names.
- Official Meta docs reviewed: the standard response window is 24 hours;
  comment private replies are a separate single-message capability with a
  seven-day deadline. General webhook notifications may be retried for up to
  36 hours, so process-local deduplication is insufficient. Graph API v21 is
  listed as available until 2027-01-21 and needs a planned version upgrade.

### Verification and critique

- Focused mock-DB Jest run passed 8 suites / 25 tests: webhook event IDs and
  retry behavior, signature mount/CSRF regression, no-Redis fail-closed queue,
  queue/worker connection separation, outbound token requirements, API failure
  handling and timeout. Initial default test startup hit sandbox `listen EPERM`
  for MongoMemoryServer; these suites do not need a database, and passed in
  `USE_MOCK_DB=true` mode instead.
- `npm run build` passed (CSS, Creator Pages bundle, runtime syntax: 166 files);
  `git diff --check` passed. No browser UI was changed in this backend slice.
- Live Meta delivery, OAuth scopes/token lifecycle, app review and provider
  permissions were unavailable, so no account or message delivery is claimed.
  Redis was not configured in this environment. Vercel explicitly disables the
  in-process worker; an external worker is not verified. Other providers,
  message-window enforcement, opt-outs, comment private replies, CRM lead
  consent and inbox are not implemented here. No push/deploy.

Next: implement explicit Instagram account capability/health state and enforce
the 24-hour inbound response window before worker sends. Then build a verified
authorized account-to-keyword-reply journey, including delivery-state handling;
keep comment private replies separate from inbound-DM replies and gate live
tests on app review credentials.

## DM Automation entry and local draft journey — 2026-12-16

### Implemented and verified

- The service catalog route previously fell through to the generic “coming
  soon” response; `/services/dm-automation` now renders the existing DM EJS
  page for the authenticated user.
- Replaced fabricated seeded workflows, replies, lead counts, conversion rate
  and trend chart with explicit unavailable states. Saved items are labeled as
  browser-only drafts; launch was replaced with “Save browser draft”. The local
  keyword simulator labels its output simulated and states that no platform
  account or visitor is contacted.
- Removed the DM page's inline event-handler attributes and bound its existing
  interactions through delegated listeners, preserving the existing CSP.
  Added the search element the page script expected but the view lacked.
- Browser review found horizontal overflow on mobile and oversized desktop grid
  tracks. Added minmax sizing, constrained grid children, wrapping controls and
  an internally scrollable interaction table. Playwright verifies the 390px
  page width and desktop main-column bounds.
- Chromium journey passed: authenticated entry, honest empty state, create a
  local draft, separately simulate incoming-DM keyword and post-comment flows,
  assert simulation logs/no “SENT” and no Graph API calls. Captures are under
  `test-results/dm-automation-DM-Automatio-3996d-d-keeps-draft-testing-local/`.
  Screenshot review confirms responsive sizing; the dashboard remains a legacy
  layout and is not the requested finished ManyChat-style product.
- Focused queue/webhook regressions passed 4 suites / 15 tests in mock DB mode.
  `npm run build` passed (Tailwind, Creator Pages bundle, syntax check: 166 JS
  files). Browser verification passed 1/1 with isolated MongoDB and installed
  Chromium; the first run reproduced mobile overflow, which was fixed and
  rechecked. Final `git diff --check` passed.
- Ordinary inbound DM webhook timestamps now travel into BullMQ. The worker
  fails closed for missing, malformed, implausibly future or 24h-expired event
  timestamps before looking up an account or attempting delivery. Comment
  events are still not accepted by this path. Window helper tests cover recent,
  expired, missing, malformed and future timestamps; webhook tests assert that
  the provider timestamp is retained in the queued job.

### Capability state and blockers

- **Instagram:** webhook signature checks and queued inbound text events exist;
  an old outbound Graph request exists. OAuth/account connection, professional
  eligibility, encrypted account tokens, subscriptions, a verified trigger-to-
  delivery journey, opt-outs, comment private
  replies and live delivery are **not implemented/live-verified**. The worker
  reads one legacy `Creator` record and token, so it is not multi-account or
  agency safe. Do not activate it as production automation.
- **Facebook Messenger:** not implemented or live-verified. **X:** not
  implemented; messaging endpoints are metered and require authorized project
  access. **LinkedIn:** not implemented; communications access is partner-gated.
  No account connection or message sends were attempted on any provider.
- Verified environment names are absent: `META_APP_ID`, `META_APP_SECRET`,
  `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `META_OAUTH_REDIRECT_URI`,
  `DM_TOKEN_ENCRYPTION_KEY`, Redis URL, and Instagram webhook verification
  token. OpenAI is absent. The app does not yet define an OAuth callback route,
  so credentials alone are not enough to test live delivery.
- Official docs rechecked for this cycle: Meta describes a 24-hour standard
  response window and a separate one-message private reply within seven days;
  its Instagram Login API uses `graph.instagram.com` and
  `instagram_business_manage_messages`, and says the Messenger API is no longer
  used for that Instagram Login flow. Existing sender still targets
  `graph.facebook.com/v21.0/me/messages`; do not treat that as migrated or
  compatible with the newer login path. LinkedIn Communications APIs exist but
  most permissions require explicit partner access. X exposes DM Event Read and
  DM Interaction Create at usage-based prices; no X calls or credits were used.
  Sources: [Meta messaging limits/private replies](https://developers.facebook.com/docs/messenger-platform/send-messages/#limits/),
  [Instagram API changelog](https://developers.facebook.com/docs/instagram/platform/instagram-api/changelog/),
  [LinkedIn API access](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access),
  [X developer platform pricing](https://developer.x.com/).
- To enable the next live-integration cycle: configure a Meta developer app
  with Instagram Messaging/API product and registered OAuth redirect/webhook
  URLs; provide app ID/secret, approved permissions and an eligible professional
  test account; establish a dedicated 32-byte token-encryption key; configure
  Redis and approve a continuously running worker host. App review/Advanced
  Access and account roles may be required before external users can authorize.
  No deployment, paid worker hosting or paid X API usage is authorized.

### Next DM-only action

Build Instagram OAuth/account storage as a workspace-scoped provider adapter
with encrypted credentials and explicit capability health. Then enforce inbound
message-window and opt-out policy before enabling real keyword replies. Keep
comment private replies distinct from ordinary DMs and require approved real
accounts to claim live verification. Defer Messenger, X, LinkedIn, workflow
builder expansion and load testing until Instagram has a verified account-backed
vertical slice.

## DM Automation provider and worker vertical slice — 2026-12-16

This section supersedes earlier DM status statements above where implementation
status has changed. It records local evidence only; the production app was not
deployed and no live provider account was authorized.

### Implemented in this workspace

- Instagram Business Login OAuth callback with single-use hashed state,
  one-time code exchange, long-lived token exchange, encrypted token storage,
  eligible professional account checks, actual scope capture, owner-scoped
  multiple-account persistence, refresh handling, account status/health and
  per-account webhook subscription. Account tokens are excluded from normal
  model reads and never sent to the page.
- Account-scoped incoming DM workflow drafts with exact/contains keyword
  matching, multiple keywords, account selection and gated activation. Signed
  webhook events route through BullMQ to a standalone worker. The worker checks
  event age, account and webhook health, opt-out state, messaging window,
  keywords, per-account quota and delivery reservation before calling the
  Instagram Login provider. Logs omit message bodies.
- Persisted opt-outs: STOP, UNSUBSCRIBE, CANCEL, END and QUIT suppress future
  automated sends; START and SUBSCRIBE remove suppression without sending an
  unsolicited confirmation. This is account-scoped; consent capture into CRM,
  manual takeover and human handoff are not yet implemented.
- Comment private replies use a distinct trigger/model, event queue job and
  provider call. They require an eligible owned post and separately enforce
  one private reply within seven days. Reels are rejected by the current
  capability guard. A comment itself is not treated as consent to follow-up.
- Dedicated `workers/dmWorker.js`, `npm run worker:dm`, Compose worker service,
  BullMQ retry jitter/concurrency, Redis-atomic per-account throttling,
  dead-letter queue, heartbeat, health response and graceful shutdown. Unknown
  provider delivery outcomes are recorded to avoid blind duplicate sends.
- Authenticated assistant registry tools list connected accounts and workflows,
  create paused drafts, validate real account/scope readiness, pause workflows
  and return worker health. External message activation is not exposed as an
  assistant action pending an approval/execution design.
- The UI shows connected-account identities/scopes, supports owner connection/
  disconnection and saves/manages paused DM and separate comment drafts. The
  browser simulator remains explicitly local-only. The account indicator now
  derives from connected-account data rather than a hard-coded status.

### Verification and critique

- Focused Jest run with isolated local MongoDB: **11 suites / 42 tests passed**
  across OAuth provider, account persistence/state, token encryption, trigger
  authorization, webhook normalization, queue delivery/ambiguity, opt-out and
  comment reply behavior, validators and assistant tools.
- `npm run build` passed: Tailwind CSS, Creator Pages bundle, runtime syntax
  validation for 175 JavaScript files. `git diff --check` passed before this
  final UI-status adjustment; rerun after the final edit.
- Browser journey `tests/e2e/dm-automation.spec.js`: **1/1 passed** with isolated
  MongoDB and Chromium. It verifies authenticated DM entry, honest unavailable
  account state, local draft/simulation behavior and no provider send. Screenshot
  review at desktop and mobile sizes showed no width overflow; critique also
  found legacy dashboard sections still visually clutter the page. Guided forms
  are functional, but this is not yet the requested ManyChat-like interface,
  visual builder or unified inbox.
- High-volume test was **not run**: k6 is unavailable and Redis/worker are not
  configured in this environment. No throughput, queue latency, recovery or
  capacity measurements are claimed. The controlled test script covers signed
  synthetic webhook ingestion only and is not a full account-scale simulation.
- Live OAuth, real incoming DM, comment private reply, token refresh, delivery
  reconciliation and platform rate-limit behavior were **not verified**.
  Browser-run startup confirms Instagram app secret, webhook verify token,
  OpenAI and Redis are not configured for this run. Meta app review/Advanced
  Access and authorized account roles are external requirements.
- External worker hosting, Redis persistence/backups/monitoring, multi-worker
  token-refresh locking, database/Redis fault drills, quota policy, agency
  workspace/roles/audit, Facebook Messenger, X, LinkedIn, visual workflow
  builder/versioning, template library, unified inbox, AI knowledge agent,
  CRM consent capture, DM analytics and MCP server remain incomplete.

### Capability status

| Capability | Classification | Evidence / blocker |
| --- | --- | --- |
| Instagram OAuth and encrypted account model | Implemented and locally tested; awaiting credentials/app approval | 3 focused service suites; no live app |
| Incoming DM keyword workflow | Simulation/provider-path tested only | Queue/worker/provider tests; no real user message or live send |
| Comment private reply | Simulation/provider-path tested only | Separate eligibility/window tests; real account/post not verified; Reels blocked |
| Durable worker | Implemented, local config only | Separate process/Compose and health code; no configured Redis or hosted supervisor |
| Multi-account per user | Implemented and owner-scoped | Model/routes/UI support; no agency tenant/team boundary model |
| Facebook Messenger | Incomplete | Separate provider adapter/account OAuth required; no implementation |
| X | Incomplete / credentials and usage cost gated | Capability disclosure only; no adapter or API calls |
| LinkedIn messaging | Restricted / external partner approval | No approved Communications access or adapter |
| Visual builder, inbox, AI agent | Incomplete | Guided forms only; no workflow canvas/agent runtime/inbox |
| High-volume reliability | Not load-tested | k6 and Redis unavailable; no measured results |
| Production readiness | Not ready | No live delivery, production worker, failure drill, complete agency isolation or platform review |

### Next DM-only action

Configure the Meta developer app, webhook and eligible test account using
`docs/DM_AUTOMATION_SETUP.md`; start isolated MongoDB/Redis plus the standalone
worker; then execute a supervised live Instagram incoming-message test before
expanding the editor or adding other providers. Do not advertise live automation
until that journey and the separate comment-reply journey pass against an
authorized account.

## Creator CRM verified data and transaction slice — 2026-12-16

This cycle was limited to Creator CRM. It improved truthfulness, safe writes,
and the existing creator-facing journey without rebuilding the CRM or changing
records already stored for users.

### Implemented

- Removed visit-time creation of sample brands, deals, invoices and media kits
  from both CRM entry controllers. Media-kit reads now return `null` when no
  user record exists, and model defaults no longer imply follower/engagement
  statistics. Existing records were not deleted or rewritten.
- CRM dashboard amounts now use persisted deals and invoices: expected value
  includes open deals only; realized revenue uses invoices explicitly marked
  paid; outstanding uses sent/pending/overdue invoices. Totals are grouped by
  each record's currency. New deals/invoices default to INR; old records with
  no currency remain labelled `Currency not recorded` rather than silently
  converting or assuming INR.
- Existing deal stage choices now include New Lead, Qualified, Contacted,
  Meeting Scheduled, Proposal Sent, Negotiation, Won and Lost while retaining
  legacy enum values for stored deals. Stage updates are owner-scoped and do
  not require resending immutable deal fields.
- CRM contact-history rendering uses text nodes for untrusted notes instead
  of `innerHTML`. Inline event attributes were replaced by delegated handlers,
  and outreach actions open user-controlled drafts/searches rather than
  reporting a message as sent. The authenticated CRM page now passes the CSRF
  token to its browser API client.
- Due tasks from the existing Task model appear as a compact upcoming-actions
  list. Mobile overflow from the shared topbar was corrected after the real
  browser check found 413px scroll width at a 390px viewport.

### Verification

- Focused Jest/MongoDB suites: **3 suites / 24 tests passed** for CRM summary and
  controllers, stage-only owner-scoped deal updates/mass assignment, and the
  existing collaboration entry behavior. Tests exercise the actual owner query
  and persisted update semantics; no suites were skipped or weakened.
- Playwright/Chromium browser journey: **1/1 passed**. It logs in, creates a
  brand/contact, persists a markup-like history note without executing markup,
  creates a deal and invoice in INR, marks the invoice paid, confirms expected
  value and paid revenue remain separate, checks for page errors, and asserts
  no horizontal overflow at 390px. Desktop, transaction-state and mobile
  screenshots were captured under `test-results/creator-crm-*`.
- The browser test exposed and led to fixes for a missing CSRF token and
  topbar overflow. A first attempt at the test also exposed tab reset after
  reload; the final test explicitly navigates to each section as the UI
  requires.
- `npm run build` passed after the final CRM-scoped CSS/CSRF refinement and
  roadmap update: Tailwind, Creator Pages bundle, and syntax validation of 175
  JavaScript files. `git diff --check` and EJS compilation also passed.

### Limits and next CRM action

- No real agency workspace/tenant boundary, team roles, contact/company model
  expansion, CSV import/export, duplicate merge, task scheduling jobs,
  deliverables/campaign views, sponsorship lifecycle, proposal generation,
  invoice partial payments/GST, CRM-specific AI, or CRM automations were
  implemented in this slice. The app's current records are owner-scoped, not
  agency-client isolated; do not describe them as workspace-isolated.
- Conversion rates and stage history remain unavailable because historical
  stage transitions are not recorded. Do not infer them from current stages.
- Prior visits may already have created sample rows through the former seeder.
  There is no reliable flag separating untouched samples from records a user
  later edited, so this cycle left all existing data intact for owner review.
- No production database, external sending, AI-provider, or agency permission
  verification was performed. Continue CRM-only with a staged data model plan:
  contact/company ownership first, then stage-history and task linkage, then
  workspace and role enforcement before exposing cross-client data.

### Continued CRM slice — contacts, transactions and assistant tools

This continuation adds working contact records and CRM-oriented assistant
actions on top of the persisted-data foundation. It preserves existing records
and the existing owner-scoped architecture; it does not establish agency
workspace isolation.

#### Implemented in this slice

- Contact profiles persist company association, social/profile fields, custom
  fields, tags, lead source, consent state/provenance, notes and activity.
  Search and pagination are owner-scoped. CSV import is bounded to 500 rows and
  rejects invalid rows; export escapes spreadsheet formulas. Duplicate email
  addresses are rejected. No contact merge workflow or document attachment
  storage was implemented.
- Deals now persist creator-specific pipeline type, expected close date,
  priority, optional contact relationship, lost reason and stage transitions.
  Open deals older than seven days are visibly marked stale; this is a
  timestamp-based operational cue, not a conversion prediction.
- CRM follow-up actions create actual linked Task records through the existing
  task service, which validates contact/deal ownership. Existing reminder
  delivery is not independently validated as durable or production-hosted.
- Invoice payments are recorded as an atomic ledger, support partial receipts,
  reject overpayment, prevent marking unpaid drafts as paid, and keep payment
  received separate from expected deal value. Currency totals stay separated.
- The shared assistant registry now has owner-scoped contact/company/deal
  actions, stage transitions, pending-task and revenue/pipeline reads, and
  private proposal draft creation. New AI contacts retain `unknown` consent;
  proposal generation uses saved CRM fields, clearly marks missing commercial
  terms for confirmation and cannot publish or send. These are tool primitives,
  not a complete conversational CRM AI or public MCP endpoint.
- Fixed a bug in the revenue assistant tool: it now passes actual company/brand
  rows into the shared summary calculation, rather than contacts.

#### Verification

- MongoDB-backed focused run: **6 suites / 43 tests passed** covering assistant
  CRM actions, CRM contact routes, invoice ledger, task ownership, CRM
  controller and mass-assignment behavior. Tests used the local system MongoDB
  binary after sandboxed ephemeral-port binding was denied; no tests were
  disabled or loosened.
- `npm run build`: passed CSS build, Creator Pages editor bundle and syntax
  validation of 178 JavaScript files.
- Playwright/Chromium rerun: **1/1 passed** including the persisted deal change
  to Qualified, contact/company, notes/XSS safety, partial/full invoice payment,
  linked follow-up task, CSV import/export and 390px layout. Desktop and mobile
  screenshots are available in `test-results/creator-crm-*`; visual review
  found the mobile layout fits the viewport but retains the legacy neo-brutalist
  theme and tall single-column metric stack. A premium CRM visual redesign is
  not complete.

#### Remaining CRM work and handoff

- Actual agency workspaces, memberships, role-based access, invitations, audit
  log and cross-client isolation are not implemented. All current CRM records
  remain creator-owner scoped.
- Incomplete requirements include contact duplicate merge/attachments, custom
  pipelines and accurate historical conversion analytics, sponsorship and
  campaign management, recurring reminder execution, documents/versioning,
  expenses/retainers/GST/profitability, CRM event automations, AI discovery,
  AI drafting from verified external research, and a contextual conversational
  business assistant. Revenue summary and proposal tools are not substitutes
  for those features.
- Do not run any automated cleanup of old sample-looking CRM data. Without
  origin metadata the app cannot distinguish it from user-edited records.
- Next CRM slice: formal workspace membership and authorization design/migration
  before exposing agency data, followed by campaigns/deliverables and a durable
  reminder execution path. AI integrations require configured provider keys;
  document engagement depends on Creator Pages analytics events.

### Content Intelligence — persistent creator voice foundation

This cycle continued with Content OS and Caption & Hashtag Studio only.

#### Implemented

- Added persistent, owner-scoped creator brand profiles with niche, intended
  audience guidance, categories, objectives, languages, writing samples,
  preferred/prohibited terms, branded tags and competitor handles. Profiles
  can be created, edited, deleted and have bounded feedback recorded; foreign
  profile identifiers are rejected rather than silently used.
- Replaced Content OS’s deterministic example “AI” content with structured
  provider-backed generation for ideas, hooks, scripts and captions. Without a
  configured provider the API returns an explicit unavailable response; it no
  longer reports canned suggestions as AI output.
- Caption & Hashtag Studio now accepts creator objective, content format,
  language and brand voice; captions are editable and one selected caption can
  be saved as a private idea in the existing Content OS store. Hashtags/keywords
  are described as relevance suggestions, not measured trends, reach, search
  volume or competition. Unverified song suggestions and fabricated AI usage
  balances were removed. Platform constraints: X recommends at most two tags;
  YouTube displays up to three and ignores all when a video contains more than
  60; Instagram’s five-tag cap is from current December 2025 reporting, not an
  official API validation. Reddit omits hashtags.
- Added owner-scoped assistant tools for profile reads, brand voice edits,
  caption/tag/hook/script generation and private content draft creation. These
  reuse Content OS models and the same AI service; no publish/schedule tool was
  added.
- Fixed a real CSRF failure discovered in the browser journey: Content OS
  mutation calls now send the page’s token, including profile and draft actions.
  Fixed mobile horizontal overflow in the shared header and content grid after
  a real 390px Chromium check measured 413px document width.
- Replaced CSP-blocked inline click attributes in Caption & Hashtag Studio with
  event delegation and keyboard-operable platform/tone controls. The browser
  now reaches the real generation endpoint and visibly reports the expected
  503 when no provider is configured; generation no longer silently no-ops.

#### Verification

- Focused MongoDB/Jest run: **5 suites / 44 tests passed** across Content OS,
  suggestion controller, structured AI normalization, profile ownership and
  assistant tools. Provider response tests are mocked; there was no live
  provider key. Final `npm run build` passed CSS generation, Creator Pages
  bundling and runtime JS syntax validation (181 files); `git diff --check` had
  no whitespace errors (Git printed a local fsmonitor IPC warning only).
- Playwright browser journey: **1/1 passed**. It creates a creator voice,
  confirms it remains selected after refresh and appears in Caption Studio,
  submits the generation workflow and verifies the honest no-provider response,
  checks for page errors and verifies no horizontal overflow at 390px. Desktop
  and mobile screenshots are in `test-results/content-intelligence-*`.
- Browser runs found and corrected the hidden profile details panel in the test,
  missing CSRF headers, CSP-blocked inline handlers and mobile overflow. Live
  AI output, real social accounts and analytics ingestion were not verified.

#### Remaining Content Intelligence work

- No configured AI provider in this environment. Set `OPENAI_API_KEY` (and
  optionally `OPENAI_MODEL`) to exercise real generation; no model call was
  made in this cycle. The profile’s audience field is creator guidance, not
  verified audience demographics.
- Historical analytics learning, account-specific profiles, competitor
  content research, URL/uploaded media analysis, transcripts/timestamped video
  review, trend feeds, full script editing/teleprompter export, content plans,
  performance attribution, agency workspace isolation, approvals and official
  publishing are not complete. No fake metrics or trend claims are shown as
  verified data.
- Next: add analytics-backed content performance linkage and provenance, then
  authorized content/media analysis and reusable planning; require supported
  account credentials before claiming platform personalization.

## Sponsorship engineering cycle — 2026-12-17

### Evidence and product decisions

- Audited the previous calculator and rate-card engine. The old headline estimate
  was based on hard-coded niche CPM and follower/engagement/rights multipliers
  without cited pricing evidence. Removed that baseline formula and its public
  compatibility endpoint now delegates to the same sourced estimator instead.
- Reviewed public research. Digital Berries' *Influencer Pricing Report India
  2026* publishes creator-listed rate cards from an October 2026 snapshot and
  grants CC BY 4.0 reuse. It reports medians and typical middle-50% asking-rate
  ranges for Instagram Reels. The report's counts/ranges are network asking
  prices, exclude GST/production/rights/paid amplification and are not completed
  deal values. Nano data is not shown as a supported cohort due small sample.
- EY's India report and WPP Media/Kantar's 2025 report provide market-size and
  campaign-selection context, not per-creator deliverable prices; neither was
  used to create a price benchmark. ASCI's current influencer-advertising
  guidance was reviewed as a disclosure requirement, not a rate input.
- Benchmark cohorts: Micro 10K–100K (n=237; ₹25K/₹40K/₹55K low/median/high),
  Mid-tier 100K–500K (n=378; ₹50K/₹70K/₹91K), Macro 500K–1M (n=82;
  ₹69K/₹100K/₹180K), Mega 1M+ (n=94; ₹100K/₹200K/₹300K). Rounded figures are
  reported by the source. Benchmark record contains source URL, license, report
  snapshot month, market, currency, platform, format, cohort sample, methodology,
  limitations and immutable version key.

### Implemented

- Added an indexed Mongoose benchmark model and idempotent upsert of four sourced
  cohorts. Existing API requests get the seeded evidence records without an
  external service. Versions are retained by key; a later source update should
  add a new version rather than rewrite historical estimates.
- Replaced the unsourced follower/engagement/rights multiplier calculation with
  a deterministic evidence lookup. Published cohort ranges are never adjusted
  using views or engagement because the source does not provide that relation.
  Unsupported platform/format/market/cohort combinations return an explicit
  unavailable state. Creator-entered quotes yield a separately labeled scenario.
- Added transparent arithmetic for deliverable quantity, creator-entered rights
  and exclusivity fees, production expense and agency commission. No currency
  conversion or hidden premium is applied. Creator-entered minimum rate is a
  preference only. Legacy rate-card quote composition remains based on prices
  supplied by the creator; its baseline CPM guess was removed.
- Reworked calculator copy and output to show evidence, sample, cohort, observed
  month, method, limitations, quote range, expenses and estimated net. Added
  responsive desktop/mobile inputs, manual scenario mode, text export, and
  authenticated CRM sponsorship draft creation with source context. Rate cards
  now default to INR for India-first use.
- Added private, owner-scoped saved estimate snapshots with the submitted
  pricing inputs, full returned source/methodology snapshot and pricing version;
  listing is capped at 50 and the UI shows the last 20 for comparison. New
  benchmark versions do not rewrite these saved snapshots. Account deletion
  removes saved sponsorship estimates and rate cards by owner.
- Added `calculate_sponsorship_rate` to the typed assistant tool registry; it
  invokes the same pricing service and cannot create/send a deal.
- Browser review found the old UI's required but unused rights selects blocked
  submission and its POST omitted CSRF. Removed those fixed multipliers and sent
  the application's CSRF token. CSP-blocked inline actions were converted to
  delegated listeners. A measured 390px overflow was fixed with scoped layout
  and control sizing.

### Verification and remaining work

- `USE_MOCK_DB=true npm test -- --runInBand --runTestsByPath
  tests/services/sponsorshipPricingService.test.js tests/rateCardEngine.test.js`:
  2 suites, 35 tests passed. Tests cover sourced range multiplication, cost/fee
  arithmetic, unsupported evidence, manual scenario, invalid inputs and existing
  user-entered package quote logic.
- `npx playwright test tests/e2e/sponsorship-intelligence.spec.js` with isolated
  MongoDB 8.2.0 and Chromium: 1/1 passed. Verified login, database-seeded
  benchmark, source presentation, saving/listing a versioned estimate, CRM deal
  create/read persistence, unsupported YouTube unavailable state, user-entered
  scenario and 390px no-overflow.
  Desktop/mobile screenshots are in `test-results/sponsorship-intelligence-*`.
- `npm run build` passed (CSS, Creator Pages bundle, syntax checks); the targeted
  test run passed. `git diff --check` showed no whitespace errors; Git emitted a
  local fsmonitor IPC warning during that check, unrelated to the diff.
- Live platform account metrics, creator Analytics import, verified final deal
  outcomes, AI negotiation/document analysis, proposal/rate-card PDF/public
  workflows, sourced benchmarks outside India Instagram Reels, packages UI,
  brand discovery, revenue integration, privacy-preserving cohort aggregation,
  permissions for agency workspaces and a user-facing benchmark browser remain
  incomplete. AI provider was not configured or called. No external send or
  production environment was tested.
- Next: add source-reviewed YouTube/Story and other format records only if their
  measurement dispersion is adequately documented; then connect authorized
  account metrics and CRM deal outcomes without changing historical estimates.

## Global AI assistant engineering cycle — 2026-12-17

### Scope and decisions

- Read `AGENTS.md`, `ROADMAP.md`, `PROGRESS.md`, `DESIGN.md`, the skill guide,
  async error handling guidance and installed context engineering, API design,
  security, test, frontend and observability skills. Preserved the pre-existing
  sponsorship calculator edits in this workspace; they are separate changes and
  are not attributed to this assistant cycle.
- Kept Express/EJS, Mongoose, Zod, the current OpenAI SDK and existing BullMQ/
  Redis. Did not install an overlapping orchestration framework.
- Selected a compact server-side JSON action loop, maximum four tool steps and
  bounded history. Every model-proposed tool name and input goes through the
  existing registry's Zod schema and owner checks. Provider selection is explicit
  server configuration; no automatic provider handoff occurs.

### Implemented

- Central provider gateway adapters for OpenAI, compatible OpenRouter/Ollama,
  Anthropic Messages and Gemini JSON generation, with request timeout handling,
  structured JSON parsing, provider/model status and no local-template fallback
  on the agent path. Refactored Content Intelligence and resource-page drafting
  to use the gateway. Token calls are reserved against an atomic per-user daily
  Mongo counter (default 100; configure `AI_AGENT_DAILY_CALL_LIMIT`); reported
  token counts are visible while costs remain explicitly unknown.
- Added global floating assistant panel to authenticated shared layouts plus the
  full assistant workspace. Alt+A opens it; Escape closes it. Opening the panel
  leaves the current page and its unsaved browser state in place. Added a
  background-task entry and task history view.
- Added Mongoose records for execution audit, exact-action approvals, personal
  opt-in memory, durable tasks, usage counts and short-lived idempotency results.
  Audit records retain input hashes/outcomes/duration/error codes, not raw
  prompts. Account deletion now removes these records.
- Added authenticated agent/tool/status/usage/memory/task/approval endpoints.
  Memory is owner-scoped and inspectable/editable/deletable. Tool retries use an
  owner+key, normalized-input hash and 24-hour retention. Resource-page and
  Smart Bio publishing and Instagram keyword activation require an exact
  normalized input, owner-bound, expiring, one-use approval; direct tool calls
  cannot skip that gate.
- Added a separate `creatoros-ai-agent` BullMQ queue and
  `workers/assistantAgentWorker.js` with task records, retry checkpointing,
  graceful shutdown and cancellation checks between agent steps. Added
  `npm run worker:assistant` and `docs/AI_AGENT_SETUP.md`.
- Removed false local virality/reach/post-time/SEO scores and generic quantified
  impact from the legacy assistant utilities. Text checks and hashtag suggestions
  now explicitly disclose unavailable ranking/performance and popularity data.

### Verification and limitations

- `npm run build`: passed; CSS and Creator Pages bundle built; runtime syntax
  check passed (195 files at the time of run). Assistant browser scripts parsed
  with `node --check`; assistant/footer EJS compiled; `git diff --check` passed.
- Focused MongoDB run: 5 suites / 27 tests passed for assistant tool execution,
  exact approval and replay denial, same-workspace isolation, memory ownership,
  idempotent CRM create, provider-offline behavior, content generation and
  account-deletion cleanup. The first sandboxed invocation could not bind the
  ephemeral MongoDB port; rerunning the local isolated test command with local
  bind permission passed. One mocked-provider test was updated to set the now
  required explicit model. Uses isolated MongoDB, not production data.
- Playwright global assistant journey: 1/1 passed in cached Chromium. Verified
  the panel on `/my-links`, route preservation/unsaved page state, honest
  no-provider failure, desktop/mobile panel display, no added mobile document
  overflow on the already-responsive host route, Escape close and no browser
  page errors. Screenshots: `test-results/global-assistant-*/`.
- No live model provider key, Redis, social account or MCP client was configured.
  No live model action, Redis worker recovery, load capacity, streaming response,
  external message or public production operation was verified. Background
  cancellation cannot abort a model or application call already in progress.
- Agency workspace roles, document RAG, streaming, file attachments, scheduled
  agents, external MCP, skills/custom workflows, artifact version management,
  advanced analytics/DM tools and specialized agents remain incomplete. Current
  service tools are owner-scoped; they do not establish agency tenant isolation.
  The previous full Jest baseline was already red (111/121 suites, 15 failures)
  and had open handles; this session ran relevant focused suites, not the full
  suite or any load test.
- MCP research: official TypeScript SDK documentation identifies its current v2
  line as ESM-only and Streamable HTTP as the recommended remote transport. No
  dependency was added; resolve the CJS/Express adapter, protocol auth, token
  lifecycle, license and compatibility test before exposing a network endpoint.

### Next action

Configure one provider and isolated Redis/MongoDB, then verify a real
owner-authorized `shorten_url` agent run and a publish approval in a local test
environment. Next, host the assistant worker separately and exercise restart,
duplicate job and cancellation recovery before building MCP or RAG. Use the
current official MCP v2 package only after its license and Express integration
have been reviewed.

## Ecosystem integration and readiness audit — 2026-12-17

### Current service classification

This is a source and existing test-evidence audit, not a claim that every route
or production integration was exercised in this cycle.

| Area | Classification | Evidence / remaining gap |
| --- | --- | --- |
| Titi URL Shortener | Implemented and locally verified | Persisted create/edit/password/expiry/redirect/QR/analytics and browser journeys are recorded in the Titi cycle. Production redirect load and monitoring are unmeasured. |
| Creator Pages & Files | Partial; local persistence tested | Draft/publish snapshots, editor and local file/download flows have focused route tests. Durable production object storage, scanning, signed private delivery, lead capture and unified events remain open. |
| Smart Bio | Implemented core journey; locally browser/regression verified | Publishing/templates/analytics have prior Chromium/Jest evidence. Workspace/team roles and broad cross-service resources/events remain open. |
| Analytics & Creator Intelligence | Partial | Native URL/Bio/CRM sources and selected snapshots exist. Authorized social/ad ingestion, normalized provenance across services and operational ingestion capacity are incomplete. |
| DM Automation | Partial; provider path tested, not live-verified | Instagram account/OAuth/worker code exists and provider limits are labeled. No live authorized delivery or external worker recovery in this environment; Facebook, agency workspace and unified inbox are incomplete. |
| Creator CRM | Partial; local record journeys tested | Contacts, deals, payments, tasks and owner filters exist. Agency tenancy/roles, campaigns, proposal lifecycle, automations and broad analytics linking are incomplete. |
| Content Studio | Partial; provider path requires configuration | Brand profiles and structured generation exist. Performance-learning loop, complete calendar/publishing and competitor/trend evidence are incomplete. |
| Monetization Studio | Partial; deterministic calculation and focused tests recorded | Current benchmark data covers a narrow Indian Instagram Reel asking-rate cohort. Not a broad market rate card or live deal history; pricing/contract/opportunity breadth remains incomplete. |
| Global AI Assistant | Partial; tools and UI tests pass | Shared provider gateway, owner-scoped tools, exact approvals, opt-in memory and a BullMQ worker exist. No live model/Redis; streaming, RAG, MCP, agency roles and broad verified cross-service plans remain incomplete. |
| MCP | Missing | No server, external client, scoped token protocol or compatibility test. |
| Authentication/settings | Core auth locally tested; hardening added | JWT, password reset/verification, CSRF and rate limits exist. MFA and full session/device management remain unverified. Production startup rejects missing JWT secret; middleware mock identity is now explicitly non-production only. |
| Workspaces / agencies | Incomplete | Most data remains owner-scoped; do not market this as agency tenant isolation. No shared membership/role model or migration exists. |
| Workers/operations | Partial; hosting blocked | BullMQ worker processes and health code exist. No configured production Redis/worker supervisor, restart/fault drill, backup restore drill, or measured throughput. |
| Unified home, events, campaigns, search and notifications | Incomplete/inconsistent | Existing dashboard/search/activity components are not a single workspace-aware product contract. No versioned cross-service event/outbox or shared campaign entity has been verified. |

### Remediations completed in this audit

- Closed the authentication middleware's synthetic-user path unless explicit
  mock DB mode is enabled outside production; regression covers missing
  `JWT_SECRET` in production. The application entry point already fails startup
  without that secret; the middleware now independently fails closed too.
- Restricted `MOCK_DOMAIN_VERIFICATION` to non-production, with a production
  regression proving DNS failure cannot mark an arbitrary domain verified.
- Replaced the legacy `/api/ai/generate` local fixture-success response with the
  shared AI gateway, bounded prompt/context input, structured output validation,
  and explicit provider/model unavailable responses. No provider response is
  presented as real when configuration is absent.
- Replaced permissive default CORS with an allowlist from `CORS_ALLOWED_ORIGINS`,
  `APP_URL` and `BASE_URL`; localhost origins are accepted only outside
  production. Same-origin behavior is unchanged.
- Reworked the standalone Compose stack to require non-default JWT, MongoDB,
  Redis and application-origin configuration; MongoDB/Redis ports are no longer
  published to the host. It runs dedicated DM and assistant workers with
  restart policies and health dependencies, and no longer launches legacy
  `worker.js`, whose email/AI handlers only simulated completion. Added
  deployment boundary and operator instructions in
  `docs/DEPLOYMENT_READINESS.md`. Ruby parsed the Compose YAML and
  `git diff --check` passed. Full Compose interpolation validation could not
  run because the installed Docker CLI has no Compose subcommand/plugin.
- Removed the last false-success generic worker handler: `worker.js` now exits
  with an explicit migration error instead of marking mock email/AI jobs
  complete. Development Compose now runs the real assistant worker alongside
  the separate DM worker. A subprocess regression verifies the legacy command
  fails loudly; its focused Jest test passed. Docker builds now use `npm ci`
  against the lockfile, and `.env.example` has usable local Mongo/Redis
  defaults with a note for Compose service credentials.
- Removed fabricated home-dashboard counters, month-over-month percentages,
  and sample links. The current dashboard uses persisted owner-scoped URL stats,
  bounded five-link listing, and a Mongo aggregation grouped by retained visit
  day/source. Empty chart and link states are explicit. Added a supporting
  compound query index. Mock and real-Mongo dashboard tests cover archived
  links, owner isolation, totals, event windows and empty accounts.
- Fixed the shared mobile navigation conflict: the global layout and per-page
  dashboard scripts had competing click handlers, while the dashboard CSS hid
  the drawer. One shared handler now switches between desktop collapse and a
  mobile drawer, with outside/Escape close, focus return, and ARIA state. The
  mobile CTA becomes an accessible icon button; dashboard table empty copy fits
  narrow screens.
- Replaced fake dashboard defaults (32 links, 1,256 clicks, +12%/+18%, and a
  sample “abc123” row) with persisted user-scoped URL stats, the actual join
  date, a five-item recent-link query, and recorded 30-day visit aggregates.
  Empty accounts now show empty states; the chart explicitly describes retained
  events while the lifetime click card uses URL counters. Added a compound
  user/archive/recent index and mock-backed tests for isolation, archived links,
  event dates, and empty accounts.
- Fixed stale test contracts (billing parser source formatting, sponsor Mongoose
  chains/ObjectId/$set, Google login `.select`, suggestion defaults, CRM stage,
  assistant provider wording, scoped CSP exception, and DM worker connection
  names) without removing behavioral assertions. Restored Mongoose connection
  property descriptors in health/task tests; this fixed the combined-suite
  `readyState` mutation failure.
- Applied `npm audit fix --ignore-scripts` without force. Semver-compatible
  updates include Mongoose 8.24.14→8.24.15, BullMQ 5.78.1→5.81.6 and
  transitive semver/msgpackr patches; no major upgrades or dependency scripts.

### Verification and launch blockers

- Full Jest after test-isolation repairs: **135 suites passed, 818 tests passed,
  1 skipped**; no heap exhaustion. Jest still warns that the process does not
  exit promptly. `--detectOpenHandles` completed the tests but produced no
  actionable trace before the runner remained alive and was interrupted; the
  residual open handle is therefore unresolved, not fixed.
- Focused security/CORS/domain/AI/gateway suites: **5 suites / 35 tests passed**.
  Repaired previously failing suites and connection-isolation checks: **13
  suites / 45 tests passed**.
- `npm run build` passed after runtime and dependency changes (196 JavaScript
  files); assistant browser scripts passed `node --check`; Creator Pages build
  completed; `git diff --check` passed.
- After the production CORS policy change, Playwright passed **3/3** across the
  global assistant and both Smart Bio journeys at desktop/mobile states. It
  confirmed the assistant's no-provider error is honest and Smart Bio still
  publishes, updates, measures and unpublishes without a regression.
- The final CORS middleware integration case separately passed in its focused
  suite after the full 135-suite run; it asserts that configured origins receive
  CORS response headers and an unlisted origin does not.
- Focused post-change checks passed: **3 suites / 5 tests** for Mongo-backed and
  mock dashboard aggregation plus the worker guard; Playwright passed **4/4**
  dashboard, assistant and Smart Bio journeys, including 390px no-overflow and
  responsive navigation checks. Desktop/mobile dashboard screenshots were
  captured under `test-results/dashboard-truth-*/` (ignored local artifacts).
- The final combined Jest rerun passed: **137 suites passed, 823 tests passed,
  1 skipped**. The notification uniqueness test now verifies the actual partial
  unique index before checking duplicate rejection. Jest still emitted its
  post-run open-handle warning; the test assertions completed, but the process
  required interruption and the handle source remains unresolved.
- Production URL inspection was unavailable through the web inspection tool.
  No production configuration, data, live account, provider, worker or
  deployment was inspected or modified.
- Current `npm audit --omit=dev` still exits nonzero with **14 findings: 3
  critical, 4 high, 7 moderate**. Critical MongoDB driver exposure is reachable
  through Mongoose 8's driver and the `rate-limit-mongo` v2 dependency; npm's
  suggested full fix includes major migrations. High findings include
  Nodemailer (major upgrade), Zod (v4 migration) and Underscore through
  `rate-limit-mongo`; moderate advisories include `swagger-jsdoc`'s `glob`
  chain. These were not force-upgraded because compatibility and runtime paths
  remain unverified. Dependency audit is a production launch blocker.
- No load tests, Core Web Vitals baseline, production performance sample, cost
  estimate, backup restore drill, object-storage deployment, or worker recovery
  test was conducted. There is no verified capacity claim.
- The Compose deployment configuration is not production-verified: TLS
  termination, secret-manager integration, resource limits, operational
  monitoring and backup/restore remain operator work. `docker compose config`
  could not be executed in this environment (Docker CLI reports unknown `-f`).
- The development assistant worker has not been exercised with a configured
  AI provider in this cycle; task execution remains unverified without provider
  credentials and Redis.
- The existing homepage dashboard now reports only short-link metrics. It does
  not yet aggregate other service data; the unified creator/agency dashboard
  remains incomplete.
- Cross-workspace isolation, shared event delivery/campaign attribution,
  notification/email integration, global search across all services, unified
  onboarding/dashboard, broad account capability matrices and deployment
  pipelines remain incomplete.

### Next highest-value action

Resolve the critical MongoDB/rate-limit store dependency path with a reviewed
compatibility plan (Mongoose major migration or safely replacing the vulnerable
Mongo store), then update Nodemailer/Zod/OpenAI and tooling advisories in
bounded migrations. Keep production blocked until the full suite exits
cleanly, authorization boundaries are consistently workspace-scoped, and live
worker/storage/backup verification is available.

## Smart Bio browser QA — 2026-12-17

The saved Vercel Agent Browser captures of `/bio/templates` at 390 and
1440 px show the required username field and “Create my page” action. Save
and Publish are disabled. At 390 px the selected Templates tab is partly
clipped in the navigation strip, though the snapshot names it in full. Both
samples returned HTTP 200 with document width equal to viewport width, zero
page or console errors, and no failed requests. Template selection after
claiming a username remains unverified by these captures.

Evidence from the isolated fixture includes the [report and snapshots](artifacts/harness/browser-logs/8be0d1e8-69e6-44ae-896e-2dbce72f328d/) and the [390 px](artifacts/harness/screenshots/8be0d1e8-69e6-44ae-896e-2dbce72f328d/_bio_templates-390.png) and [1440 px](artifacts/harness/screenshots/8be0d1e8-69e6-44ae-896e-2dbce72f328d/_bio_templates-1440.png) screenshots.
