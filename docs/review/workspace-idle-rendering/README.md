# Styled loading, idle recovery and sidebar spacing

## Reproduction and fix

The starting revision (`b9935f2`) intercepted workspace anchors, fetched and
cached private HTML, replayed page scripts and replaced stylesheets manually.
The CSS loader gave up after 260 ms. Holding `titli.css` reproduced a shortener
pane with no destination stylesheet and a 187 px input. Holding a navigation
fetch left the dashboard busy without arriving at Integrations. These failures
were reproduced against an isolated real-MongoDB fixture, not production.

Restored native document navigation and destination-specific loading shapes.
There is no private HTML cache, partial-navigation fetch, CSS swap, script replay
or timer controlling navigation. Native session checks, page scripts, history,
new tabs, download semantics and unsaved-edit confirmation run normally.
Loading resets after cancellation, browser restore, visibility return or coming
online. The script never hides the entire document while waiting for JavaScript.

Shared sidebar/dialog/assistant CSS now appears once in the document head,
including special analytics/vault shells. The browser can paint the complete
styled shell on the first content paint; optional web fonts remain nonblocking.
Versioned shell CSS/JS links prevent mixing the old behavior with new markup.

The sidebar distributes spare height between service rows. Coming Soon and
Account have a fixed 1 rem group margin instead of an auto-growing blank area.
All controls retain 44 px minimum targets; short/mobile sidebars scroll.

## Paired captures

Screenshots use synthetic Taylor Reed, no existing user data. The desktop pair
shares a 1440 × 1100 viewport and fixture; the former 294.6 px below-Coming-Soon
gap is distributed between the service links.

| Before | After |
| --- | --- |
| ![Original sidebar gap](before-sidebar.png) | ![Sidebar with distributed spacing](after-sidebar.png) |
| ![Shortener exposed while its CSS is held](before-unloaded-css.png) | ![Shortener after native styled navigation](after-shortener.png) |

The shortener pair uses different viewport heights; use it for stylesheet/input
behavior, not a pixel-aligned comparison.

![Mobile sidebar with reachable account controls](after-sidebar-mobile.png)

![Destination-specific loading in dark mobile mode](mobile-dark-loading.png)

## Verification

**16/16 Chromium tests passed together**, four specs:

```sh
npx playwright test tests/e2e/workspace-resilience.spec.js \
  tests/e2e/workspace-loading.spec.js \
  tests/e2e/page-specific-loading.spec.js \
  tests/e2e/navigation-dispatch.spec.js --trace=off \
  --output=artifacts/harness/idle-navigation/release
```

Used installed Chromium 149 with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, the real
Express app, disposable MongoDB and a synthetic account at loopback port 3087.
The separate exploratory/independent fixture used a dynamically allocated
loopback port. No application/provider credentials or live sends were used.

- Held shell CSS during refresh and a new tab: no early content paint; shared
  styles were present and loaded in `HEAD` at arrival.
- Held destination CSS longer than the old 260 ms shortcut: first paint and FCP
  both had the stylesheet. No unstyled destination was exposed.
- Advanced the browser clock four hours, returned visibility and suspended
  background fetches: one normal document request reached Integrations.
- Expired the real fixture auth cookie: the next click opened sign-in rather
  than cached private HTML.
- Native leave/cancel/accept prompts preserved unsaved Bio edits; history and
  actual Dashboard card links remained usable. The shell navigated without JS.
- Thirteen destinations painted their matching loading shapes. Ready library
  data, error/retry, current Content OS bootstrap, modified clicks, downloads,
  mobile dark mode and paused animation frames retained their behavior.
- A finite delayed response kept the DM Automation skeleton visible through
  arrival, with just one shown-state mutation. A CDP frame confirms actual dark
  mobile paint and disabled animation under reduced motion.
- Sidebar checks: 360×640, 390×844, 768×800, 769×800, 900×800, 1366×900,
  1440×1100 and 1920×1080. Controls stay at least 44 px, account links scroll
  into view and no horizontal page overflow appears.

Same-run three-sample click→document-request medians: normal **39.23 ms**,
paused frames **40.13 ms**, loading script disabled **37.37 ms**. These include
browser/automation dispatch and are not production p95 or network latency.

The shared navigation script shrank from 17,527 to 9,654 bytes (gzip 5,222→2,805).
Restored destination skeleton CSS adds 655 gzip bytes; sidebar spacing adds 131.
Compiled Tailwind CSS stays byte-identical at 22,102 bytes / 4,631 gzip.
Production build/syntax passed for 247 runtime files. Route declarations remain
351; inventory changes only reflect moved/versioned stylesheet references.

Independent reviewer `workspace_resilience_review` read the source/callers,
inspected paired desktop/mobile captures and paint/idle evidence, and independently
clicked the actual Page Views card to the library. No blocking findings.

## Limits and corrected harness issues

The report of plain text specifically on a direct hosted refresh has not been
reproduced separately from partial-navigation CSS flashing. The fix removes the
confirmed CSS race and makes shared initial styling explicit. Hosted traces,
production cold starts, physically suspended devices and real screen readers
remain unverified. Four-hour idle is a browser clock simulation, not a four-hour
live soak.

Initial fixture startup needed loopback sandbox permission; an absent default
Playwright binary was replaced by an existing installed Chromium, without a
download. The new idle/sidebar tests failed on the original code as expected.
An ambiguous Dashboard selector in the expiry test was corrected before the
passing final run. Existing navigation tests were updated to visible Integrations
and DM Automation links because Content OS is grouped in Coming Soon.
The last visual pass caught an unconditional beforeunload reset clearing pending
feedback too early; it now resets only for prevented departures. Observing the
departing document with ordinary locators/direct CDP evaluation waited for its
held navigation. The final regression uses the existing screencast workflow and
a finite fixture delay; its actual skeleton frame received independent review.

Raw reproduction JSON, screenshots, paint timings and failed/final runs remain
under ignored `artifacts/harness/idle-navigation/`. No push, merge or deployment.
