# Sponsorship Rate Calculator reference upgrade

## Scope and design contract

Use the supplied CreatorOS screenshot as the visual reference: warm neutral page,
compact header, platform chips, two-column account/deliverable form and a narrower
quote card with anchor, asking range, effective CPM, breakdown, notes and copy.
Keep the shared dashboard shell. This requested rounded treatment takes precedence
over the older zero-radius guide for this page only. Stack at narrow widths,
retain keyboard labels/focus, 44 px controls and dark/reduced-motion support.

Preserve the mounted authenticated calculation/estimate endpoints, source metadata,
saved estimates and CRM handoff. Put extra campaign/cost controls in a clearly
labeled disclosure. No invented account metrics, default quote or market adjustment.
Benchmark mode uses the existing sourced Indian Instagram Reel cohorts; heuristic
mode uses the existing explicit modeling assumptions for five platforms. Unsupported
formats permit a user-entered scenario. Currency is never silently converted.

## Implementation and verification

1. Capture the original rendered flow with isolated MongoDB and Chromium; inspect
   actual EJS, service and callers, and verify the existing benchmark source.
2. Reorganize the form and result card, add accessible reset/copy, dynamic market
   and currency labels, source/cohort context, effective CPM and reference notes.
3. Keep estimates tied to their submitted inputs. Prevent duplicate pending actions,
   discard late/stale results, timeout failed requests and offer retry states.
4. Exercise every platform/format, benchmark/manual/heuristic modes, validation,
   range/breakdown, reset, copy/download, saved persistence and CRM ownership.
5. Capture before/after at mobile/desktop, verify six standard widths plus 320 px,
   dark mode, keyboard use and failures. Run focused tests/build, independent
   code/visual review, route inventory and documentation handoff.

## Provenance

Rechecked [Digital Berries, Influencer Pricing Report India 2026](https://www.digitalberries.co.in/insights/influencer-pricing-report-india-2026)
during this change. The existing four Reel cohort medians, ranges and sample counts
match the published table. Data is CC BY 4.0 and reflects asking rate cards from
October 2026, excluding production/GST/usage rights. It does not support a view or
engagement adjustment; those are labeled heuristic assumptions in a separate mode.
Do not reproduce the illustrative amount/cohort in the screenshot as measured data.

## Verification and handoff

Implemented locally. The original browser journey passed before changes; captures
are under `artifacts/harness/sponsorship-before`. The first new run found two test
assumptions needing updates: campaign inputs are now inside a disclosure and the
heuristic label is title case. Both were corrected. Independent code review also
found omitted negative adjustments and enabled hidden invalid platform metrics;
both application issues were fixed and covered by browser regressions. Visual
review caught inherited dark badge colors and excess flex gaps, now corrected.

The final run passed 34 checks across three Jest suites (pricing service, protected
API/persistence, assistant tools), all four Chromium journeys and `npm run build`
(228 syntax-checked runtime files). Browser coverage exercises all nine platforms
and 16 formats in their supported modes, all four currencies/markets, real saved
snapshots and CRM draft creation, exact copy/download, stale/pending results,
invalid hidden controls, reset, failures/retry and clipboard denial. Campaign
duration is validated from 1–365 days and preserved in saved inputs/assumptions
without changing the price. A stale quote cannot be copied or saved after edits.

Captures at 320, 360, 390, 768, 1366, 1440 and 1920 px plus dark mode and a discounted
Story are under `artifacts/harness/sponsorship-verified`. Independent reviewer
`sponsorship_review` rechecked the corrections and desktop/mobile/dark/discount
captures and reported no remaining actionable findings. The initial first-round
test failures are not counted as successful verification. Clean final logs are
under `artifacts/harness/sponsorship-handoff`.

Only synthetic local data was used. No external sending, production account
changes, push or deployment. Physical devices and hosted behavior remain
unverified. Rates remain estimates with the displayed provenance and limitations.
