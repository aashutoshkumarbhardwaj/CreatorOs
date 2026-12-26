# Smart Bio 2.0

## Implementation plan and architecture

The requested product brief is the specification. Build order:

1. Consolidate the duplicate bio routes; add validated, versioned draft and published snapshots to the existing `BioProfile` collection.
2. Add ownership-scoped APIs, stable tracked destinations, real analytics events, leads, and persistent media.
3. Build an accessible EJS editor and a browser/server shared block renderer, with independent template definitions.
4. Verify persistence, publishing isolation, legacy URLs, validation, authorization, and public rendering against real MongoDB.
5. Document migration, configuration, deployment checks, measured results, and infrastructure limitations.

Keep Express 5, EJS, Mongoose, JWT authentication, CSRF middleware, and the existing deployment entry point. A second Next.js or Vite application would add routing, cookie, build, and hosting coordination without improving server-rendered public pages. The editor uses modular JavaScript, native accessible controls, and CSS tokens. Public pages and live previews share one renderer. Existing Zod, QRCode, and Sharp dependencies cover validation, QR exports, and image processing. No separate authentication or database is introduced.

## Audit findings

- `index.js` shadows `routes/bioRoutes.js` with duplicate `/bio` and `/bio/save` handlers, with different validators and ownership behavior.
- Existing saves immediately change public content. No publish snapshot, revision conflict detection, or unpublish state exists.
- The editor displays an unconfigured domain, uses CSP-blocked inline event handlers, duplicates its save listener, and stores avatar data URLs in MongoDB.
- Click requests lack CSRF tokens; counters do not represent a dated analytics history. Public pages contain owner preference controls.
- `/bio/preview` relies on the account alias rather than page ownership. Existing username validators disagree on maximum length.
- `BioProfile` already has unique owner and lowercase handle indexes. Preserve this collection and its legacy fields.
- The existing file vault uses Hugging Face storage; Smart Bio can reuse that configured service through a small image-only adapter. Production must never fall back to filesystem storage.
- The app uses JWT authentication and optional Passport Google OAuth. No Express session middleware is installed; `SESSION_SECRET` references in older documentation do not establish session persistence.
- Vercel routes all requests to Express. Docker uses Node 22; Nginx passes traffic to Express. Keep these entry points.

## Verification contract

Test through authenticated HTTP draft/publish APIs, public HTML and redirects, analytics and lead APIs, and media handling. These are the user-visible interfaces requested in the brief. Use an isolated real MongoDB, never mock mode, for persistence tests. Browser tests must cover editor interactions and responsive rendering where browser tooling is available. A passing syntax check is not runtime or security evidence.

## Creator workflow

1. Sign in with the existing CreatorOS account and open `/bio`.
2. Claim a case-insensitive username (3–30 letters, numbers, hyphens, or underscores). Reserved application names cannot be claimed. Usernames are permanent in this version.
3. Add a display name, bio, profession, optional location/contact email, avatar, cover, and social URLs. Public contact information is intentionally visible to visitors.
4. Add blocks in **Links & Blocks**. Drag the handle, or use Move up/down. Duplicate, delete, hide, and undo/redo changes. The editor keeps up to 50 in-memory undo states.
5. Choose a template, preview it with your own content and apply it to your draft. All 48 designs have phone previews. Use the Signature filter to find the original nine. Gallery thumbnails use the same public renderer and stylesheet as live previews and published pages. Preview with my content uses the actual draft. Switching templates resets appearance overrides and preserves all content.
6. Autosave waits one second after editing. **Save** flushes the draft immediately. Wait for **All changes saved** before changing devices.
7. **Publish page** or **Update published page** copies the saved draft into the public snapshot. Existing publication stays visible while a new draft is edited. **Unpublish** hides the public page and its redirect destinations without removing the draft.
8. Copy the published URL, open it in a private browser, or use Share for native sharing and PNG/SVG QR downloads. Instagram: Edit profile → Links → Add external link. YouTube: Studio → Customization → Profile → Links.

On desktop, drag the vertical separators to resize the navigation and live preview panels. Focus a separator and use the arrow keys for 16 px adjustments; Home/End move to the allowed width limits. These UI-only widths are remembered in local browser storage and do not contain page content. The preview separator hides when the preview moves to its mobile toggle layout.

