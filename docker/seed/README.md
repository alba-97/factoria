# Factory workspace

A multi-app workspace for the OpenCode software factory. The factory state and
dashboard live here, outside every app repo. Apps are independent git repos under
`apps/`.

```
workspace/
  factory/                 factory state, dashboard, jobs
  apps/
    <app-id>/              one independent git repo per app
```

## Start

```sh
cd factory
node serve.js              # http://localhost:8000/dashboard.html
```

Then, from an OpenCode session at this directory:

```text
/factory apps
/factory add-app apps/my-service --id my-service
/factory <feature> --app my-service
/factory human-review
/factory approve <app>/<id>
/factory rework <app>/<id> <note>
```

## Rules

- Factory artifacts never go inside `apps/<app>/`.
- Only the orchestrator writes `factory/board.json`.
- The skill, agents and `/factory` command live in `~/.config/opencode` and are
  synced from `C:\Users\Basilio\projects\factoria` with
  `scripts\sync-config.ps1`.
