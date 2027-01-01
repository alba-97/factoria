# Cross-cutting credentials

File: `C:\Users\Basilio\projects\factoria\credentials.env`

It contains credentials shared by **all** projects:

| Key | Use |
|---|---|
| `ATLAS_PUBLIC_KEY` + `ATLAS_PRIVATE_KEY` | MongoDB Atlas Admin API (create/modify projects, clusters and databases). Digest auth. |
| `GITHUB_TOKEN` | GitHub PAT for repos, PRs, issues and workflows. |
| `GITHUB_TOKEN_FACTORIA` | Token for the `factoria` identity (machine user or GitHub App) to push/open PRs as factoria. |
| `NETLIFY_AUTH_TOKEN` | Netlify personal access token to create/manage sites, deploys and environment variables. |

## Rules for agents

1. Load the file **only** when the task requires Atlas Admin API or GitHub.
2. Never print or copy values in prompts, logs, commits, `board.json`, reviews,
   specs, `request.md`, or user messages. Refer to them by name.
3. Runtime secrets for each app go in `apps/<app>/.env` (git-ignored), not in
   this file.
4. The credentials file is not versioned. If a project needs the token, read it
   from this absolute path or from an already-loaded environment variable.

## GitHub issues

Every product/app request is recorded as an issue in the app's GitHub repo
**before** starting work (intake), unless an equivalent one already exists.
**Issues and pull requests are always written in English** (title, body,
comments and descriptions), regardless of the language of the request or chat.

1. First search the repo's open and closed issues by title/keywords. If an
   equivalent one exists, reuse it (do not duplicate).
2. Create it **as `factoria-bot`** with the GitHub App token
   (`GITHUB_APP_ID` + `github-app.pem`), using
   `node C:\Users\Basilio\projects\factoria\scripts\github-issue.mjs --input <issue.json>`
   with the title and body in a UTF-8 file. Never use `GITHUB_TOKEN` (personal
   identity) or `GITHUB_TOKEN_FACTORIA` (empty) for issues. Reference it in
   `factory/jobs/<app>/<id>/request.md` and in `board.json` (`issue`,
   `issueUrl`).
3. Never pass text with accents through a PowerShell heredoc/pipe to `node`:
   PowerShell re-encodes it and accents come out as `?`. Write the body to a
   UTF-8 file and have the script read it.
4. A request without an app repo (local infra, bot, credentials) does not create
   a GitHub issue: note it in the workspace backlog or in the corresponding job.
5. Never paste credentials or `.env`/`credentials.env` values in an issue.
6. If `github-issue.mjs` fails because the `factoria` GitHub App is not installed
   on the repo owner (e.g. `No installation found for <owner>/<repo>`), record
   `issue: null` and the reason in `request.md`/`board.json` and tell the human;
   never fall back to `GITHUB_TOKEN` for issues.

## Pull Requests (factory flow)

Every factory job that reaches the approver with `APPROVE` (and `demo: false`)
follows: **issue -> branch `factory/<id>` -> local spec/build/reviews/approver
-> push branch + open PR -> human gate on the PR -> merge on human approval**.

- `ESCALATE` stays local: do not push, do not open a PR; the human gate links to
  the job folder for `/factoria rework`.
- Before pushing the feature branch / opening or updating the PR (after
  approver APPROVE), run the app's `prePushCommand` from `factory/apps.json` on
  the approved branch (for `ui`: `npm run apk:update` — EAS APK build, replace
  `landing/public/apk/the-event-network.apk`, commit). It must commit its
  outputs and leave a clean tree. If it fails, do not push or open/update the
  PR; report the error to the human. For `ui` this is part of **every feature**:
  the APK commit belongs in the same feature branch/PR, never as a separate
  APK job or separate PR.
- Push the feature branch with the credential helper (set
  `GIT_TERMINAL_PROMPT=0`, never print tokens):
  `git -C apps/<app> -c credential.helper= -c "credential.helper=!node C:/Users/Basilio/projects/factoria/scripts/git-cred-helper.mjs" push -u origin factory/<id>`
- Open, inspect and merge PRs with `scripts/github-pr.mjs` (uses `GITHUB_TOKEN`
  from `credentials.env`; `--input <pr.json>`, `--status <owner/repo#n>`,
  `--merge <owner/repo#n> [--method merge|squash|rebase]`). Titles/bodies in
  English, link the issue, and record `prUrl`/`prNumber` in `board.json`.
- Never merge or push to the default branch without human approval. The human
  can merge the PR on GitHub or run `/factoria approve <app>/<id>` (Clara runs
  the test command on the PR head and merges the PR via GitHub, then syncs the
  local default branch).