Network failures retain the current in-memory edit and show a retry message. Save retries after connectivity returns. Conflicting tabs return HTTP 409 and preserve the losing tab's local draft; download its JSON backup in Settings before reloading. Backups are downloads, not an alternate persistence layer. Undo history does not survive refresh.

## Routes and namespace decision

| Route | Behavior |
| --- | --- |
| `/bio`, `/bio/editor` | Authenticated profile editor; `?tab=blocks` opens blocks |
| `/bio/appearance`, `/bio/templates` | Appearance controls and template gallery |
| `/bio/analytics`, `/bio/settings` | Analytics/leads and publication/SEO settings |
| `/bio/preview` | Owner's saved draft; no analytics; noindex |
| `/b/:username` | Canonical public bio page, no authentication |
| `/u/:username` | Compatibility alias when there is no matching URL-shortener record |
| `/@username`, `/bio/:username`, `/:username` | Historical public aliases; registered application routes take priority |
| `/r/:pageId.:blockId[.:itemId]` | Resolve only enabled, published, stored destinations; record click and redirect |
| `/bio/privacy`, `/bio/report/:pageId` | Analytics/form privacy information and abuse reports |

`/u/:shortId` is already used by CreatorOS's URL shortener. A matching shortener record takes priority there, including password/expiry behavior. `/b/:username` avoids this shared namespace and remains unambiguous. This is why copied links and canonical metadata use `/b/`, rather than the brief's suggested `/u/` canonical route. All historical bio aliases remain where they do not conflict with existing application routes.

The public origin comes only from `BIO_PUBLIC_ORIGIN`, `APP_URL`, or `BASE_URL`, in that order. Production requires a public HTTPS origin without credentials, a path, a query, or a fragment. There is no fallback to a fabricated production domain or the incoming Host header. A missing/invalid origin blocks publishing and sharing. Development can fall back to localhost.

Public content is server-rendered. It contains title/description, canonical and Open Graph tags, Twitter metadata, and optional preview imagery. Drafts, unpublishing, and indexing preferences set noindex appropriately. Pages and redirect responses deliberately use no-store, including CDN-specific headers, so unpublishing takes effect immediately and cached HTML cannot bypass view tracking.

## Data and consistency

The existing `BioProfile` collection and legacy fields remain. New fields are `schemaVersion`, `revision`, `draftContent`, `publishedContent`, `publishedRevision`, `publishingStatus`, and `publishedAt`. Empty snapshot objects are preserved with `minimize: false`; API responses also restore schema defaults. New users start with a draft. Legacy profiles become published snapshots to preserve existing public pages.

Embedded blocks match the page's read/write access pattern. Limits are 60 blocks, 12 items per composite block, 15 profile social accounts, and 180 KB of normalized snapshot JSON. The Express JSON parser is bounded at 256 KB. Each block and item has a stable ID. Published links continue to work while blocks are changed or deleted in a draft.

Every modern write includes the current revision. Updates use `{userId, schemaVersion: 2, revision}` with an atomic increment. A stale revision never overwrites another saved draft. Publishing validates the complete snapshot before atomically replacing the public snapshot; unpublishing atomically changes visibility. The account's unrelated `User.alias` is never changed.

Owner and handle indexes remain unique. An additional unique index with English collation strength 2 enforces case-insensitive handles at the database level, including raw MongoDB inserts. Registration waits for index initialization. Existing case-colliding data must be resolved before rollout.

Additional collections:

| Model | Purpose and indexes |
| --- | --- |
| `BioAnalyticsEvent` | Actual view/click events; page/date/type and page/visitor/date indexes; 180-day TTL |
| `BioLead` | Submitted name, email, message, block ID, explicit consent and statement; page/date and page/ID indexes; one-year TTL |
| `BioAbuseReport` | Page ID, reason and timestamp; page index; 180-day TTL |
| `BioRateBucket` | Shared MongoDB rate counters with HMAC actor keys and expiry TTL |

Account deletion removes bio profiles, events, leads, reports, and associated upload records through the existing deletion flow. The existing account-deletion transaction still requires a replica set in production. Rate buckets expire independently and contain no plaintext IP or account ID.

## APIs

All `/bio/api/*` routes require the existing JWT authentication. Writes also require CSRF and deny contributor roles. Success responses use `{success: true, data}`. Module errors use `{success: false, error: {code, message, fields?}, message?}`. Existing global authentication/CSRF middleware retains its established error contract.

