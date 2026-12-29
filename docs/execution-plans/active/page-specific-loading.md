# Page-specific loading with no navigation delay

## Report and acceptance

The user reports identical skeletons on unrelated pages and slower navigation
after the loading change. The original script prevented native anchor navigation,
waited for two animation frames and fell back to a 100 ms timer. This added a
client-side delay before the request. Its one generic metrics/list skeleton also
does not represent most destination layouts.

1. Measure click → document-request dispatch in a real isolated browser, including
   paused animation frames, and retain a failing no-wait reproduction.
2. Remove scheduled navigation and any minimum loading duration. Native document
   requests start immediately; loading presentation must not gate navigation,
   fetching or ready-data rendering. Preserve canceled clicks, modified/new-tab
   navigation, native unsaved edits and history.
3. Select a lightweight destination-specific skeleton: dashboard, link table,
   shortener form/QR, page library/editor, Smart Bio editor/phone preview, DM rows,
   CRM/content boards, analytics, settings, integrations, caption studio and rate
   calculator. Only the selected template enters the active document layout.
4. Verify direct/alias routes, actual data success/error/retry, zero additional
   requests and no animation-completion wait, desktop/mobile/dark/reduced-motion,
   modified links and native canceled prompts. Review before/after actual images.

## Design and boundaries

Use the user's Transitions.dev preference as a reference for state-aware loading
and content reveal, with native lightweight CSS/HTML in the existing stack.
Reuse page geometry rather than add a framework or motion dependency. Templates
are static and have no account data, provider calls or real-looking metrics.
Keep existing authentication, private/no-store, source data and Content OS
bootstrap behavior. No push, deployment or real provider access for this task.

## Results and handoff

- Removed click interception, scheduled redirects, double animation-frame wait
  and the 100 ms navigation fallback. Only zero-delay cancellation cleanup tasks
  remain; they schedule no navigation, fetching or rendering.
- Added destination-specific form/QR, library rows, link/automation tables,
  editor/phone, board/calendar, analytics, caption and calculator shapes. Related
  route aliases share their destination shape. Placeholders are static, hidden
  from assistive technology and cosmetic; motion preferences disable pulse.
- Library request/retry uses actual pending state and clears immediately after
  success or failure. Content OS initial snapshot and authentication are preserved.
- Eight browser checks passed. Before → after click/request medians: normal
  69.89 → 42.88 ms; paused frames 144.22 → 38.64 ms; native controls 38.87/39.18 ms.
  Ready library JSON → cleared loading measured 0.2 ms with frames paused.
- Build (232 runtime files), changed-script syntax, 322-route inventory and
  whitespace checks passed. Independent source/visual review accepted with no
  blocking findings. [Durable evidence](../../review/page-loading/README.md)
  retains captures, conditions, raw samples and corrected harness failures.

The original 100 ms fallback was an upper scheduling fallback, not a minimum
skeleton duration. This change removes that request-dispatch overhead; it is not
proof that all hosted 6–7 second delays are resolved. Local three-sample medians
are not production p95/p99. No credentials, providers or existing data were used;
no push or deployment performed. Next: review local changes, then obtain an
authorized rollout and measure authenticated hosted cold/warm page requests.
