# Factoria Discord bridge

Discord bot that talks to the **local OpenCode service**
(`http://127.0.0.1:<port>`) and keeps **one session per channel**. Every channel
in the **Projects** category is a factoria workspace:

- Any **Projects** channel without a folder is initialized as a workspace
  (`factory/apps.json`, `board.json`, `backlog.md`, dashboard) and mapped to
  `<projectsRoot>/<channel>`. The manual script is
  `..\scripts\init-workspace.ps1`.
- `#factoria` → this root (Clara).
- `#general` → Dan; `#aws` → Rengoku; `#namecheap` → Namecheap.

The model runs in the cloud (OpenCode Go), but **the runtime and tools are
local**: the PC must be on with the OpenCode service and this bot running.

## Requirements

- Node 26 (host version).
- OpenCode service active: `opencode service status`.
- Discord app with **Message Content Intent** and permission to create channels.

## 1. Create the Discord app

1. https://discord.com/developers/applications → **New Application**.
2. **Bot** → **Reset Token** → copy the token.
3. In **Bot → Privileged Gateway Intents**, enable **Message Content Intent**.
4. **OAuth2 → URL Generator**:
   - Scopes: `bot`, `applications.commands`.
   - Permissions: View Channels, Send Messages, Read Message History, Attach
     Files, Manage Channels, Manage Webhooks, Use Application Commands.
   - Invite the bot to the server.

## 2. Configure

Token in the central credentials file:

```text
C:\Users\Basilio\projects\factoria\credentials.env
DISCORD_BOT_TOKEN=...
```

Bot config:

```powershell
cd C:\Users\Basilio\projects\factoria\discord-bot
Copy-Item config.example.json config.json
```

Edit `config.json`:

- `guildId`: optional if the bot is in a single server.
- `ownerIds`: optional; if empty it uses the server owner.
- `projects[].channel` / `directory`: one channel per project.
- `jobs[]`: job-search channels and the agent that handles them.
- `general[]`: general channels and the agent that handles them.
- `autoCreate`: creates categories/channels if missing.
- `registerSlashCommands`: registers `/oc` and `/factoria`.
- `mentionReplies`: mentions the owner in every reply.
- `projectsRoot`: folder where projects live.
- `autoInitProjects`: initializes new workspaces automatically.

## 3. Run

```powershell
cd C:\Users\Basilio\projects\factoria\discord-bot
npm install
node bot.mjs
```

Or double-click `start-bot.bat`. Keep it running while you use Discord.

## Usage

In a project channel:

```text
/factoria apps
/factoria next --app <app-id>
Please review job 007 status
```

Messages without a slash also go to the channel agent. Bot commands:

- `!new` — new session for that channel.
- `!stop` — interrupt the current turn.
- `!status` — current session.
- `!debug [N]` — last N lines (thinking, tools, subagents).
- `!id` — guild/channel/user (for configuration).
- `!help` — help.

## Security and limits

- The bot is **owner-only**: only configured IDs can use it.
- It has the same permissions as a local agent (files, shell, git, MCP,
  Playwright). The Discord token is a credential: do not commit it.
- Discord attachments are saved to `<workspace>/inbox/discord/` and their local
  paths are appended to the prompt.
- Interactive questions/permissions are translated into numbered-option
  messages.
- If the PC shuts down or sleeps, the bot stops responding.
