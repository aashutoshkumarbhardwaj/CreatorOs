# Compact Creator Page social icons

User screenshot shows oversized social buttons spanning beneath the avatar.
Contract:28px circles instead of44px (36% smaller),14px symbols instead of20px,
6px spacing; row starts at the username left edge directly below the identity.
Keep six-link budget, destinations, disclosure, stored data and templates intact.
Wrap within the identity column on narrow screens; centered bento headers retain
center alignment. No new requests, timers, dependencies or local skill files.

Baseline: focused layout assertion fails against44px icons. Paired Sky Ticket
390px captures are under `artifacts/harness/compact-profile/{before,after}`.
Implementation nests the existing navigation in the byline, top-aligns the
portrait and versions the shared reader stylesheet in both consumers.

Verification complete:8 browser journeys passed across two isolated groups,
including targeted preview/public, keyboard, exact links, both48-template loops
and Settings persistence/publish guards. Build257 and inventory359 pass.
Independent source/paired visual review accepted by seo_review with no findings.
Physical-device and hosted verification remain outside this local check.
User authorized a focused PR. No deployment. Skills/local configs excluded.
