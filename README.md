# Factoria

Source of truth and **single root** of the factory. This is where the agents,
the skill, the `/factory` command, the rules, Playwright, the Discord bot and
the factory state live. Apps are git repos under `apps/`.

```
factoria/
  factory/                 state: apps.json, board.json, backlog.md, jobs/, dashboard
  apps/<app-id>/           app repos (independent git repos)
  agents/                  factory agents
  skills/factory/          loop skill
  commands/factory.md      /factory command
  AGENTS.md                cross-cutting rules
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

Copy `agents/`, `skills/` and `commands/` to `~/.config/opencode`:

```powershell
.\scripts\sync-config.ps1
```

`-Prune` also removes the job-search/bug-bounty agents that are not part of this
kit from the global config:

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
/factory add-app apps/<app-id> --id <app-id>
/factory <feature> --app <app-id>
/factory human-review
/factory approve <app-id>/<job-id>
```

## Included agents

| Agent | Role |
| --- | --- |
| `clara` | factory interface (primary) |
| `dan` | general assistant (primary) |
| `rengoku` | AWS orchestrator (primary) |
| `aws-account` | Outlook + AWS root, passwords in Bitwarden |
| `aws-challenges` | credits and service sweep |
| `aws-migration` | AMI + instance + Elastic IP |
| `netlify-dns` | Netlify DNS (API with Playwright fallback) |
| `namecheap` | Namecheap domains and DNS via Playwright |
| `spec-writer` | testable spec |
| `builder` | implementation on the feature branch |
| `security-reviewer` | security review |
| `ux-reviewer` | UX review |
| `ui-reviewer` | UI review |
| `code-reviewer` | code and conventions review |
| `approver` | APPROVE/ESCALATE decision; never merges |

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
- `#general` → Dan; `#aws` → Rengoku; `#namecheap` → Namecheap.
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
