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

## Requested design-tool setup

The following setup was explicitly requested after the historical inventory above:

| Tool | Verified installation | Use in CreatorOS |
| --- | --- | --- |
| Design Taste Frontend 2.5.1 | Already present globally | Supplied reference geometry, equal edges, real brand marks and responsive finish checks |
| [Design Anti-Slop](https://github.com/prathameshagrawal/design-anti-slop) | Installed locally for this checkout; not versioned | Audit existing work across conceptual, structural and visual layers; do not manufacture findings or replace working layouts |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Initialized locally for Codex with `ui-ux-pro-max-cli@2.15.0`; not versioned | Search specific interaction/accessibility outcomes, then adapt guidance to EJS/vanilla JS |
| [Impeccable](https://github.com/pbakaus/impeccable) 4.13.22 | Local skills, Codex agents and hook manifest; not versioned | Scoped polish, alignment review, real states, overflow and keyboard checks |
| [Hallmark](https://github.com/Nutlope/hallmark) 2.0.0 | Installed globally for Codex | Named audits and future design work; preserve the current material and task flow during refinement |

GitHub skills were copied with the Codex skill-installer helper. UI UX Pro Max and
Impeccable used their verified, version-pinned CLI installers. Hallmark's archive
download stalled and was stopped before completing its filtered Git install.
Puppeteer Core 26.3.0 was installed globally for Hallmark's documented render tier;
the existing isolated Chromium is used. The Impeccable installer also supplied
supporting design, brand, banner, slides, UI-styling and design-system skills.
Installation does not mean every supporting skill has been applied or audited.
Installed skill libraries and local Codex agent/hook configuration are excluded
from Git. They remain on the developer's machine; a fresh clone needs its own
optional installation. Existing files tracked before this setup remain tracked.
No application build or test requires these design tools.

Optional local setup, run from the checkout root:

```sh
npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend
npx skills add https://github.com/prathameshagrawal/design-anti-slop --skill design-anti-slop
npx --yes ui-ux-pro-max-cli@2.15.0 init --ai codex
npx --yes impeccable@4.13.22 install --providers=codex --scope=project
npx skills add nutlope/hallmark -g
```

The two versioned CLI commands reproduce the recorded installer versions;
repository-based skill commands follow their upstream default branches and can
change. The table records the versions used for this review, not a dependency lock.

Reload Codex to refresh skill discovery. Impeccable's project hook additionally
requires approval in Codex's `/hooks` UI, including after a hook update. Installation
does not grant that trust automatically. This session invokes the project
launcher directly; an older global Impeccable installation remains untouched.

Keep agent tools separate from runtime dependencies and Tailwind source detection.
The app's dependency manifests are unchanged. Read the user brief and current
`docs/PRODUCT.md` / `docs/DESIGN.md` before generic skill defaults. In particular,
the public bio's 48 templates retain their chosen palettes and creator content;
the workspace shell has its own established visual system. Do not introduce a
new framework, replace a template catalog, fabricate proof, add navigation waits
or bypass publication approval to satisfy a marketing-page checker.

The [bio finish plan](execution-plans/active/bio-taste-polish.md) records which
guidance and checks were actually used, their evidence and limitations.

## Historical setup evidence

`using-agent-skills` guided workflow selection. `context-engineering` and
`documentation-and-adrs` were used to create the root `AGENTS.md`, verify its
project map and commands against source, and document the installation findings.
Application code and dependencies were unchanged. The runtime syntax check
passed for 151 JavaScript files. Jest and the CSS build were not run because
dependencies were not installed; this documentation setup does not establish
application runtime, security, or accessibility coverage.
