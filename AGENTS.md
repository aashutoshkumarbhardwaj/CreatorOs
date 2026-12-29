# CreatorOS agent guide

CreatorOS is an India-first creator dashboard built with CommonJS, Express 5, Mongoose, EJS, Tailwind CSS 4 and BullMQ. Start each implementation by reading this file, [ROADMAP.md](ROADMAP.md) and the current entries in [PROGRESS.md](PROGRESS.md). Follow the [permanent service requirements](docs/PRODUCT.md), including the approval, isolation and data provenance rules.

| When working on | Read |
| --- | --- |
| Service boundaries, middleware order, data and implementation conventions | [Architecture](ARCHITECTURE.md) and [security](docs/SECURITY.md) |
| Service maturity, routes and controls | [Feature inventory](docs/FEATURE_INVENTORY.md), [route inventory](docs/ROUTE_INVENTORY.md) and [quality score](docs/QUALITY_SCORE.md) |
| Browser UI | [Design](docs/DESIGN.md), [preferred design resources](docs/DESIGN_REFERENCES.md), [browser QA](docs/harness/BROWSER_TESTING.md) and [visual review](docs/harness/VISUAL_TESTING.md) |
| Local startup, verification and handoff | [Operating rules](docs/harness/OPERATING_RULES.md), [testing](docs/TESTING.md), [known issues](docs/KNOWN_ISSUES.md) and [active plans](docs/execution-plans/active/) |
| Latency, payload or availability | [Performance budgets](docs/harness/PERFORMANCE_BUDGETS.md) and [reliability](docs/RELIABILITY.md) |
| Selecting installed skills | Start with `using-agent-skills`, read the selected SKILL.md and consult the [skill map](docs/AGENT_SKILLS.md). Keep local skill paths out of project dependencies. |

Understand → inspect → prioritize → implement → test → critique → improve → learn. Work in small vertical slices. Read the actual mounted handlers, views and tests. Preserve existing routes, user data, Smart Bio and unrelated worktree changes. Record evidence, limitations and the next action. Review [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) for their respective areas.

Use isolated local fixtures for autonomous changes. Keep external credentials out of commands, output, and artifacts. Obtain explicit approval before pushing, deploying, buying infrastructure, destructive operations on existing data, or consequential external actions. Preserve the application’s own approvals even in test workflows.
