# Installed skills for CreatorOS

Checked on 2026-12-15. No project-local `SKILL.md` files were present. The global
skill directory contained 154 readable `SKILL.md` files; its installation lock
recorded 143 skills from 11 source repositories. These are different inventory
views, so the lockfile is not a complete count of files on disk. A distinct set
of 10 installed skills could not be identified.

The installation record groups skills as follows:

| Source repository | Recorded skills |
| --- | ---: |
| `ComposioHQ/awesome-claude-skills` | 28 |
| `DietrichGebert/ponytail` | 7 |
| `Egonex-AI/Understand-Anything` | 9 |
| `Graphify-Labs/graphify` | 1 |
| `JuliusBrussee/caveman` | 22 |
| `Leonxlnx/taste-skill` | 1 |
| `addyosmani/agent-skills` | 26 |
| `mattpocock/skills` | 39 |
| `nextlevelbuilder/ui-ux-pro-max-skill` | 7 |
| `pbakaus/impeccable` | 1 |
| `tt-a1i/archify` | 2 |

Installation on disk does not guarantee availability in every agent session.
Use the current session's catalog and read the applicable `SKILL.md` before use.

## Relevant workflows

These ten installed skills provide a practical starting set for CreatorOS.
Select the ones relevant to each task; their presence does not mean all ten
have been applied or that the project has passed their audits.

| Skill | When to use it in CreatorOS |
| --- | --- |
| `context-engineering` | Keep project instructions and task context grounded in the actual code |
| `spec-driven-development` | Define behavior and acceptance criteria for substantial features |
| `api-and-interface-design` | Design route contracts, validation, and error responses |
| `frontend-ui-engineering` | Implement EJS/browser UI using the existing page structure |
| `accessibility-engineering` | Audit and fix keyboard, labels, focus, and screen-reader behavior |
| `debugging-and-error-recovery` | Reproduce a failure, locate its cause, and verify a focused fix |
| `test-driven-development` | Add meaningful regression coverage for behavior changes |
| `security-and-hardening` | Review authentication, ownership, uploads, and webhook handling |
| `code-review-and-quality` | Review changes and their verification before completion |
| `documentation-and-adrs` | Keep setup, API documentation, and decision records accurate |

Other available workflows can be selected as needed, such as
`performance-optimization`, `ci-cd-and-automation`, or `design-system`.
The discovery workflow is `using-agent-skills`.

## User-preferred design workflows

The [preferred design resources](DESIGN_REFERENCES.md) map the user's component,
layout, dashboard, brand and motion references to suitable work. The current
session exposes `impeccable`, `ui-ux-pro-max` and `design-taste-frontend` from the
requested sources. Recheck availability and read the applicable skill before use;
do not treat the whole reference list as installed or applied. This preference
update installs no additional skills and leaves the historical inventory above
unchanged.

## Applied during setup

`using-agent-skills` guided workflow selection. `context-engineering` and
`documentation-and-adrs` were used to create the root `AGENTS.md`, verify its
project map and commands against source, and document the installation findings.
Application code and dependencies were unchanged. The runtime syntax check
passed for 151 JavaScript files. Jest and the CSS build were not run because
dependencies were not installed; this documentation setup does not establish
application runtime, security, or accessibility coverage.
