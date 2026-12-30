# Styled first paint and navigation after idle

## Report and reproduced causes

The user reports unstyled text on opening/reloading a page, links blinking without
opening after idle, and excessive space below Coming Soon.

An isolated real-MongoDB fixture and Chromium reproduced two concrete navigation
failures on the starting revision `b9935f2`:

- The partial-navigation stylesheet loader stops waiting after 260 ms and removes
  the old page's styles before the destination is ready. With `titli.css` held,
  the URL and main pane change to the shortener while its stylesheet is absent;
  the input is only 187 px wide. Navigation/prefetch made two fetch requests.
- A suspended navigation fetch leaves the old dashboard with `aria-busy=true`
  and no navigation completion or timeout. A normal document request remains
  available. The private HTML cache and manual script lifecycle also avoid fresh
  document authentication and native unsaved-edit handling.
- At 1440 × 1100, the Coming Soon → Account gap is 294.6 px. Shared sidebar,
  dialog and assistant styles are discovered in the body rather than the head.

Direct cold-refresh unstyled text has not yet been reproduced independently of
the partial-navigation failure. Do not claim a hosted root cause without a trace.
Local reproduction captures and JSON: `artifacts/harness/idle-navigation/`.

## Changes and acceptance

1. Restore native anchors and history. Loading is presentation only: no intercepted
   fetch, private HTML cache, delayed navigation, page-script replay or CSS swap.
   Preserve real forms, authentication redirects, hash links, modified clicks,
   download/new-tab behavior and canceled unsaved-change prompts.
2. Restore the existing destination-aware skeleton shapes with shared versioned
   CSS/JS. Clear feedback on cancellation, page restore and return from suspension;
   do not hold rendering/data behind a minimum display duration.
3. Put shared shell styles in the document head before content. Keep web fonts
   optional/nonblocking and never hide the whole document behind JavaScript.
4. Distribute available desktop sidebar space across service rows. Keep all
   controls at least 44 px and allow vertical scrolling on short/mobile screens.
5. Verify delayed CSS/refresh/new tabs, long idle/session expiry, repeated service
   navigation, saved/unsaved forms, cancellation/history, no-JavaScript behavior,
   dark/reduced motion and responsive sidebar geometry. Inspect paired captures.

## Verification

All **16 Chromium journeys** passed together in the four specs listed in
[the evidence report](../../review/workspace-idle-rendering/README.md). Held CSS
tests verify styled first paint on refresh/new tabs and destination arrival;
idle/session, unsaved-edit/history, real content links, no-JavaScript, data retry,
thirteen destination shapes and eight sidebar sizes are covered. Native loading
was captured during a finite response delay in dark reduced-motion mode.

Independent reviewer `workspace_resilience_review` traced the changed source and
mounted callers, inspected desktop/mobile pairs plus actual dark loading frames,
and exercised the real Dashboard card → Pages & Files journey. No blocking
findings remain. An initial unconditional beforeunload cleanup was corrected to
run only for prevented departures, preserving normal pending feedback.

Final build/syntax (247 files), explicit browser JS syntax, route inventory (351
declarations; only view asset references changed), local docs/JSON and full diff
whitespace checks passed. Compiled Tailwind CSS is byte-identical. The final
same-run click→request medians are 39.23 ms normal, 40.13 ms paused frames and
37.37 ms with loading disabled; these are three-sample lab comparisons only.

Raw baseline/failing/release runs are retained in
`artifacts/harness/idle-navigation/`; selected captures are in the report.
Fixture startup needed loopback permission and an existing Chromium path.
The initial expired-auth test selector was ambiguous; direct pending-document
inspection also hit browser automation waits. The final paint assertion uses
CDP screencast and attribute observation with a finite fixture response delay.

No real external login, messages or spending. Direct hosted-refresh flashing,
physical idle devices and production timings remain unverified. No push, merge
or deployment is part of this implementation request.