| Method / endpoint | Input / result |
| --- | --- |
| `GET /bio/api/page` | Owner state, draft, revision, publication state, configured public URL; null before creation |
| `POST /bio/api/page` | `{username}`; HTTP 201, or 409 on an owner/username collision |
| `GET /bio/api/username/:handle` | Availability and validation feedback |
| `PUT /bio/api/draft` | `{revision, content}`; whole-page save covers profile, blocks, ordering, appearance, template and SEO |
| `POST /bio/api/publish` | `{revision}`; validate and publish saved content |
| `POST /bio/api/unpublish` | `{revision}`; preserve snapshots and hide public access |
| `POST /bio/api/media` | Multipart `file`; validated, optimized persistent image URL |
| `GET /bio/api/qr?format=png|svg` | Download QR for the current published, configured public URL |
| `GET /bio/api/analytics` | `range=today|7|30|90|custom`; custom uses `start=YYYY-MM-DD&end=YYYY-MM-DD`; UTC, up to 90 inclusive days |
| `GET /bio/api/analytics.csv` | Same filters; daily views and clicks as CSV |
| `GET /bio/api/leads` | Latest 50 submissions; opaque `before` cursor and `next` cursor |
| `DELETE /bio/api/leads/:leadId` | Delete only an owned submission |
| `POST /bio/public/:pageId/leads/:blockId` | Public form: `name?`, `email`, `message?`, `consent=true`, `_csrf`, optional honeypot `website` |
| `POST /bio/report/:pageId` | Public abuse report: `reason`, `_csrf` |

Separate per-field CRUD endpoints are unnecessary: the revisioned snapshot save provides atomic block reordering, profile/appearance updates, and template changes. This avoids partial multi-request updates and simplifies undo/redo. Public HTML deliberately contains neither a private draft bootstrap nor account secrets.

`POST /bio/save` remains a legacy draft-only adapter. Existing pages require `revision` (428 if absent); it preserves omitted content. `/bio/preferences` returns 409 directing callers to draft/publish. Old `/bio/track/:linkId` POST beacons return 410 because tracking moved into real redirects. The old public preference controls were removed. Imports of `controller/bioController.js` have compatibility exports.

## Blocks, templates, and rendering

Smart Bio and Creator Pages share the same 48 template IDs. Each of the
39 original presets has its own illustration or image in
`public/assets/editions/`. The two editors and public views use shared
button and background styles from `public/css/editions.css`. Smart Bio
background overrides replace the artwork. Where a saved color depends on
the old light defaults for Aurora, Emerald Minimal, Visual Portfolio or
Creator Spotlight, the renderer retains those defaults if the new ones
fail the publish contrast check and the old ones pass.

The Signature
collection adds Sky Ticket, Ink Press, Winter Radio, Cloud Soft, Rain Window,
Pink Pop, Green Room, Pride Arc and Kraft Paper. The gallery uses generated
portraits and example links. Applying a template retains your actual profile
and links. In Smart Bio it also resets appearance overrides to the template
defaults. Use Undo to restore the previous style before leaving the editor.


`public/js/bio-registry.js` is the extensible block/template registry. `bio-types.d.ts` documents the typed snapshot/block contract. The server enforces the contract with Zod. `bio-renderer.js` runs unchanged in Node and the browser; its escaped output powers public HTML, the live iframe, and full-screen previews. Preview frames are sandboxed, forms/links are inactive, and previews do not request public page URLs. Public countdowns and form submission enhancements use the small `bio-public.js` file; public links, basic form posts, FAQs, and page content work without that script.

Thirty-one supported blocks: website link, featured link, social accounts, heading, formatted text, image, divider, spacer, contact link, email, WhatsApp, phone, YouTube, Spotify, podcast, gallery, portfolio, product, affiliate product, newsletter, creator updates, booking, downloadable resource, testimonials, FAQ, bento, featured content, countdown, lead form, collaboration form, and columns. Creator updates are authored in the draft and render in creator-defined order on the public page; subscription email alerts are not sent without a configured delivery integration.

