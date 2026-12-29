# ADR-001: Security, Resilience, and Observability Hardening

## Status
Accepted

## Date
2026-12-25

## Context
CreatorOS already shipped rate limiting, Helmet CSP, CSRF cookies, BullMQ workers,
Nginx load balancing, and `/health` + `/metrics`, while the current branch added
Redis caching, Brotli static compression, WebP uploads, debounced search, pagination,
N+1 fixes, skeletons, and optimistic UI. Remaining gaps covered password hashing
(bcrypt only), reusable RBAC, stateless rate-limiter stores, outbound timeouts and
circuit breaking, webhook/API idempotency, structured JSON logging, W3C/OpenTelemetry
tracing, P95/P99 latency histograms, backup/rollback scripts, and CI verification.

## Decision
1. **Password hashing (`utils/passwordHash.js`):** Use Node's built-in `crypto.argon2`
   (Argon2id, OWASP baseline `m=19456` KiB, `t=2`, `p=1`) with PHC formatting, dual
   verification of legacy `$2a$`/`$2b$`/`$2y$` bcrypt hashes, and transparent lazy
   rehash on successful non-2FA login. Fall back to `bcryptjs` only if the runtime
   lacks `crypto.argon2`.
2. **Stateless controls:** Attach the shared Mongo rate-limit store with distinct
   prefixes to all limiters in `middleware/rateLimiters.js`. Back `Idempotency-Key`
   replays (`middleware/idempotency.js`) and Stripe webhook deduplication
   (`controller/billing.js`) with a TTL-indexed `IdempotencyKey` collection. Use
   atomic `findOneAndUpdate` when reclaiming failed idempotency keys.
3. **Fault isolation (`utils/circuitBreaker.js`, `utils/httpClient.js`):** Wrap
   outbound calls (`utils/instagramApi.js`, `routes/fileUpload.js`,
   `services/googleCalendarService.js`) with `AbortSignal.timeout` and circuit
   breakers. Enforce HTTP server `keepAliveTimeout`, `headersTimeout`, and
   `requestTimeout` plus graceful `SIGTERM`/`SIGINT` shutdown in `index.js`.
4. **Observability (`utils/logger.js`, `utils/tracing.js`, `middleware/requestContext.js`):**
   Emit redacted JSON logs stamped with `entryPoint`, `requestId`, and `traceId`;
   propagate W3C `traceparent` headers and delegate to `@opentelemetry/api` when
   present; expose bounded-cardinality latency histogram buckets and rolling P50/P95/P99
   on `/metrics`.
5. **Operations (`scripts/backup-mongodb.sh`, `scripts/deploy-rollback.sh`, `.github/workflows/`):**
   Provide compressed `mongodump` backups with SHA-256 checksums and retention pruning,
   a health-gated deploy script with automatic rollback, a scheduled backup workflow
   (gated on `MONGODB_URI`), and a PR/push CI workflow.

## Alternatives Considered
- **Adding native `argon2` npm package:** Rejected because Node 24/25 provides
  built-in `crypto.argon2` with zero native build risk or supply-chain surface.
- **Bundling full OpenTelemetry SDK immediately:** Deferred as an optional install;
  `utils/tracing.js` bridges automatically once `@opentelemetry/api` and an SDK are
  configured with `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **In-memory idempotency or rate limiters:** Rejected because multi-replica
  deployments silently multiply limits and lose idempotency records on restart.

## Consequences
- Zero new runtime dependencies added to `package.json`.
- Legacy bcrypt user passwords remain valid and upgrade transparently to Argon2id on login.
- Short-link passwords retain bcrypt compatibility with existing journey tests.
- External `npm audit` and live provider/OpenTelemetry exporter checks still require
  a networked staging environment.
