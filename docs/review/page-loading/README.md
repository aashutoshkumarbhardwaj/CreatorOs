# Destination-aware loading evidence

The reported generic skeleton and added navigation wait were reproduced locally.
The old click handler prevented native navigation, waited for two animation
frames and used a 100 ms fallback. That was a request-dispatch delay, not a
minimum skeleton duration. The replacement leaves native navigation intact and
builds only the selected destination shape; CSS pulse completion never controls
requests or ready-data rendering.

## Measured behavior

Three samples per mode in isolated Chromium with disposable MongoDB, no CPU or
network throttling. Medians are click → completed request timing start, not total
page loading time. The control disables only the loading script in the same run.

| Mode | Before | After |
| --- | ---: | ---: |
| Normal frames | 69.89 ms | 42.88 ms |
| Paused animation frames | 144.22 ms | 38.64 ms |
| Native control without loading script | 38.87 ms | 39.18 ms |

Ready library data cleared loading in **0.2 ms** after JSON parsing, with animation
frames paused. Raw samples: [measurements](measurements.json). These small local
samples cannot explain the entire reported hosted 6–7 seconds or establish
production p95/p99. New shared JS/CSS add about 2.2 KB combined gzip over the old
assets; no dependency or request is added. Only the current shape is mounted,
with fewer than 180 placeholder nodes in every tested destination.

## Actual browser captures

Finite 800/1,200 ms response delays are test fixtures only: they provide enough
time to capture the outgoing document through Chromium's real screencast. The
application has no corresponding delay. Synthetic account: Taylor Reed.

| Original shared placeholder | Shortener form and QR |
| --- | --- |
| ![Generic metrics and rows](before-generic.png) | ![Form and QR placeholders](after-shortener.png) |

| Content OS board | Smart Bio editor and phone |
| --- | --- |
| ![Board skeleton](after-content-board.png) | ![Editor and phone skeleton](after-bio-editor.png) |

| AutoDM table | Mobile dark loading |
| --- | --- |
| ![Automation rows](after-automations.png) | ![Mobile dark skeleton](after-mobile-dark.png) |

![Library request loading](library-loading.png)

## Verification and review

All eight Chromium tests passed across `navigation-dispatch.spec.js`,
`page-specific-loading.spec.js` and `workspace-loading.spec.js`. Thirteen main
destinations paint different shapes; native navigation stays unprevented. Checks
cover ready data, failure/retry, Content OS snapshot reuse, native unsaved edits,
Back, local canceled clicks (including late listeners), modified new tabs,
downloads, mobile dark mode and cleanup on arrival. Reduced-motion CSS disables
the cosmetic pulse. Build and syntax validation passed (232 runtime files).

Independent `page_loading_review` inspected the source, original and twelve
destination captures plus library/mobile dark captures and the final test log;
accepted with no blocking findings. Physical devices, real screen-reader
announcements and authenticated hosted latency remain unverified.

The first timing probe incorrectly sampled an unfinished request (`startTime`
was -1); its invalid negative results were discarded. The fixed probe waits for
response completion and requires valid nonnegative measurements. Earlier browser
attempts needed harness corrections: native dialog handling must run concurrently
with the click, pending navigation paint must be observed in the outgoing document,
and modified new tabs emit at browser-context scope. No production delay was
added to accommodate tests.