Rich text supports escaped text, line breaks, `**bold**`, and `*italic*`. Arbitrary HTML is never accepted. The platform picker supports Instagram, YouTube, X, Facebook, LinkedIn, TikTok, GitHub, Threads, WhatsApp, Telegram, Discord, Snapchat, Spotify, Pinterest, Twitch, Reddit, Medium, Substack, Email, websites, and custom HTTPS destinations. Username inputs generate standard profile URLs; phone and email entries are validated. Accounts can be reordered and removed. Public navigation uses inline, self-hosted SVG marks and tracked redirects. YouTube and Spotify embed URLs are constructed from allowlisted hosts and paths; unsupported links retain a functional external link. Third-party playback and content availability remain controlled by those platforms. Affiliate cards include a visible disclosure. Newsletter blocks collect consented subscribers in the owner's dashboard; they do not pretend to send email campaigns or provision an external mailing provider.

Templates are independent of user content. The featured theme collection includes Pure White, Obsidian, Creator Answers, Soft Paper, Emerald Minimal, Social Spectrum, Creator Spotlight, Influencer Glow, Digital Creator, Ocean Glass, Aurora, Midnight Sky, Frosted Studio, Creator Bento, Developer Bento, Visual Portfolio, Product Showcase, Modern Magazine, Luxury Noir, Fashion Editorial, Studio Serif, Bubblegum, Retro Wave, Pixel Club, Pop Art, Musician Studio, Podcast Studio, Video Creator, Artist Canvas, Botanical, Sunset, Festive Studio, and Soft Bloom. Six existing themes (Influencer Studio, Personal Brand, Agency Studio, Digital Storefront, Midnight, and Neo Brutalism) remain selectable too. Existing template IDs remain stable for saved pages. Themes use the shared renderer and stylesheet, with layout, type, header composition, card treatment, background, and social presentation variants. Token overrides include backgrounds/overlay, font/size, text/accent/card colors, radius/border/shadow/glass, spacing/padding/width, layout, avatar shape, header and social presentation. Reset restores template defaults. Creator Answers styles native FAQ blocks as an authored question panel. It does not generate AI answers. A visitor-facing AI assistant remains unavailable until a page-scoped answer source and permissioned provider flow are implemented.

### Feature parity and infrastructure boundaries

Bio Link's current public feature list includes themes, custom domains, analytics, embeds, multiple websites, email subscribers, creator posts/updates, QR sharing, and an AI visitor assistant ([bio.link](https://bio.link/)). Smart Bio currently provides 48 themes, appearance controls, supported YouTube/Spotify embeds with link fallbacks, server-rendered SEO, real view/click analytics, consented subscriber capture, an authored Creator Updates block, and downloadable QR codes. One `BioProfile` per account is the current data contract. Multiple independent sites need a backward-compatible owner/index and route migration; they are not enabled here. Custom domains stay disabled until ownership verification, host routing, and HTTPS provisioning exist. Subscriber records are collected and manageable, but there is no outbound campaign or update-email delivery adapter. The existing CreatorOS AI tools do not provide a visitor-facing, page-scoped assistant; no AI responses are simulated.

Draft validation normalizes missing, null, whitespace-only, and empty optional values. User-entered domains such as `example.com` gain HTTPS before public-host checks. Drafts may have an empty display name while being assembled; publishing requires a display name. Invalid server fields are linked to their matching editor inputs, including paths prefixed by nested request schemas.

Publishing rejects numeric color combinations below 4.5:1 for card text, page text, accents on cards, and gradient endpoint text. Real image backgrounds and translucent cards still require visual review; numeric color checks cannot prove readability over every photograph. Reduced-motion preferences stop animation.

To add a block: add its registry descriptor, extend the declaration and server schema if new content fields are needed, implement the escaped renderer case, add publication requirements, then test the HTTP/public-rendering and browser behavior. Do not enable a descriptor without implementing its renderer and validation.

## Security and privacy

