# Factoria

Source of truth and **single root** of the factory. This is where the agents,
the skill, the `/factoria` command, the rules, Playwright, the Discord bot and
the factory state live. Apps are git repos under `apps/`.

```
factoria/
  factory/                 state: apps.json, board.json, backlog.md, jobs/, dashboard
  apps/<app-id>/           app repos (independent git repos)
  agents/                  factory agents (+ auditor)
  skills/factoria/          loop skill
  commands/factoria.md      /factoria command
  bug-bounty/              Agentic-Bug-Hunter toolkit (skills, commands, agents, engine, Windows scripts)
  AGENTS.md                cross-cutting rules
  COMMON.md                shared communication rules
  CONVENTIONS.md           code conventions
  workspace-template/      template for creating new workspaces
  playwright/              visible, persistent Chromium + control API
  discord-bot/             Discord <-> OpenCode bridge
  scripts/                 sync-config, init-workspace, github-issue, github-app-token
  docker/ sandbox.ps1      sandbox launcher
```

The kit ships the **code to create and manage workspaces**, not specific
workspaces: there is no mobilegear or bundled apps. The `factoria` root is the
factory workspace; each app is registered as `apps/<id>`.

## Dashboard

```powershell
cd C:\Users\Basilio\projects\factoria\factory
node serve.js        # http://localhost:8000/dashboard.html
```

## Install in OpenCode

Copy `agents/`, `skills/` and `commands/` to `~/.config/opencode` (this also
installs the bug-bounty toolkit via `bug-bounty\install.ps1`):

```powershell
.\scripts\sync-config.ps1
```

Install external bug-bounty tools (Python deps, Go tools):

```powershell
.\bug-bounty\install-tools.ps1
```

`-Prune` also removes local-only agents that are not part of this kit (the
job-search helper `rambo`) from the global config:

```powershell
.\scripts\sync-config.ps1 -Prune
```

`AGENTS.md` and `CONVENTIONS.md` are loaded from `~/.config/opencode/opencode.json`
as `instructions` (they already point to this folder).

## Workspaces

The code to create and manage workspaces lives here:

- **Bot**: `autoInitProjects` creates the workspace at `<projectsRoot>/<channel>`
  for each channel in the **Projects** category that has no folder yet.
- **Manual**:

  ```powershell
  .\scripts\init-workspace.ps1 -Path C:\Users\Basilio\projects\<name>
  ```

- **Template**: `workspace-template/` (empty `factory/` + dashboard + serve).

Each workspace is independent and has its own `factory/`. The kit does not
include any particular one.

## Adding an app

```powershell
git clone <repo> apps\<app-id>
```

Then, from OpenCode in `C:\Users\Basilio\projects\factoria`:

```text
/factoria add-app apps/<app-id> --id <app-id>
/factoria <feature> --app <app-id>
/factoria human-review
/factoria approve <app-id>/<job-id>
```

## Included agents

| Agent | Discord name | Role |
| --- | --- | --- |
| `factory` | Clara | factory interface (primary) |
| `general` | Dan | general assistant (primary) |
| `aws` | Rengoku | AWS administration (primary) |
| `netlify-dns` | Dante | Netlify DNS (API with Playwright fallback) |
| `namecheap` | Nico | Namecheap domains and DNS via Playwright |
| `spec-writer` | Lucas | testable spec |
| `builder` | Mateo | implementation on the feature branch |
| `security-reviewer` | Bruno | security review |
| `ux-reviewer` | Valentina | UX review |
| `ui-reviewer` | Camila | UI review |
| `code-reviewer` | Tomas | code and conventions review |
| `approver` | Martin | APPROVE/ESCALATE decision; never merges |
| `librarian` | Lia | read-only research: factoria files, project workspaces, Discord archive |
| `supervisor` | Sofia | agent supervisor: feedback and prompt improvements (#agent-manager) |
| `auditor` | Alex | cybersecurity auditor: local code and authorized URLs (#auditor) |
| `recon-agent` | Rafa | subdomain / host / URL recon pipeline |
| `recon-ranker` | Lola | ranks the attack surface into a prioritized plan |
| `validator` | Vera | 7-Question Gate + 4-gate finding validation |
| `chain-builder` | Ivo | builds A->B->C exploit chains |
| `report-writer` | Emma | submission-ready bug bounty reports |
| `web3-auditor` | Ciro | smart contract audit (10 bug classes) |
| `autopilot` | Rex | autonomous hunt loop (checkpoint modes) |

## Bug bounty

`bug-bounty/` is the full [Agentic-Bug-Hunter](https://github.com/awarexone/Agentic-Bug-Hunter)
toolkit (MIT): 25 skills, 42 commands, 9 agents (`bughunter/agents/`) and the
Python engine (`bughunter/tools/`, `memory/`, `mcp/`, `wordlists/`), plus
Windows scripts:

- `bug-bounty\install.ps1` - installs skills, commands and agents into
  `~/.config/opencode` (agents rewritten to OpenCode/DeepSeek frontmatter).
- `bug-bounty\install-tools.ps1` - installs Python deps and the Go tools.
- `bug-bounty\uninstall.ps1` - removes them from the OpenCode config.

The `auditor` agent (`#auditor`) uses this toolkit and works in `factoria/`
(or in the project root when another project invokes it). See
[`bug-bounty/README.md`](bug-bounty/README.md) for the upstream link and
license.

## Playwright

Browser **always visible** (`headless: false`), single profile
`C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`, with Bitwarden + uBlock
Origin Lite. See `playwright/README.md`.

```powershell
cd playwright
node browser-control.mjs
```

## Discord

```powershell
cd discord-bot
npm install
node bot.mjs        # or start-bot.bat
```

- `#factoria` is the factory channel (Clara), mapped to this root.
- `#general` → Dan; `#aws` → Rengoku; `#namecheap` → Nico (namecheap); `#agent-manager` → Sofia (supervisor); `#auditor` → Alex (auditor).
- The bot is owner-only and talks to the local OpenCode service.
- Token in `credentials.env` (`DISCORD_BOT_TOKEN`); never printed.

## Docker sandbox

The original launcher is still available: `.\sandbox.ps1 up` starts the
container and serves the dashboard at `http://localhost:8000/dashboard.html`.
The `software-factory-workspace` volume is the container's internal
`/workspace`; `docker/seed/` is only the initial template. See
`RESTORE-PROGRESS.md` for migration status.

## Credentials

`credentials.env` is cross-cutting (Atlas, GitHub, Netlify, Discord). Runtime
secrets for each app go in `apps/<app>/.env`. Values are never printed or
committed.
