# Factoria

Fuente de verdad y **root único** de la factoria. Acá viven los agentes, el
skill, el comando `/factory`, las reglas, Playwright, el bot de Discord y el
estado del factory. Las apps son repos git bajo `apps/`.

```
factoria/
  factory/                 estado: apps.json, board.json, backlog.md, jobs/, dashboard
  apps/<app-id>/           repos de apps (git repos independientes)
  agents/                  agentes de factoria
  skills/factory/          skill del loop
  commands/factory.md      comando /factory
  AGENTS.md                reglas transversales
  CONVENTIONS.md           convenciones de código
  workspace-template/      plantilla para crear workspaces nuevos
  playwright/              Chromium visible y persistente + API de control
  discord-bot/             puente Discord <-> OpenCode
  scripts/                 sync-config, init-workspace, github-issue, github-app-token
  docker/ sandbox.ps1      launcher del sandbox
```

El kit trae el **código para crear y administrar workspaces**, no workspaces
concretos: no hay mobilegear ni apps incluidas. El root `factoria` es el
workspace de la factoria; cada app se registra como `apps/<id>`.

## Dashboard

```powershell
cd C:\Users\Basilio\projects\factoria\factory
node serve.js        # http://localhost:8000/dashboard.html
```

## Instalar en OpenCode

Copia `agents/`, `skills/` y `commands/` a `~/.config/opencode`:

```powershell
.\scripts\sync-config.ps1
```

`-Prune` además borra de la config global los agentes de job-search/bug-bounty
que no forman parte de este kit:

```powershell
.\scripts\sync-config.ps1 -Prune
```

`AGENTS.md` y `CONVENTIONS.md` se cargan desde `~/.config/opencode/opencode.json`
como `instructions` (ya apuntan a esta carpeta).

## Workspaces

El código para crear y administrar workspaces vive acá:

- **Bot**: `autoInitProjects` crea el workspace en `<projectsRoot>/<canal>` para
  cada canal de la categoría **Projects** que no tenga carpeta.
- **Manual**:

  ```powershell
  .\scripts\init-workspace.ps1 -Path C:\Users\Basilio\projects\<name>
  ```

- **Plantilla**: `workspace-template/` (`factory/` vacío + dashboard + serve).

Cada workspace es independiente y tiene su propio `factory/`. El kit no incluye
ninguno en particular.

## Agregar una app

```powershell
git clone <repo> apps\<app-id>
```

Después, desde OpenCode en `C:\Users\Basilio\projects\factoria`:

```text
/factory add-app apps/<app-id> --id <app-id>
/factory <feature> --app <app-id>
/factory human-review
/factory approve <app-id>/<job-id>
```

## Agentes incluidos

| Agente | Rol |
| --- | --- |
| `clara` | interfaz de factoria (primary) |
| `dan` | asistente general (primary) |
| `rengoku` | orquestador AWS (primary) |
| `aws-account` | Outlook + AWS root, passwords en Bitwarden |
| `aws-challenges` | créditos y barrido de servicios |
| `aws-migration` | AMI + instancia + Elastic IP |
| `netlify-dns` | DNS en Netlify (API y fallback Playwright) |
| `namecheap` | dominios y DNS en Namecheap por Playwright |
| `spec-writer` | spec testeable |
| `builder` | implementación en la rama de la feature |
| `security-reviewer` | review de seguridad |
| `ux-reviewer` | review de UX |
| `ui-reviewer` | review de UI |
| `code-reviewer` | review de código y convenciones |
| `approver` | decisión APPROVE/ESCALATE; nunca mergea |

## Playwright

Navegador **siempre visible** (`headless: false`), perfil único
`C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`, con Bitwarden + uBlock
Origin Lite. Ver `playwright/README.md`.

```powershell
cd playwright
node browser-control.mjs
```

## Discord

```powershell
cd discord-bot
npm install
node bot.mjs        # o start-bot.bat
```

- `#factoria` es el canal de la factoria (Clara), mapeado a este root.
- `#general` → Dan; `#aws` → Rengoku; `#namecheap` → Namecheap.
- El bot es owner-only y habla con el servicio local de OpenCode.
- Token en `credentials.env` (`DISCORD_BOT_TOKEN`); nunca se imprime.

## Sandbox Docker

El launcher original sigue disponible: `.\sandbox.ps1 up` levanta el contenedor
y sirve el dashboard en `http://localhost:8000/dashboard.html`. El volumen
`software-factory-workspace` es el `/workspace` interno del contenedor;
`docker/seed/` es solo la plantilla inicial. Ver `RESTORE-PROGRESS.md` para el
estado de la migración.

## Credenciales

`credentials.env` es transversal (Atlas, GitHub, Netlify, Discord). Los secretos
de runtime de cada app van en `apps/<app>/.env`. Nunca se imprimen valores ni se
commitean.

## Fuera del kit

- Agentes de búsqueda laboral (`rambo`, comandos `job-*`).
- Posteo en LinkedIn y boost en Podawaa.
- Agentes/skills de bug bounty (recon, web3, report-writing, validator, etc.).
