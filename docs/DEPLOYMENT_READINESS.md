# Deployment readiness and Docker configuration

## Current boundary

The application is a modular Express/Mongoose monolith with Redis/BullMQ
workers. The standalone `docker-compose.yml` is a secured starting point for a
single host behind an external TLS reverse proxy; it is not evidence of a
verified production deployment or an HA topology. The default bind address is
loopback so the bundled HTTP proxy is not exposed directly to the internet.
Use `docker-compose.dev.yml` for local development.

The standalone compose file requires an untracked `.env`. Generate independent
random values for `JWT_SECRET`, `MONGO_ROOT_PASSWORD` and `REDIS_PASSWORD`.
`MONGODB_URI` must use the same Mongo root credentials and the Compose service
host `mongodb`, for example:

```text
mongodb://creatoros:<URL-ENCODED-PASSWORD>@mongodb:27017/creatoros?authSource=admin
```

`REDIS_URI` must authenticate against the Compose Redis service:

```text
redis://:<URL-ENCODED-PASSWORD>@redis:6379
```

Passwords embedded in URIs must be URL-encoded. Set `APP_URL` to the canonical
HTTPS application origin and `CORS_ALLOWED_ORIGINS` to the allowed browser
origins. Provider keys are optional; AI features must remain unavailable when
they are not configured. Keep `.env` out of version control and provision it
through the host's secret manager for deployment.

The compose stack runs the web process, DM worker and assistant worker. MongoDB
and Redis have no published host ports. `HTTP_BIND_ADDRESS` defaults to
`127.0.0.1`; put a maintained TLS proxy in front and bind to a private interface
only when that network boundary is configured. Do not publish Redis or MongoDB
ports to the public internet.

## Startup and recovery

```sh
cp .env.example .env
# Replace required values; construct authenticated MONGODB_URI and REDIS_URI.
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 web dm-worker assistant-worker
```

Stop without deleting persistent data:

```sh
docker compose down
```

Do not use `docker compose down -v` for routine recovery; it removes database
and Redis volumes. Configure and verify Mongo backups and a restore drill before
using this stack for real user data. Redis persistence is enabled, but BullMQ
durability/recovery under host failure has not been load- or outage-tested.

## Not yet verified

- This stack has not been deployed or tested on a production host.
- The bundled Nginx config is not a certificate/renewal solution. Use an
  approved TLS termination setup before public exposure.
- MongoDB backup/restore and Redis outage recovery need controlled drills.
- Worker health, queue backlog alerts, graceful host restart and resource
  limits need operational monitoring and verification.
- Object storage, social OAuth credentials/app review, AI provider credentials,
  production domain callbacks and external worker hosting remain environment
  setup tasks.
- `worker.js` is a legacy placeholder worker; the compose stack deliberately
  does not run it because its handlers log mock email/AI jobs as successful.
  The dedicated DM and assistant workers are wired separately.

Do not claim production readiness from `docker compose config` or container
startup alone. Follow the release checks in `AGENTS.md` and `ROADMAP.md`.