- Ownership filters derive from verified JWTs, never body-supplied owner/page IDs. Public redirect page IDs identify only published snapshots.
- CSRF is retained for all bio writes and public forms; media XHR sends the token header before multipart parsing. No bio exemption is added.
- URLs reject unsafe protocols, credentials, control characters, localhost/internal IP literals, and local-only hosts. The service never fetches arbitrary link metadata, eliminating that SSRF path.
- Text is escaped in the shared renderer and EJS. Draft bootstrap JSON escapes `<` and Unicode separators. No user-supplied styles, scripts, HTML embeds, or executable CSS are accepted.
- Bio-specific CSP allows only self-hosted scripts, configured font origins, and the two supported player origins. Other modules retain their existing CSP. Preview framing is same-origin; public pages deny framing.
- Shared MongoDB rate limits cover writes, username checks, media, public lead forms and abuse reports. IPv6 addresses are grouped through the existing rate-limit helper. Counter records store HMAC keys, not plaintext IPs.
- Public analytics skip known bots, HEAD/prefetch requests, and previews. A random HttpOnly, SameSite first-party cookie expires after 30 days. Its per-page HMAC, hostname-only referrer, and broad browser/device categories are stored. No raw IP, full user agent, raw cookie ID, or invasive fingerprint is stored in events.
- Views/clicks are actual event records. Historical aggregate counters stay in legacy data; they are not presented as invented dated history. Cookie resets, blockers, referrer stripping, bots that evade detection, and event-write failures affect estimates. CTR is clicks divided by views and can exceed 100% when one visit clicks multiple links.
- Analytics writes catch failures and yield after at most 150 ms, so valid navigation remains available. A slow write may be lost when a serverless invocation freezes; metrics are best effort, not billing-grade. Owner analytics use bounded date ranges and MongoDB aggregation with a 10-second server time limit.
- CSV cells are quoted and formula-leading values are neutralized. Lead lists are paginated. Consent text is stored with each submission. Owners can delete submissions.
- Abuse reports are persisted in `bioabusereports`. Operators must review that collection through an authorized admin/database workflow and handle abuse; automatic content moderation is not claimed.

## Media and deployment configuration

| Variable | Requirement |
| --- | --- |
| `MONGODB_URI` | Real persistent MongoDB for all Smart Bio operations |
| `JWT_SECRET` | Existing authentication secret; use a strong random value |
| `BIO_PUBLIC_ORIGIN` | Real HTTPS origin in production; alternatively an already configured `APP_URL`/`BASE_URL` |
| `BIO_ANALYTICS_SECRET` | Dedicated HMAC secret recommended; defaults to `JWT_SECRET`; rotation resets visitor continuity |
| `HF_TOKEN`, `HF_DATASET_REPO` | Existing Hugging Face public dataset storage adapter for persistent image uploads; repo format `owner/dataset` |
| `BIO_MEDIA_DRIVER=local` | Explicit development/test option only; never accepted as a production fallback |

Uploads accept actual JPEG, PNG, WebP, or GIF contents, up to 4 MiB and 20 megapixels. Magic bytes and decoding are checked; Sharp resizes to 1920 px, rotates orientation, removes metadata, and outputs WebP. Animated inputs become static images. Paths use random UUIDs. Upload progress and retry errors are visible. Upload records belong to the authenticated user.

