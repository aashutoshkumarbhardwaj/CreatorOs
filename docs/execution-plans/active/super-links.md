# Super Links and usable previews

## Contract

- Social icons and content links retain their saved destination, path, query and fragment. Public Smart Bio redirects resolve published snapshots and retain click analytics.
- Real draft previews open destinations in a separate tab without recording visits. Gallery samples and form submissions remain disabled. No new navigation may replace the editor.
- Expanded and saved previews start in a 390 px phone viewport. The Full screen size keeps that phone width. Explicit tablet and desktop controls remain available.
- Super Link is an optional boolean on each short link and on a Smart Bio snapshot. Existing records default to off. Bio activation follows the existing revision, save and publication rules. The short-link edit flow can turn it off again.
- After expiry/password/archive checks and click recording, enabled mobile HTTPS visits show an accessible app-opening page. An explicit tap is required. Android intents use an exact-host package allowlist for YouTube, Instagram, Spotify, Amazon India and Flipkart. Other sites use their HTTPS Universal/App Link. Desktop, HTTP, email and phone keep normal redirects.
- Both actions retain the exact destination. No arbitrary schemes, package input, destination fetching, timer launch, app-install detection or forced browser escape. Unsupported or missing apps have a visible web action and Android browser fallback.

## Platform evidence

Chrome requires a user gesture and supports `S.browser_fallback_url`: https://developer.chrome.com/docs/android/intents
Apple Universal Links depend on the destination's app/domain association and user preferences: https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content
Android App Links also require app/domain association: https://developer.android.com/training/app-links
Android URI parsing uses the final `#Intent` suffix, preserving preceding URL fragments: https://android.googlesource.com/platform/frameworks/base/+/master/core/java/android/content/Intent.java
Package IDs are from the official Google Play listings for [YouTube](https://play.google.com/store/apps/details?id=com.google.android.youtube), [Instagram](https://play.google.com/store/apps/details?id=com.instagram.android), [Spotify](https://play.google.com/store/apps/details?id=com.spotify.music), [Amazon India](https://play.google.com/store/apps/details?id=in.amazon.mShop.android.shopping) and [Flipkart](https://play.google.com/store/apps/details?id=com.flipkart.android). These identify packages; they do not establish that every URL path is supported by each app. No third-party app credentials are needed.

## Data and agent boundaries

The public visitor resolves only the saved short-link record or published Bio snapshot. A handoff page counts as a link visit, not proof of an app launch. No visitor credentials or provider calls are used. Existing records have Super Link off when the field is absent.

The assistant creation schema and MCP creation/update/read actions expose the boolean. MCP writes still require the existing scoped review. Review snapshots include the field; the final atomic update binds an absent/off field with an absence-compatible predicate. Mutation receipts include the resulting boolean. Tests cover concurrent changes to an old record with no field.

## Verification sequence

1. Cover destination resolution and strict intent generation, including malicious hosts and fragments.
2. Cover API persistence, editing, permissions, security gates and published/draft isolation using isolated MongoDB.
3. Use Chromium to exercise checkbox creation/editing, preview clicks to intercepted URLs, 390 px expanded previews, mobile app handoff and web fallback. Capture phone/desktop screenshots.
4. Run focused integration suites, build, route inventory and diff checks. Physical iOS/Android app handoff remains a separately identified device check; browser emulation cannot prove it.

## Status

Implementation and local verification complete.

- 94 checks passed across five Jest suites on installed Node 24 LTS, with an isolated real MongoDB and no provider calls. The suite includes a legacy-record toggle between approval revalidation and the final atomic update.
- Eleven distinct Chromium journeys passed in final batches. Four cover Titli/QR and Super Link; seven cover Creator Pages, Smart Bio publication/recovery and preview controls. All 48 Smart Bio designs are checked at four layout widths in the preview regression.
- Two independent code reviews identified an absent-field race and a missing receipt flag; both were fixed and re-reviewed. Independent visual review passed the mobile handoff and desktop phone-preview captures.
- Production build, JavaScript syntax (228 files), route inventory (318 declarations) and whitespace checks passed.
- The first capture batch and a later final report write encountered local ENOSPC. Clean final batches completed after reducing trace output. Node 25 reproduced previously recorded intermittent test responses; all five suites passed together on Node 24.
- Test evidence is under artifacts/harness/super-links-verified and artifacts/harness/super-links-regressions. Each uses disposable fixtures and synthetic profiles. External destination navigation is intercepted in the focused Super Link tests.

Next action: independently verify native app handoff on physical Android and iOS with apps installed/absent and embedded browsers, then review hosted behavior after an authorized deployment. This code cannot override browser policy, install apps, guarantee that every provider URL is supported, or prove an app launched. No deployment or external-account changes were performed.
