# Feature and browser journey inventory

The first column lists reviewed read-only entry pages. The discovery tool intersects it with mounted GET declarations and the service catalog before emitting browser candidates. Dialogs, fixture-dependent public URLs and API endpoints need separate workflow evidence. Access describes the expected local persona. Verification results belong in the [quality scorecard](QUALITY_SCORE.md).

| Browser entry pages | Feature and purpose | Access | Controls and workflows to exercise |
| --- | --- | --- | --- |
| `/`, `/services`, `/about`, `/privacy`, `/terms`, `/changelog` | Public site and service discovery | Visitor | Follow navigation and policy links. Check authenticated landing redirect. |
| `/signup`, `/login`, `/forgot-password`, `/resend-verification` | Account creation and access | Visitor | Form labels, validation, login and first dashboard visit. Delivery and token redemption need isolated mail fixtures. |
| `/dashboard` | Creator overview and starting point after signup | Creator | Service shortcuts, QR dialog, invites and empty-data summaries. Dedicated onboarding route unverified. |
| `/services/url-shortener`, `/my-links` | Titli links and management | Creator | Switch between short links and QR codes, preview UTM tags, reuse duplicates, export PNG/SVG and check redirects and shared click totals. Try beta keyword, number and emoji aliases and local Photo QR PNGs in Titli. Copy, edit, search, protect and expire synthetic links. |
| `/file-upload`, `/services/file-upload`, `/vault` | Creator Pages and Files | Creator | Create page, edit, upload file, save, preview and publish synthetic local resource. Exercise generated public URL and download. |
| `/bio`, `/bio/editor`, `/bio/templates`, `/bio/appearance`, `/bio/settings`, `/bio/analytics`, `/bio/preview`, `/services/bio-builder`, `/services/smart-bio` | Smart Bio studio, preview and reporting | Creator or redirect to protected studio | Add links, reorder blocks, change theme, save draft, publish and open fixture handle. |
| `/bio/privacy` | Public Bio privacy notice | Visitor | Read tracking and consent terms, return home. |
| `/services/analytics-dashboard`, `/analytics` | Native service analytics | Creator | Select period, account and link filters, inspect chart values and unavailable data. |
| `/services/dm-automation`, `/inbox` | DM automation, connected Instagram accounts and inbox | Creator | Draft triggers, run local simulation, inspect execution health and disconnected state. |
| `/services/creator-crm` | CRM and workspace collaboration | Creator | Pipeline, brands, contacts, invoices, tasks and media kit tabs. Create a synthetic deal, payment and follow-up. Role enforcement requires separate fixtures. |
| `/services/content-os`, `/services/content-os?tab=calendar`, `/services/content-calendar` | Content Studio and calendar | Creator | Kanban, calendar, ideas, script, folders, AI and integration tabs. Edit a draft and inspect brand voice. |
| `/suggestions`, `/services/suggestion-tool` | Caption and hashtag drafts | Creator | Select platform and language, inspect generation availability. |
| `/services/sponsorship-calculator` | Sponsorship pricing and monetization tools | Creator | Vary deliverables and assumptions, inspect range labels, save rate card and create CRM deal. Separate Monetization Studio route unverified. |
| `/services/ai-assistant` | Global assistant workspace | Creator | Chat and tools tabs, history, approvals, tool outcomes and unavailable state. Exercise shell panel on other creator pages. |
| `/settings`, `/profile` | Account settings, preferences and billing | Creator | Profile, security, billing, global preferences, invoice and subscription dialogs. Inspect billing read-only. Workspace-specific settings surface unverified. |
| `/services/qr-code-generator` | QR design and export | Creator | Generate, preview and download synthetic code. |
| `/services/meetings` | Booking management | Creator | Event types, bookings and calendar connection state. Public booking requires generated alias and slug. |
| `/services/smart-notifications`, `/notifications`, `/services/task-manager` | Work queue and notification settings | Creator | Task filters, notification preferences and unread state. |

Admin pages require a provisioned role and a verified mount. No standalone admin route has been identified. Use a deliberately missing local page for 404 coverage. Exercise token-bearing routes only with freshly created fixtures. Source-only navigation and rendered browser evidence may differ with permissions, feature flags and view state.
