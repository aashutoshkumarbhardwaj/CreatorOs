# CreatorOS agent guide

CreatorOS is a creator dashboard built with CommonJS JavaScript, Express 5,
Mongoose, server-rendered EJS, Tailwind CSS 4, and BullMQ/Redis jobs.

## Using installed skills

Use the skills available in the current session. Read the selected skill's
`SKILL.md` before following its workflow, and select skills by the actual task.
Start with `using-agent-skills` when deciding which workflow applies. See
[the skill guide](docs/AGENT_SKILLS.md) for the installation findings and task map.

Skills are agent instructions; they do not need to be added to `package.json`.
Use the session's skill catalog to resolve their locations. Keep this repository
portable by avoiding machine-specific skill paths or copies of global skills.
If a needed skill is unavailable, report that and use the repository conventions
where possible. Do not claim a skill was applied without reading and using it.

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
- `worker.js`, `workers/`: background jobs; `services.config.js`: service catalog.
- `tests/`, `test/`: Jest tests. Global setup is in `jest.setup.js`.

## Commands and verification

Run commands from the repository root. Use the lockfile when installing dependencies.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies |
| `npm run dev` | Start the app with nodemon |
| `npm start` | Start the app with Node |
| `npm run check:syntax` | Check runtime JavaScript syntax without dependencies |
| `npm run build:css` | Generate `public/css/style.css` from `public/css/input.css` |
| `npm run build` | Build CSS, then check runtime syntax |
| `npm test -- --runInBand` | Run Jest suites sequentially |
| `npm test -- --runInBand --runTestsByPath tests/checkSyntax.test.js` | Example targeted test run |
| `npm run docker:dev` | Start the development Compose stack |
| `npm run docker:dev:down` | Stop the development Compose stack |

`check:syntax` covers the directories listed in `scripts/checkSyntax.js`; it
does not validate EJS, JSX, browser assets, or runtime behavior. Choose checks
for the changed area and report their results and any checks that could not run.
There is no lint or type-check script in `package.json`.

Jest setup starts an ephemeral MongoDB when `MONGODB_URI` is absent, unless
`USE_MOCK_DB=true` was set before startup. It connects to `MONGODB_URI` when
provided. Use an isolated test database; individual tests may clear collections.
Use mock mode only for suites designed for it, and distinguish it from database
integration coverage. MongoDB startup can require a binary download.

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
