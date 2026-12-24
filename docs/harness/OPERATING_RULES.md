# Running the local engineering loop

Run commands from the checkout root. Use development dependencies from the lockfile, an installed mongod and Chromium. Each browser run must target the isolated fixture server. The production URL is reference material only.

1. Run `scripts/harness/resume` for the checkpoint and next issue, then `node scripts/harness/bootstrap.js` for prerequisites.
2. Start the detached fixture with `node scripts/harness/start-app.js`, then run `node scripts/harness/health-check.js`. Use the origin reported by the harness. The initial synthetic creator is provisioned by startup.
3. Run `node scripts/harness/discover-routes.js --check` to detect inventory drift. Review newly discovered routes before adding navigation, especially GET actions with side effects. Follow [browser testing](BROWSER_TESTING.md).
4. Record each reproduced defect in [defects.json](defects.json). Assign separate file ownership and review evidence. Prioritize permission boundaries, corrupt or lost data, broken customer journeys, then performance and visual issues.
5. Run the applicable [repository checks](../TESTING.md) and the route-specific browser and integration checks required by the change. Persist their actual results. Resolve or reopen material review findings.
6. Update the active plan, PROGRESS.md and scorecard. Run `scripts/harness/checkpoint "next concrete action"`. Resume the next actionable issue. Stop the owned fixture with `node scripts/harness/stop-app.js` when ending the session.

Raw evidence lives under ignored `artifacts/harness/`. Commit-worthy summaries belong in the plan or progress log. A new checkout can regenerate evidence from the committed instructions. See [roles](AGENT_ROLES.md), [review protocol](REVIEW_PROTOCOL.md) and [stop conditions](STOP_CONDITIONS.md).

The short guide, worktree-local environment, reproducible browser access, repository memory and executable checks follow the approach in [OpenAI’s harness engineering article](https://openai.com/index/harness-engineering/).

## Persistent local Codex executions

From the CreatorOS checkout root on macOS or Linux, with Node 22.13+,
a configured and authenticated Codex CLI, mongod, Agent Browser and Chromium installed, run:

```sh
node scripts/harness/supervisor.js start
```

This command starts a detached supervisor and returns when its control listener is ready. Before every Codex launch, `checking-fixture` reuses a healthy owned fixture or starts one and waits for the application and database health checks. Fixture failures use the bounded retry schedule and do not spend Codex attempts. Each execution uses
`codex exec --json -C <checkout> -` with the prompt on stdin. The CLI reads
its normal configuration, credentials and rules. Start it from the environment
whose Codex configuration you intend to use. A checkpoint restores task
progress across fresh executions. A child that needs an unavailable interactive
approval can save the blocker and hold the loop. Resume after the permission is
available or a different local QA slice can proceed under the current policy. The supervisor reads
`artifacts/harness/checkpoint.json` before every attempt. A malformed or
wrong-worktree checkpoint puts the worker on hold. Runtime artifacts stay in
the checkout's ignored `artifacts/harness/` directory.

| Command after `node scripts/harness/supervisor.js` | Effect |
| --- | --- |
| `start --max-runs 2` | Start a bounded run of up to two CLI invocations, including failed attempts. |
| `status` | Show phase, process IDs, attempt count, retry count and run budget. |
| `logs` | Print recent lifecycle events, timestamps and execution outcomes. Raw CLI output is discarded. |
| `pause` | Let the current execution finish and hold the next launch. |
| `resume` | Release a pause or hold after the underlying limit, permission issue or error is resolved. |
| `stop` | Cancel pending launches, terminate the owned execution group and wait for the supervisor to stop. |

Ordinary successful turns start the next execution automatically. A final-line
`SUPERVISOR_DONE` completes the run. An explicit blocker or reported usage
limit puts it on hold until manual resume. Other failures retry after 1, 2
and 4 seconds, then hold. The bounded run also ends when its attempt budget
is spent. Stop the fixture separately with `scripts/harness/stop` when finished.

Per-checkout SQLite locks release on process exit. After an unexpected supervisor
exit, use `start` to recover from the checkpoint. A surviving recorded CLI
process must exit first. If the supervisor is already running, use its controls.
There is no OS login or reboot startup service. Test the supervisor with mock
executables and independent temporary checkouts using:

```sh
node --test scripts/harness/tests/supervisor-cases.js
```

To verify occupied-port recovery, `node scripts/harness/cli.js test-conflict`
starts a fresh isolated fixture and keeps the preferred port occupied through
readiness. Run that check between fixture sessions because it replaces the
current test fixture. Normal startup uses a kernel-selected loopback port, or
tries `HARNESS_PORT` first when set.