- Rework keeps and updates the same PR if one is open. `preApproved` jobs push
  + open the PR and then run the approve flow (tests + merge PR) automatically
  when the approver returns `APPROVE`.

## Loading in PowerShell

```powershell
Get-Content C:\Users\Basilio\projects\factoria\credentials.env |
  Where-Object { $_ -match '^\s*[^#].*=' } |
  ForEach-Object { $k, $v = $_ -split '=', 2; Set-Item "env:$k" $v.Trim() }
```

## Atlas

The organization requires an **API Access List**. This machine's egress IP is
`138.122.156.201`; it must be added in Atlas (Organization → Access Manager →
API Access List) and the key must have a sufficient role (Organization Owner or
Project Owner) to create/modify databases.

## Browser always visible

Whenever an agent uses a browser (Playwright, MCP, extension or custom script)
it must open **visible and persistent**: `headless: false`, with a window on
Basilio's desktop, so he can see and interact. Never headless unless explicitly
requested otherwise.

- If the script ends, do not close the window: leave the process alive or the
  profile on disk for reuse.
- Prefer a persistent process with a local API (e.g.
  `projects/aws/scripts/browser-control.mjs`) so the human and agent share the
  same tab.
- Scripts in `projects/aws/scripts/` already comply; do not switch them to
  headless.
- **Always use the profile** `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`
  with the **uBlock Origin Lite + Bitwarden** extensions loaded from
  `C:\Users\Basilio\projects\resumixed\.opencode\playwright-mcp\extensions`
  (`--disable-extensions-except=...` and `--load-extension=...` +
  `ignoreDefaultArgs: ["--disable-extensions"]`). Do not create new profiles
  without extensions: the Bitwarden session lives in that profile.
- **FORBIDDEN** to launch Playwright with any other `user-data-dir`, or without
  `--load-extension` for those two extensions. If you cannot use that profile,
  stop and ask; do not improvise a new profile.

## Approvals with a link

Every approval request to the human (factory gate, merge, deploy, deletion or
destructive change) must include the **direct link to what needs approval**:

- GitHub → **PR** URL (and issue if applicable).
- Deploy/preview → preview or dashboard URL.
- If there is no URL → the **absolute path** of the folder/file.

Never ask "approve job X" without the link. In the factory gate, Clara shows
`prUrl` (or preview/path) next to `/factoria approve`.

## Discord archive

Los mensajes de todo el server están archivados localmente en
`C:\Users\Basilio\projects\factoria\discord-archive\channels\<canal>.jsonl`
(backfill + captura en vivo; sync incremental cada 10 min). Para leer/buscar
mensajes de cualquier canal usá `search.mjs`:

```powershell
node C:\Users\Basilio\projects\factoria\discord-archive\search.mjs "texto" --channel general --limit 20
node C:\Users\Basilio\projects\factoria\discord-archive\search.mjs --channel aws --last 10
node C:\Users\Basilio\projects\factoria\discord-archive\search.mjs "429" --from 2026-12-20 --to 2026-12-26 --full
node C:\Users\Basilio\projects\factoria\discord-archive\search.mjs --author clara --limit 30
```

Flags: `--channel`, `--author`, `--from`, `--to`, `--limit`, `--last N`,
`--full`, `--regex`, `--links`. Para actualizar el archivo a mano:
`node ...\sync.mjs`.

## Auditor (agent)

Canal `#auditor` → agente `auditor` (primary). Auditorías de ciberseguridad de
código local o URLs públicas autorizadas (read-only) usando el toolkit de bug
bounty (`bug-bounty/`, Agentic-Bug-Hunter: 25 skills, commands, agentes bb y
engine `bughunter/tools/`). Por defecto trabaja en
`C:\Users\Basilio\projects\factoria`; si lo llama otro proyecto, en el root de
ese proyecto. Reportes en `audits/<target>-<yyyyMMdd>/report.md` (en otro
proyecto: `factory/audits/<target>-<yyyyMMdd>/report.md`).

## Supervisor (agent)

Canales `#agent-manager` (principal) y `#supervisor` → agente `supervisor`
(primary). Lee el historial de Discord,
los proyectos y las definiciones de agentes; recibe feedback del humano o lo
detecta solo, y mejora los agentes editando `~/.config/opencode/agents/*.md` y
`factoria/agents/*.md`. Registra todo en
`C:\Users\Basilio\projects\supervisor\feedback-log.md`.

## Librarian (subagent)

