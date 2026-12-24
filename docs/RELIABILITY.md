# Local reliability and diagnostics

Use the checkout's harness health check before browser or mutation tests. An HTTP listener alone does not establish database readiness. Repeat the original workflow after a reload and inspect persisted records through the normal UI or service API.

See the status and metrics contracts in `routes/health.js`, request instrumentation in `middleware/`, and [performance methodology](PERFORMANCE_ENGINEERING.md). Use application logs, browser error/status counts and Server-Timing when attributing failures. Inspect the earliest failed request and distinguish redirects, canceled requests, HTTP errors and lost connectivity. Browser-side elapsed time alone cannot isolate a database query.

Assistant and DM queues need Redis and their separate workers. Record a missing worker, provider, object store or platform permission in the relevant service row. A local draft, filesystem upload, queue stub or simulation verifies only that path. See [deployment readiness](DEPLOYMENT_READINESS.md), [DM setup](DM_AUTOMATION_SETUP.md) and [agent setup](AI_AGENT_SETUP.md) for dependencies.
