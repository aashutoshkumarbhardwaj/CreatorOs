# Operations Runbook

## High P95/P99 Latency
**Means:** Database saturation, slow upstream API (Instagram/Google/HF), or cold cache.
**First check:** Query `/metrics?format=json` and inspect `http_latency_ms` (`p95`, `p99`) and `circuit_breakers`. Filter structured JSON logs by `requestId` / `traceId` and high `durationMs`.
**Escalate to:** Check MongoDB/Redis health via `/health` and roll back the latest release with `scripts/deploy-rollback.sh` if regression started after deploy.

## Circuit Breaker Open (`CIRCUIT_OPEN`)
**Means:** Repeated timeouts or 5xx responses from an external provider (`instagram-graph-api`, `google-calendar`, `google-oauth`, `hf-storage`).
**First check:** Inspect `/metrics?format=json` -> `circuit_breakers` for the failing `name` and check upstream status pages.
**Escalate to:** Breakers probe automatically after `resetTimeoutMs` (default 30s); escalate if open > 15 minutes.

## Failed Deploy / Rollback
**Means:** `/health` returned non-200 after starting the new container tag.
**First check:** `scripts/deploy-rollback.sh <new-tag> <prev-tag>` automatically restores `<prev-tag>` and re-probes `/health`. Inspect `docker compose logs web`.
**Escalate to:** Restore database from the latest verified archive in `./backups/mongodb/` (`scripts/backup-mongodb.sh`) only if a schema migration corrupted data.
