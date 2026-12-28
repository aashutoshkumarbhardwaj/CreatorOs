# Shared social profiles, concise pages and bottom credits

## User contract

1. Settings owns one private saved-profile list for the signed-in creator. Existing Smart Bio accounts are discovered for older users. Adding a profile in either editor remembers it for reuse; hiding an icon on one page does not erase the account globally. Explicit removal in Settings is respected.
2. New Pages & Files drafts use saved profiles by default. Older empty pages must receive defaults even when an earlier release marked the empty selection configured. A visible “Use saved profiles” option distinguishes inheritance from intentional page-specific choices, including hiding every account.
3. Inherited profiles are refreshed for the editable draft. Publish first saves the displayed selection; the API rejects stale inherited defaults until reviewed and saved. Published pages keep their reviewed snapshot until republished. No unrelated public pages are changed by a Settings edit.
4. Settings and the page editor accept a platform plus handle or full HTTPS URL. Server validation rejects credentials, unsafe schemes and private hosts. Each public icon has an accessible name, a matching platform drawing, a horizontal place below name/username and the exact profile destination.
5. Page content now has a 500-word maximum, with no minimum. Description limits stay at 500 words. Existing longer documents are retained and can be shortened incrementally; new content cannot grow an oversized legacy draft, and publication requires 500 words or fewer. No silent truncation.
6. CreatorOS credits sit at the bottom of short live/expanded/public readers and follow long content. They do not overlay writing or links. Preserve 48 themes and explicit phone/tablet/desktop previews.

## Implementation sequence

- Reproduce missing Settings storage, late-added Smart Bio accounts on an old empty page, the 500/501-word boundary and footer position using isolated fixtures.
- Add account-owned, revision-checked profile storage and Settings controls. Reuse existing platform glyphs and URL validation. Remember successful editor additions without resurrecting profiles deleted in Settings.
- Add inherited/custom selection mode to Pages & Files and refresh inherited private previews and publication snapshots. Preserve manual page selections and ownership/revision guards.
- Update word validation, editor counter and legacy-content handling. Fix reader/footer sizing without removing desktop bento layouts.
- Run focused MongoDB, browser and template regressions, inspect mobile/desktop screenshots, obtain independent review, build and update route inventory/progress.

## Verification and handoff

Implemented locally with synthetic accounts and disposable MongoDB only. Settings stores up to 60 public HTTPS URLs with owner-scoped revision checks; Pages uses up to 15. New websites are remembered, while inheritance clears the old website display field and retains it as a recoverable custom option. Platform/handle conversion is shared by Settings and Pages.

Independent code review identified unsafe page URLs, hidden additions not remembered, secondary-save errors and normalized legacy URLs restoring deleted profiles. All were corrected and re-reviewed. If a secondary profile sync fails after a successful draft save, the UI explicitly reports the failure and directs the creator to add the missing account in Settings; there is no background retry queue. Unavailable database mode reports unavailable rather than fake saved profiles.

136 checks passed across seven Jest suites, including ownership, revisions, legacy 700 → 600 → 500-word recovery, 500/501 boundaries, website remembering, explicit deletion and public snapshot preservation. Eighteen distinct Chromium journeys passed across final isolated batches covering both studios, Settings, enabled/disabled Integrations, MCP consent/approval and the local Google simulator, Super Links and both 48-design galleries at five widths. The Settings drawer regression uncovered duplicate shell scripts and a mobile positioning override; both were fixed and verified with open/Escape checks.

Build and JavaScript syntax checks passed (228 files); the route inventory contains 321 mounted declarations. Independent review covered Settings and bottom-credit captures; the Integrations implementation received a separate code and visual review. Evidence is under `artifacts/harness/profile-settings-complete`, `integrations-layout-verified`, `integrations-page-final`, `profiles-smart-bio-regression` and `profile-integration-handoff`.

No production data, credentials or public snapshots were changed. Native client/provider interoperability, physical devices and hosted deployment remain unverified. Push and deployment require separate authorization.
