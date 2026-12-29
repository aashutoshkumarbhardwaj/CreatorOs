# Testing CreatorOS

Use [the local harness](harness/OPERATING_RULES.md) for autonomous runs. Browser evidence and test fixtures belong to the current checkout.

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

The existing Playwright specs cover protected links, QR, Smart Bio, dashboard totals, pages and uploads, CRM, content, DM drafts, sponsorship, analytics, assistant state and performance. Check the names and assertions under `tests/e2e` for the exact contract. A passing source inventory or build alone cannot establish these journeys.

## MCP simulator and integrations

See [the MCP runbook](MCP.md) for the isolated Google strategy, app restart and native client checks. Use `npm run test:mcp` for MongoDB coverage and `npm run test:mcp:e2e` for the browser test. Keep the restart fixture and Playwright server on separate runs because both reserve loopback port 3087.
