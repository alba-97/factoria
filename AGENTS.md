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