Para preguntas fuera del scope del proyecto actual, o que necesiten datos de
otro proyecto, de factoria o del historial de Discord, los agentes primarios
delegan al subagente `librarian` (solo lectura): busca en los workspaces,
`factory/jobs`, `discord-bot/` y `discord-archive/` con `search.mjs` y responde
con citas.

## Comunicación al humano (factory)

Nunca dejar mensajes parciales tipo "espero X revisión" como último estado
cuando la fase ya terminó. Mientras corre una ronda se actualiza `board.json`
en silencio; cuando están las 4 revisiones, enviar **un solo mensaje** con los
4 veredictos y el próximo paso. Cuando el approver termina, enviar de inmediato
el mensaje de compuerta humana con el link/path y los comandos de
`/factoria approve` y `/factoria rework`.

Prohibido mandar mensajes de relleno (`...`, `…`, "esperando", etc.) cuando no
hay novedades para el humano. Si no hay nada útil que decir, no emitir texto
de chat: solo actualizar `board.json` con tool calls y esperar el siguiente
`background-result`; el próximo mensaje visible debe ser el cierre consolidado
de la fase (4 veredictos + próximo paso, o compuerta humana).

Tampoco avisar que se está esperando o que algo está "en curso" ni mandar
emojis (⏳, ✅, etc.): mientras no haya novedades reales, no emitir texto de chat.

### Notificaciones obligatorias (no esperar a que pregunten)

- Apenas termina una fase (builder, 4 reviews, approver) enviar el mensaje de
  cierre en el chat; nunca dejar la novedad solo en `board.json` ni esperar a
  que el humano pregunte "cómo va".
- Si una ronda cierra con algún `VERDICT: CHANGES`, el mensaje debe decir
  explícitamente que hay bloqueantes, listarlos y cuál es el próximo paso
  (builder en la próxima ronda, o approver si ya es la última ronda del ciclo
  y puede terminar en rework/ESCALATE).
- Apenas el approver escribe `decision.md` (APPROVE o ESCALATE), enviar la
  compuerta humana con el link (PR) o path del job y los comandos
  `/factoria approve`, `/factoria rework`, `/factoria human-review`. Si es
  ESCALATE, decir claramente "requiere rework".
- Si llega un `background-result` mientras se está respondiendo otra cosa,
  incluir el cierre de fase en esa misma respuesta. Si el humano pregunta cómo
  va y existe un `decision.md`/review nuevo sin anunciar, leerlo y mandar el
  gate en esa respuesta.

## Monitoreo de subagentes y checkpoints de progreso

Aplica a todos los proyectos que usan factoria.

- Los subagentes pueden quedar colgados en una tool call (por ejemplo un
  `read`) sin escribir su archivo ni responder. No esperar indefinidamente: si
  un subagente lleva >10 min sin mensajes nuevos o sin escribir su artefacto,
  revisar su sesión en `C:\Users\Basilio\.local\share\opencode\opencode.db`
  (read-only: `session_v2`, `session_message`, `session_part`) o correr
  `node C:\Users\Basilio\projects\factoria\scripts\stuck-sessions.mjs`.
  Buscar un `session_part` de tool en estado `running` que no avance.
- Si está colgado: `tools.opencode.session.interrupt` sobre esa sesión y
  re-promptear con time-box ("escribí ahora lo que tengas; no leas más"). Si
  sigue sin responder, cancelar y relanzar un revisor acotado (archivos
  críticos, time-box explícito y checkpoint primero).
- Si la sesión original se destraba y escribe el archivo, cancelar el reemplazo
  para evitar doble escritura del mismo review.
- **Checkpoints:** los revisores escriben `round-<n>/progress-<kind>.md` (plan,
  áreas revisadas, qué falta, bloqueantes preliminares) antes/mientras
  revisan; el builder actualiza `progress-build.md` si tarda >10 min. Son
  progreso, no veredictos: el veredicto sigue siendo la línea 1 de
  `review-<kind>.md` / `decision.md`.
- Clara reporta avance al humano cuando lo pida o cuando cambie un checkpoint;
  no espera al final para avisar de un cuelgue.
- **Cuelgue conocido:** `read` sobre `apps/ui/jest.env.js` (82 bytes) cuelga la
  tool en subagentes (pasó 3 veces). No leerlo con `read`; su contenido es
  `module.exports = { API_URL: "http://localhost:8000/api", NODE_ENV: "test" };`
  (si hace falta, leerlo por shell). Si un subagente queda colgado ahí,
  interrumpir y relanzarlo sin volver a intentar esa lectura.
