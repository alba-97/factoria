# Playwright for factoria

**Always visible** and **persistent** browser for agents that cannot solve a
task through an API. Examples: AWS/Outlook account setup, Namecheap DNS or
domains, and the Netlify fallback when the token or zone is not enough.

## Hard rule

- `headless: false` always, unless explicitly requested by the human.
- Single profile: `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`.
- Extensions: **Bitwarden** + **uBlock Origin Lite**, loaded from
  `C:\Users\Basilio\projects\resumixed\.opencode\playwright-mcp\extensions`.
- Do not create new profiles. If the profile does not exist, it is created with
  the extensions; if you cannot load them, stop and ask.
- When a script ends, do not close the window: the process stays detached or the
  profile stays on disk.
- Never print credentials, `.env` values or passwords.
- **Bitwarden login:** the profile keeps the Bitwarden session. For login pages
  of sites the human asked you to operate, use Bitwarden inline autofill when
  unlocked: focus the username field, then real-mouse-click the matching inline
  item (it lives in a closed shadow-root iframe, so Playwright selectors cannot
  reach it; use screen coordinates from a screenshot). Verify fields by non-empty
  length only, never print values, and never touch sign-up forms. If Bitwarden
  is locked or a 2FA email code is requested, ask the human to unlock/enter it
  in the visible window.

## Variables

| Variable | Default |
| --- | --- |
| `PW_PROFILE_DIR` | `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome` |
| `PW_EXTENSIONS_DIR` | `...\resumixed\.opencode\playwright-mcp\extensions` |
| `PW_CTL_PORT` | `9223` (HTTP control API) |
| `PW_CDP_PORT` | `9222` (CDP for `ensureBrowser`) |
| `START_URL` | `about:blank` |

## HTTP control

```powershell
cd C:\Users\Basilio\projects\factoria\playwright
npm install
node browser-control.mjs
```

Then, from another process:

```powershell
$body = @{ op = "goto"; url = "https://www.namecheap.com" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:9223 -Body $body
```

Operations: `status`, `pages`, `goto`, `shot`, `fill`, `click`, `press`, `text`,
`probe`, `eval`.

## From a script

```js
import { ensureBrowser } from "./lib/browser.mjs";

const { page } = await ensureBrowser({
  root: process.cwd(),
  url: "https://console.aws.amazon.com/",
});
await page.screenshot({ path: "state/shots/aws.png" });
```

`ensureBrowser` launches Chromium with the profile and extensions if it is not
running, and connects over CDP. The window survives the script.

## Legacy profiles

`projects/aws/state/pw-profile-aws` and
`projects/namecheap/state/pw-profile-namecheap` are historical profiles with
already-open sessions. New flows use `pw-li-chrome`; if an agent needs the
historical profile, it says so explicitly and never creates a new one.
