# Factoria Discord bridge

Bot de Discord que habla con el **servicio local de OpenCode**
(`http://127.0.0.1:<puerto>`) y mantiene **una sesión por canal**. Cada canal de
la categoría **Projects** es un workspace de factoria:

- Cualquier canal de **Projects** sin carpeta se inicializa como workspace
  (`factory/apps.json`, `board.json`, `backlog.md`, dashboard) y se mapea a
  `<projectsRoot>/<canal>`. El script manual es
  `..\scripts\init-workspace.ps1`.
- `#factoria` → este root (Clara).
- `#general` → Dan; `#aws` → Rengoku; `#namecheap` → Namecheap.

El modelo corre en la nube (OpenCode Go), pero **el runtime y las herramientas son
locales**: la PC tiene que estar prendida con el servicio de OpenCode y este bot
corriendo.

## Requisitos

- Node 26 (el del host).
- OpenCode service activo: `opencode service status`.
- La app de Discord con **Message Content Intent** y permiso para crear canales.

## 1. Crear la app de Discord

1. https://discord.com/developers/applications → **New Application**.
2. **Bot** → **Reset Token** → copiá el token.
3. En **Bot → Privileged Gateway Intents**, activá **Message Content Intent**.
4. **OAuth2 → URL Generator**:
   - Scopes: `bot`, `applications.commands`.
   - Permissions: View Channels, Send Messages, Read Message History, Attach
     Files, Manage Channels, Manage Webhooks, Use Application Commands.
   - Invitá el bot al server.

## 2. Configurar

Token en el archivo central de credenciales:

```text
C:\Users\Basilio\projects\factoria\credentials.env
DISCORD_BOT_TOKEN=...
```

Config del bot:

```powershell
cd C:\Users\Basilio\projects\factoria\discord-bot
Copy-Item config.example.json config.json
```

Editá `config.json`:

- `guildId`: opcional si el bot está en un solo server.
- `ownerIds`: opcional; si está vacío usa el dueño del server.
- `projects[].channel` / `directory`: un canal por proyecto.
- `general[]`: canales generales y el agente que los atiende.
- `autoCreate`: crea categorías/canales si faltan.
- `registerSlashCommands`: registra `/oc` y `/factory`.
- `mentionReplies`: menciona al owner en cada respuesta.
- `projectsRoot`: carpeta donde viven los proyectos.
- `autoInitProjects`: inicializa workspaces nuevos automáticamente.

## 3. Correr

```powershell
cd C:\Users\Basilio\projects\factoria\discord-bot
npm install
node bot.mjs
```

O doble clic en `start-bot.bat`. Dejalo corriendo mientras usás Discord.

## Uso

En un canal de proyecto:

```text
/factory apps
/factory next --app <app-id>
Necesito que revises el estado del job 007
```

Mensajes sin barra también van al agente del canal. Comandos del bot:

- `!new` — nueva sesión para ese canal.
- `!stop` — interrumpe el turno.
- `!status` — sesión actual.
- `!debug [N]` — últimas N líneas (thinking, tools, subagentes).
- `!id` — guild/canal/usuario (para configurar).
- `!help` — ayuda.

## Seguridad y límites

- El bot es **owner-only**: solo los IDs configurados pueden usarlo.
- Tiene los mismos permisos que un agente local (archivos, shell, git, MCP,
  Playwright). El token de Discord es una credencial: no lo commitees.
- Adjuntos de Discord todavía no se suben a OpenCode (v1). Pegá el path.
- Preguntas/permisos interactivos se traducen a mensajes con opciones numeradas.
- Si la PC se apaga o se suspende, el bot deja de responder.