The 4 MiB cap fits the default Vercel function request limit including multipart overhead. Vercel also offers a larger-body opt-in beta; this implementation does not require it. See [Vercel limits](https://vercel.com/docs/functions/limitations) and [the larger-body announcement](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib).

In development, `BIO_MEDIA_DRIVER=local` writes `uploads/bio` and serves `/bio-media/:filename`. That directory is ignored by Git and Docker packaging. Production requires external storage credentials; missing storage returns 503 for uploads while existing HTTPS image URLs remain usable. No base64 images are accepted in new drafts. Existing embedded legacy avatars remain in their original fields and are served as decoded/resized WebP through `/bio/legacy-avatar/:pageId`; unpublished images require ownership. Upload a new persistent avatar to retire a legacy embedded copy.

The Hugging Face dataset must permit unauthenticated image retrieval. Provision and test that permission before rollout. Configured credentials indicate availability to the editor; this environment had no production credentials, so remote durability/access, quota, and availability were not verified. Public object URLs can remain accessible after a page is unpublished, as with most public media hosts. Account deletion uses the existing external-file cleanup path.

## Local setup

```bash
npm ci
cp .env.example .env.local
# Set MONGODB_URI to an isolated development database and JWT_SECRET.
# Set BIO_MEDIA_DRIVER=local for local images, or configure the persistent adapter.
npm run build
npm run dev
```

Use the existing registration/login flow. A valid account is required. The rest of CreatorOS may support demo mode; Smart Bio explicitly returns 503 without a real connected database. It never silently substitutes mock persistence.

For Compose, use `npm run docker:dev`; set the bio environment variables in `.env.local` (loaded inside the development container) or the Compose environment. A public origin for a local browser can be `http://localhost:3000`. The background Redis worker is not needed for bio publication or analytics.

## Migration and rollout

1. Back up the `bioprofiles` collection and test restoration. Keep backups outside the checkout.
2. Run the dry-run against staging:

   ```bash
   npm run migrate:bio
   ```

3. Resolve any case-insensitive duplicate usernames manually against the backup. The script reports conflicts and refuses to apply them. Review legacy-image warnings.
4. Apply in staging, then production during a controlled rollout:

   ```bash
   npm run migrate:bio -- --apply
   ```

5. Confirm unique and TTL indexes, owner access, every historical URL form, a public incognito visit, and a tracked redirect. Legacy fields are retained; no collection is dropped or replaced. The migration is idempotent. Legacy pages stay published. New users start with drafts. Read paths also lazily migrate an unmigrated legacy page, so the application remains compatible during rollout.
6. Retain the old build and backup for rollback. Reverting application code restores its legacy behavior but does not expose new snapshot-only edits to the old renderer. A full data rollback requires a planned backup restore and reconciliation of edits made after backup.

Production startup rejects `USE_MOCK_DB=true` immediately and waits for MongoDB and bio indexes before accepting Node server traffic. Serverless requests reuse the existing connection promise, and Smart Bio separately checks real persistence. Keep normal environment secrets out of Git and browser bootstrap data.

For Vercel, retain the Express `index.js` entry point and Node runtime. `vercel.json` now explicitly includes EJS views/public assets and excludes test output from the function package. Build CSS with `npm run build` before packaging; the legacy `builds` configuration can override dashboard build settings, so confirm the actual build log. Configure the real public origin and persistent MongoDB/storage in Vercel, not only `.env.local`. Do not use local uploaded files as a serverless store.

For Docker, the existing Node 22 image and `npm run build` remain. Set `NODE_ENV=production`, persistent MongoDB, authentication/public-origin/storage variables, and HTTPS at the reverse proxy. Nginx already forwards Host/proto headers and supports the 4 MiB upload limit. Rate keys use Express's existing proxy/IP interpretation; configure trusted proxy hops for the actual ingress rather than trusting arbitrary forwarded headers.

Before launch, publish on staging, retrieve `/b/:username` without cookies, click stored destinations, verify a QR against the same origin, restart/redeploy and retrieve an uploaded image, check unpublishing, and inspect MongoDB analytics/leads. DNS, TLS, provider permissions, and a live deployment were not available for verification here. These are deployment acceptance steps, not completed claims.

## Custom domains

The editor feature flag `customDomainsAvailable` remains false. No domain is treated as operational, and arbitrary Host headers never select a page. A future implementation must reuse/audit the existing domain module, add a unique normalized hostname mapping to page ownership, issue a random DNS TXT challenge, verify it against authoritative DNS, provision HTTPS through the deployment provider, and trust only verified host mappings. CNAME/TXT instructions and status UI must be driven by that actual provider integration. Do not enable the flag based only on a saved domain string or a mock verification result.

## Open-source evaluation and notices

License review performed during implementation; upstream can change, so pin and recheck before future incorporation. No source/assets were copied from the comparator applications or React component projects. Installed dependency licenses remain in their packages.

| Project | Reviewed license | Decision |
| --- | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md), [Radix](https://github.com/radix-ui/primitives/blob/main/LICENSE) | MIT | React-specific; native controls/dialogs fit this existing EJS module |
| [dnd-kit](https://github.com/clauderic/dnd-kit/blob/master/LICENSE) | MIT | Native drag/drop plus explicit keyboard buttons avoid a React bundle |
| [Lucide](https://github.com/lucide-icons/lucide/blob/main/LICENSE) | ISC, with included component notices | No icon code imported; small authored SVG controls |
| [Motion](https://github.com/motiondivision/motion/blob/main/LICENSE.md), [Recharts](https://github.com/recharts/recharts/blob/main/LICENSE) | MIT | CSS transitions and an accessible SVG/table chart suffice |
| [React Hook Form](https://github.com/react-hook-form/react-hook-form/blob/master/LICENSE), [TanStack Query](https://github.com/TanStack/query/blob/main/LICENSE) | MIT | Revisioned fetch queue and existing form controls avoid another runtime |
| Zod 3.25.76 | MIT | Existing server validator; request-size bound; unresolved upstream major-version advisory below |
| [QRCode](https://github.com/soldair/node-qrcode/blob/master/license) 1.5.4 | MIT | Existing dependency reused for actual PNG/SVG exports |
| [DOMPurify](https://github.com/cure53/DOMPurify/blob/main/LICENSE) | Apache-2.0 | No HTML input; escaped limited formatting avoids a DOM/sanitizer runtime |
| Sharp 0.35.6 / EJS 3.1.10 | Apache-2.0 | Existing dependencies reused; Sharp patched within its declared range |
| [LittleLink](https://github.com/sethcottle/littlelink/blob/main/LICENSE.md) | MIT | Evaluated lightweight public-page approach; no copied source/assets |
| [LinkStack](https://github.com/LinkStackOrg/LinkStack/blob/main/LICENSE) | AGPL-3.0 | Separate application stack and license; not incorporated |
| [Dub](https://github.com/dubinc/dub.link/blob/main/LICENSE.md) | AGPL-3.0 outside separately licensed enterprise directories | Tracking patterns evaluated; no source incorporated |
| Playwright 1.66.0 | Apache-2.0 | Development-only browser verification; cached Chromium reused locally |

## Verification commands

```bash
npm run build
# Set this to an installed mongod to avoid any MongoDB binary download:
MONGOMS_SYSTEM_BINARY=/path/to/mongod npm run test:bio
MONGOMS_SYSTEM_BINARY=/path/to/mongod npm test -- --runInBand --runTestsByPath tests/controllers/bio.test.js tests/services/accountDeletionService.test.js
# Use an installed Playwright Chromium or point to an existing compatible browser:
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chromium MONGOMS_SYSTEM_BINARY=/path/to/mongod npm run test:bio:e2e
```

The browser server always creates an isolated real MongoDB and seeds a test-only account. It does not use an existing developer/production database. Browser tests exercise actual login, upload, claims, blocks, drag/drop and keyboard reordering, undo/redo, templates, appearance, autosave/persistence, publication, anonymous rendering, redirects, analytics, republishing, unpublishing, offline recovery and concurrent tabs. HTTP tests additionally cover malicious values, ownership, real image decoding, bot/preview exclusions, database uniqueness, old URLs, shortener collisions, legacy migration/avatars, storage configuration, and failures.

## Files

- Existing entry points/configuration: `index.js`, `routes/bioRoutes.js`, compatibility `controller/bioController.js`, `model/bioProfile.js`, `services/accountDeletionService.js`, `.env.example`, `vercel.json`, `.dockerignore`, `.gitignore`, `package.json` and lockfile; generated `public/css/style.css` rebuilt.
- Backend: `controller/smartBioController.js`; `services/smartBioService.js`, `bioAnalyticsService.js`, `bioMediaService.js`; `utils/smartBioValidation.js`; `middleware/bioRateLimit.js`; `model/bioAnalyticsEvent.js`, `bioLead.js`, `bioAbuseReport.js`, `bioRateBucket.js`.
- Frontend/shared: `public/js/bio-registry.js`, `bio-types.d.ts`, `bio-renderer.js`, `bio-block-editor.js`, `bio-editor.js`, `bio-public.js`; `public/css/smart-bio-editor.css`, `smart-bio-public.css`; `public/assets/branding/bio-icon.svg`; `view/bio-studio.ejs`, `bio-public.ejs`, `bio-not-found.ejs`, `bio-message.ejs`, `bio-report.ejs`.
- Verification/migration: `scripts/migrateSmartBio.js`, `tests/routes/smartBio2.test.js`, `tests/e2e/bio-server.js`, `smart-bio.spec.js`, `playwright.config.js`, updated legacy bio and account-deletion tests.
- Regression findings: one null-safe ownership guard in `controller/url.js`; auth tests now set the production/HTML conditions they assert, without changing authentication behavior. Health-test readiness overrides preserve a setter so live MongoDB monitoring cannot crash the next suite.

Build, test totals, local performance measurements, and release blockers are recorded in [the validation report](SMART_BIO_VALIDATION.md). Test mode ignores `.env`/`.env.local`; the new bio test harness clears external persistence/storage/Redis credentials and uses an isolated database. Nothing was pushed or deployed.
