# Security review

Follow the [project disclosure policy](../SECURITY.md), [authentication architecture](AUTH.md) and [deployment boundaries](DEPLOYMENT_READINESS.md). Check the mount and route together for authentication, cookies, CSRF, rate limits and raw webhook body ordering. Exercise normal permission and ownership contracts with synthetic users and existing regression tests.

Review actor, normalized payload and expiry for assistant approvals. Check ownership again where a tool reaches the service, including direct tool routes. Review file metadata ownership and the byte storage boundary separately. Logs and checkpoints should contain status, timing, request IDs and relative artifact names. Keep tokens, cookies, raw prompts, full headers, account exports and signed download URLs out of shared reports.
