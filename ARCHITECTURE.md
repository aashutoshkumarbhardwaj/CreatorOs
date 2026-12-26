# CreatorOS architecture

CreatorOS is a CommonJS Express 5 application. The normal request path is a mount in `index.js`, middleware, a route handler, and an owner-scoped model or service. HTML responses use EJS with separate browser assets. Background DM and assistant jobs use their dedicated BullMQ workers. See [deployment readiness](docs/DEPLOYMENT_READINESS.md) for process boundaries.

## Project map

- `index.js`: Express setup, middleware order, route mounts, EJS rendering, and
  server startup. Exports the app; starts listening only when run directly.
- `routes/`, `controller/`: route definitions and request handlers.
- `middleware/`: authentication, CSRF, rate limits, and request validators.
- `model/`: Mongoose models; several also support the local mock database.
- `services/`, `utils/`: integrations and shared application logic.
- `view/`, `public/`: EJS pages and browser assets. Check the route's actual
  rendered template before choosing where to implement UI work.
- `src/`: additional JSX components, hooks, contexts, and browser workers.
  Check how a component is consumed before assuming it powers a rendered page.
- `worker.js`, `workers/`: legacy entry point and dedicated background jobs; `services.config.js`: service catalog.
- `tests/`, `test/`: Jest tests. Global setup is in `jest.setup.js`.

## Implementation conventions

Read the relevant route, controller, model, and tests before editing. Match the
existing file's style and CommonJS exports. Use existing validators, middleware,
and utilities before introducing new abstractions or dependencies.

Preserve the route's HTML or JSON response contract and user ownership checks.
Authentication uses JWT cookies or Bearer tokens, with optional Google OAuth.
Review both route-local middleware and its mount in `index.js` when changing
authentication, CSRF, rate limiting, or webhooks. Billing raw-body parsing and
Instagram signature verification depend on middleware order.

For UI changes, inspect `DESIGN.md` and the relevant EJS/browser code, preserve
keyboard and screen-reader access, and rebuild CSS when its inputs change.
Follow the existing async error-handling pattern; see
`docs/ASYNC_ERROR_HANDLING.md` and `middleware/errorHandler.js`.

Development loads `.env`, then `.env.local` with overrides. Local mock database
behavior is controlled in `connect.js` and the models. Read `.env.example` for
configuration names, keep credentials out of source and tool output, and avoid
using production services for verification.

Keep changes within the requested scope and preserve existing user edits.
Update affected documentation when behavior changes. Read `CONTRIBUTING.md`
and `SECURITY.md` when working in their respective areas.
