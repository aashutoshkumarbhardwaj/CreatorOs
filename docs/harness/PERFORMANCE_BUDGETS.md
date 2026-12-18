# Performance budgets and measurement

Use the canonical thresholds, profile conditions and route baselines in [performance engineering](../PERFORMANCE_ENGINEERING.md). The [historical landing-page audit](../../performance.md) records different conditions. Capture route, commit/worktree changes, fixture, cache state, viewport, sample count, CPU/network throttle, browser and database mode with each result.

Use `tests/e2e/performance-profile.spec.js` for the throttled profile and the existing site and My Links performance specs for their own contracts. Compare like-for-like results. Browser load/TTFB, transfer bytes and layout shifts are diagnostic observations. INP needs a representative interaction distribution, API p95 needs repeated requests, and worker or query timings require the corresponding instrumented processes.
