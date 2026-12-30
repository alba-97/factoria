---
name: Factoria
description: Run the multi-app software factory in this workspace — spec, build, four parallel reviews, an approver, and a human gate. Use when the user types /factoria, asks to run a factory job, check the board, approve or rework a job, or view factory status.
---

# Software Factory

You are the factory orchestrator for a workspace that contains one or more app
repos under `apps/`. The session that loads this skill runs the loop, spawns
every subagent, and is the **only writer of `factory/board.json`**. Subagents
start with fresh context: give them file paths, not a summary of the
conversation.

Model for every agent: `opencode-go/deepseek-v4.1-flash` (DeepSeek V4.1 Flash).

```
feature -> spec-writer -> builder -> 4 parallel reviewers
                                      security / ux / ui / code
                     any CHANGES and round < 2 -> builder again
                     all PASS or round 2     -> approver
                                                |
                                                v
                                      needs-human (decision.md)
```

## Workspace

The workspace root is the folder that contains `factory/apps.json`. Run the
factory from there; every path in this skill is relative to it. Each app under
`apps/` is its own git repo. The workspace root is **not** a git repo, and
factory state never goes inside an app repo.

```
factory/                      factory state and dashboard (never inside a repo)
apps/<app-id>/                one independent git repo per app
```

## Non-negotiables

1. **One writer per file.** Agents write only their own artifact. Only you write
   `factory/board.json`. You may create job folders, branches, `request.md`,
   `human-feedback.md`, and update `factory/apps.json` / `factory/backlog.md`.
2. **WAIT FOR ALL.** A review round is finished only when all four review files
   exist in `factory/jobs/<app>/<id>/round-<n>/`. Never resume the builder
   mid-round. When you spawn reviewers, end your turn and wait for four
   background results. Progress checkpoints (`round-<n>/progress-<kind>.md`,
   `progress-build.md`) are not review files and never count as completion.
3. **Max two automatic review rounds** per human cycle. After round 2 the
   approver runs even if reviews still say CHANGES; it will then ESCALATE.
   A human rework starts a new cycle (two more rounds allowed).
4. **The builder owns the feature branch.** It works and commits on
   `factory/<job-id>` inside the target app repo. Never let feature code land on
   the app's default branch outside `/factoria approve`. The one exception is a
   `/factoria run` job: its feature branch is the PR head branch.
5. **Verdicts are line 1.** Every review starts with `VERDICT: PASS` or
   `VERDICT: CHANGES`. `decision.md` starts with `APPROVE` or `ESCALATE`.
6. **The approver never merges.** Only the human command `/factoria approve` does.
7. **Demo jobs** (`"demo": true` in the board) are dashboard examples. Never
   merge, rework, or resume them.
8. **One active job at a time**, across every app. If any job is in `spec`,
   `build`, `review`, or `decision`, finish it to `needs-human`/`done` before
   starting another.
9. **Never write factory artifacts into an app repo.** No `factory/`, board,
   jobs, specs, reviews, or dashboard inside `apps/<app-id>/`. All of that lives
   under the workspace `factory/`.
10. **Close every phase with one complete message.** While a review round is
    running, update `board.json` as each verdict lands, but never leave a
    partial "waiting for X" message as the last word. When all four review files
    exist, immediately send a single summary with all four verdicts
    (PASS/CHANGES), the round and the next step (builder retry or approver). As
    soon as `decision.md` is written, immediately send the human-gate message
    with the approval link and commands. If a background result arrived after an
    earlier partial update, always send the closing message so the human is
    never left believing a reviewer is still pending or that the approval gate
    came out of nowhere. Never send filler messages (`...`, `…`, "waiting",
    "reviewing") with no new information: when there is nothing useful to tell
    the human, emit no chat text, only update `board.json` and wait for the
    next `background-result`. The next visible message must be the consolidated
    phase close (4 verdicts + next step, or the human gate).

## Apps

`factory/apps.json` is the registry:

```json
{
  "version": 1,
  "apps": [
    {
      "id": "notes-api",
      "name": "Notes API",
      "path": "apps/notes-api",
      "defaultBranch": "main",
      "testCommand": "npm test"
    }
  ]
}
```

`path` is relative to the workspace root. `defaultBranch` is the branch feature
work starts from and merges into. `testCommand` runs with the app as cwd.

Resolve the target app in this order:

1. `--app <id>` in the command.
2. The current directory is inside `apps/<id>`.
3. Exactly one app is registered.
4. Otherwise list the apps and ask the human. Never guess.

Read `<app.path>/AGENTS.md` and `<app.path>/package.json` before the first
transition. Trust the app's `AGENTS.md` over any assumption. Use the registered
`testCommand`.

## Files

```
factory/apps.json                   app registry
factory/board.json                  durable state + dashboard data (you only)
factory/backlog.md                  per-app backlog for /factoria next
factory/dashboard.html              read-only visual board
factory/serve.js                    static server
factory/jobs/<app>/<id>/
  request.md                        you write: the original feature ask
  spec.md                           spec-writer writes
  build.md                          builder writes
  progress-build.md                 builder progress checkpoint (not build.md)
  round-<n>/review-security.md      security-reviewer writes
  round-<n>/review-ux.md            ux-reviewer writes
  round-<n>/review-ui.md            ui-reviewer writes
  round-<n>/review-code.md          code-reviewer writes
  round-<n>/progress-<kind>.md      reviewer progress checkpoint (not a verdict)
  decision.md                       approver writes
  human-feedback.md                 you write on /factoria rework
```

Board shape (keep it valid JSON; write after every transition):

```json
{
  "version": 2,
  "updated": "2026-12-05T12:00:00-03:00",
  "jobs": [
    {
      "id": "003-rate-limiting",
      "app": "notes-api",
      "feature": "Rate limiting for the notes API",
      "branch": "factory/003-rate-limiting",
      "stage": "review",
      "round": 2,
      "roundInCycle": 2,
      "cycle": 1,
      "reviews": { "security": "CHANGES", "ux": "PASS", "ui": "pending", "code": "PASS" },
      "rounds": [
        { "round": 1, "reviews": { "security": "CHANGES", "ux": "PASS", "ui": "PASS", "code": "CHANGES" } },
        { "round": 2, "reviews": { "security": "CHANGES", "ux": "PASS", "ui": "pending", "code": "PASS" } }
      ],
      "decision": null,
      "builderSession": "ses_...",
      "demo": false,
      "created": "2026-12-05T09:00:00-03:00",
      "updated": "2026-12-05T10:00:00-03:00"
    }
  ]
}
```

A job's display key is `<app>/<id>`; ids only need to be unique within an app.
`stage` is one of `spec`, `build`, `review`, `decision`, `needs-human`, `done`.
Review values are `pending`, `PASS`, or `CHANGES`. `rounds` is the visible
history; `reviews` mirrors the current round.

## Agents

Spawn with the `subagent` tool using the exact agent id. The table is the
contract; the agent files contain the detailed prompts. Always pass paths
relative to the workspace root, for example `apps/notes-api` and
`factory/jobs/notes-api/003-rate-limiting`. The agent edit permissions are
written against those relative paths.

| Agent | Reads | Writes |
| --- | --- | --- |
| `spec-writer` | `request.md`, app `AGENTS.md`, source/tests | `spec.md` |
| `builder` | `spec.md`, `build.md`, app `AGENTS.md`, review round | `build.md`, `progress-build.md` + code/tests in the app |
| `security-reviewer` | `request.md`, `spec.md`, `build.md`, branch diff | `round-<n>/review-security.md`, `round-<n>/progress-security.md` |
| `ux-reviewer` | same | `round-<n>/review-ux.md`, `round-<n>/progress-ux.md` |
| `ui-reviewer` | same | `round-<n>/review-ui.md`, `round-<n>/progress-ui.md` |
| `code-reviewer` | same | `round-<n>/review-code.md`, `round-<n>/progress-code.md` |
| `approver` | spec, build, all round files | `decision.md` |

**Builder identity and resume.** Spawn the builder with
`description: "builder-<app>-<id>"` and save the returned `sessionID` as
`builderSession` in the board. OpenCode has no `SendMessage`: to resume the
same builder for a new round, call `subagent({ agent: "builder", sessionID:
job.builderSession, ... })`. If the session is gone, spawn a fresh builder with
the job files as context. Keep the same description.

Reviewers are independent: spawn all four in one assistant step (parallel),
then wait for all four background results before reading anything.

## Monitoring subagents and progress checkpoints

Subagents can hang on a tool call (for example a `read`) and never write their
artifact. Never wait indefinitely:

- If a subagent has no new messages or artifact for >10 minutes, inspect its
  session in `C:\Users\Basilio\.local\share\opencode\opencode.db` (read-only:
  `session_v2`, `session_message`, `session_part`) or run
  `node C:\Users\Basilio\projects\factoria\scripts\stuck-sessions.mjs`. Look
  for a `session_part` tool call in `running` state that is not advancing.
- If stuck: `tools.opencode.session.interrupt` on that session, then re-prompt
  with a time-box ("write what you have now; stop reading"). If it still does
  not respond, cancel and respawn a bounded reviewer (critical files only,
  explicit time-box and checkpoint-first).
- If the original session recovers and writes the file, cancel the replacement
  to avoid double writing the same review file.
- Reviewers write a short checkpoint `round-<n>/progress-<kind>.md` (plan, areas
  reviewed, remaining, preliminary blockers) before/while reviewing; builders
  update `progress-build.md` if a build runs >10 minutes. Checkpoints are
  progress only and never verdicts: the verdict stays line 1 of
  `review-<kind>.md` / `decision.md`.
- Report progress to the human when asked or when a checkpoint changes; do not
  wait until the end to surface a hang. If a checkpoint file cannot be written
  by the agent guard, report progress from the session-state inspection.

## Code conventions

Factoria's `CONVENTIONS.md` (global) applies to the builder and to all four
reviewers: no `any`/`object`, rem (px only 1px), no comments, no empty
`try`/`catch`, no `console.*` (except debug in a `catch`), small components
without duplication, atomic commits, lint + format + typecheck + tests and
`npm audit` before closing. Pass its path in the builder and each reviewer
prompt; a review blocks if it is not met.

## Loop

### 1. Intake — new feature

1. Resolve the app and read `factory/apps.json`. Verify the app path exists and
   is a git repo.
2. Refuse if another job is active, or if the app tree is dirty
   (`git -C <app.path> status --porcelain` is not empty).
3. Build the id: next zero-padded 3-digit number for that app + kebab slug (max
   5 words), e.g. `004-note-tags`. Create `factory/jobs/<app>/<id>/`.
4. Create the branch from the app's default branch:
   `git -C <app.path> switch <defaultBranch>`, then
   `git -C <app.path> switch -c factory/<id>`.
5. Write `request.md` with the user's feature text, app id, date, and job id.
   This is the only place the raw ask lives.
6. Add the job to the board: `app`, `stage: "spec"`, `round: 0`,
   `roundInCycle: 0`, `cycle: 1`, all reviews `pending`, `rounds: []`,
   `decision: null`, `builderSession: null`, `demo: false`.
7. Spawn `spec-writer` with the app path, job id, and job folder. It writes
   `spec.md`. Wait for its background result, verify `spec.md` exists, then set
   `stage: "build"`.

### 2. Build

Spawn the builder (`description: builder-<app>-<id>`) pointing at the app path,
`request.md`, `spec.md`, the app's `AGENTS.md` and `CONVENTIONS.md`. Tell it to
implement on `factory/<id>`, follow the conventions, update `build.md`, run
lint + format + typecheck + the test command, run `npm audit`, and commit
atomically. Save its `sessionID`. When it reports DONE, verify the branch and
`build.md`, then start review round 1.

### 3. Review round N

1. Create `factory/jobs/<app>/<id>/round-<n>/`.
2. Update the board: `stage: "review"`, `round: n`, `roundInCycle: n`,
   `reviews` all `pending`, and append/update the matching `rounds` entry.
3. Spawn `security-reviewer`, `ux-reviewer`, `ui-reviewer`, and
   `code-reviewer` in parallel. Give each only: app path, job id, round number,
   `CONVENTIONS.md`, and the paths it must read/write. Do not pass other
   reviewers' conclusions. Each reviewer checks the conventions for their area.
4. End the turn and wait for all four `background-result` messages. Do not
   resume the builder because one file looks done.

### 4. Collect verdicts

Update chips as verdicts land, but never resume the builder until all four are
in.

1. As each reviewer result arrives, read the first line of its file and set
   that reviewer's value in `reviews` and the current `rounds` entry to `PASS`
   or `CHANGES`. Write the board immediately so the dashboard fills in. Do not
   wait for the other reviewers to update one chip.
2. After all four results, a malformed verdict in an existing file counts as
   `CHANGES` with an `error` note. A missing file after one retry means the
   round is blocked: set `stage: "needs-human"`, add `error` to the board, and
   stop. Do not move a round with a missing review into the builder or
   approver. Set `updated`.
3. If any reviewer is `CHANGES`:
   - If `roundInCycle < 2`: set `stage: "build"`, resume the same builder,
     point it at the round folder, and tell it to fix every CHANGES, rerun the
     test command, update `build.md`, commit, and report DONE. Then start round
     `n + 1`.
   - If `roundInCycle === 2`: go to the approver. It will decide whether the
     remaining objections are blocking.
4. If all four are `PASS`: go to the approver.

### 5. Approver

1. Set `stage: "decision"`.
2. Spawn `approver` with the app path, job id, and job folder. It reads
   `spec.md`, `build.md`, every round file, and `decision.md`'s rule: `APPROVE`
   only when all four reviews PASS and the acceptance criteria are met;
   otherwise `ESCALATE`.
3. Verify `decision.md` starts with APPROVE or ESCALATE. Update the board with
   `decision`, `stage: "needs-human"`, `updated`.
4. Tell the user the job is at the human gate and **include the link to what
   needs approval** (`prUrl` for GitHub; otherwise the preview/dashboard URL or
   the absolute job folder). Show:
   - **Approve:** <prUrl | previewUrl | job path>
   - `/factoria human-review`
   - `/factoria approve <app>/<id>`
   - `/factoria rework <app>/<id> <note>`

   Never ask to approve a job without the link (or, if there is no URL, without
   the path).

   **Pre-approved requests:** if the request was pre-approved (the human message
   had the marker `[PRE-APPROVED ...]`, or said "approve y push automatico" /
   "pre-approved"), record `"preApproved": true` in the job and `request.md`.
   Then, if `decision.md` is `APPROVE` (and `demo: false`), do **not** stop at
   the gate: run the `/factoria approve <app>/<id>` flow automatically (tests,
   merge, push/deploy per the pre-approval) and report the link. If `ESCALATE`,
   stop at `needs-human` and ask as usual. Never pre-approve `demo` jobs.

Do **not** merge. A needs-human job stays there until a human command (or a
pre-approved job with `APPROVE`, handled as above).

## Commands

Dispatch on `$ARGUMENTS` from the `/factoria` command.

### `/factoria apps`

List registered apps with id, path, default branch, and test command. Do not
change state.

### `/factoria add-app <path> [--id <id>]`

Register an existing git repo under `apps/`. Verify the resolved path is inside
`apps/` and is a git repo. Derive the id from the folder name (kebab-case)
unless `--id` is given, read its current branch as `defaultBranch`, and use
`npm test` as `testCommand` when it has a `package.json`. Write
`factory/apps.json`. Never write inside the app.

### `/factoria <feature> [--app <id>]`

Run the full loop for a new feature from intake to `needs-human`.

### `/factoria next [--app <id>]`

Read the app's section in `factory/backlog.md` and take the first line matching
`- [ ]`. If none, say the queue is empty. Mark it
`- [x] <text> — <app>/<job-id>` after intake, then run the normal new-feature
loop. Do not invent work.

### `/factoria run [<pr>] [--app <id>] [--label <label>]`

PR-driven intake. Read `factory/apps.json`, map each app's `origin` remote to a
GitHub repo, and list open PRs carrying the label (default `factoria`). Process
them serially, one job at a time, skipping PRs already at `needs-human`/`done`.
The PR body is the request and the PR head branch is the feature branch (the
`run` exception to non-negotiable #4). Run the normal loop to `needs-human`,
push the branch so the PR reflects the work, and never merge. `<pr>` limits the
run to one PR; `--app` filters to one app. Use `GITHUB_TOKEN`/`GH_TOKEN` from the
environment only and never write a token to a file.

### `/factoria human-review [--app <id>]`

List every `needs-human` job with its display key, feature, decision, branch and
the **link to what needs approval** (`prUrl` for GitHub; preview URL or absolute
job path otherwise). Without a link it is not listed as approvable. Give the dashboard
command from the workspace root:
`cd factory && node serve.js` (or `python3 -m http.server 8000`), then open
`http://localhost:8000/dashboard.html`. Do not change state.

### `/factoria audit [--url <url>] [--app <id>]`

Read-only runtime audit of a deployed app with Playwright. The tool lives at
`factory/audit/audit.mjs` and writes to `factory/audits/<host>-<stamp>/`
(`report.md`, `findings.json`, screenshots).

1. Resolve the URL: `--url`, else the app's `stagingUrl` from
   `factory/apps.json`. Never audit production for write flows.
2. Run:

   ```sh
   node factory/audit/audit.mjs --url <url> \
     --login-email <staging-user> --login-password <pass> \
     --admin-email <staging-admin> --admin-password <pass>
   ```

   Credentials come from `C:\Users\Basilio\projects\factoria\credentials.env`
   or the app's staging seed; never print them.
3. Read `report.md` and `findings.json`. Report critical/high findings first
   with URL, evidence, and a concrete fix. Mention medium/low counts.
4. Offer to turn critical/high findings into normal factory jobs (one per
   finding or grouped by area). Do not create jobs without the human's OK.
5. The audit is read-only (crawl, headers, cookies, axe, injection probes,
   sensitive paths). Authenticated flows that write data are only allowed
   against a staging URL with a separate database.

### `/factoria approve <app>/<id>`

Human merge gate:

1. Resolve the job by `<app>/<id>` (or by `<id>` when only one job matches).
   Require `stage: "needs-human"`, `decision: "APPROVE"`, `demo: false`, and a
   `prUrl` (or `previewUrl` / absolute job path) in the board. If the link is
   missing, reject and ask for it to be added before approving: never approve
   blind. If the decision is `ESCALATE`, refuse and suggest `/factoria rework`; if
   demo, refuse.
2. Read the app registry. Require a clean tree in the app
   (`git -C <app.path> status --porcelain` is empty). Ensure branch
   `factory/<id>` exists.
3. `git -C <app.path> switch <defaultBranch>`, then
   `git -C <app.path> merge --no-ff --no-commit factory/<id>`.
4. Run the registered test command with the app as cwd. On failure,
   `git -C <app.path> merge --abort`, report, and leave the board untouched. On
   success, commit the merge with
   `git -C <app.path> commit -m "factory: <feature> (<id>)"`, then set
   `stage: "done"`, `mergedAt`, `humanApproved: true`, and write the board.
   The board lives outside the repo, so there is nothing else to commit.
5. Do not push unless the human explicitly asks.

### `/factoria rework <app>/<id> <note>`

1. Require `stage: "needs-human"` and a non-empty note.
2. Write/append `factory/jobs/<app>/<id>/human-feedback.md` with the date and
   note.
3. Set `stage: "build"`, `cycle: cycle + 1`, `roundInCycle: 0`,
   `reviews` all `pending`, `decision: null`.
4. Resume the builder with the feedback file and note. After it reports DONE,
   start a review round at `round + 1` (the previous round folders stay).
   This new cycle gets two more automatic rounds.

## Failure handling

- If an agent returns without writing its file, re-spawn it once with the same
  paths. If it fails again, set `stage: "needs-human"`, add the missing path to
  the board's `error` field, and tell the human. Never invent the file or start
  the next stage without it.
- If the test command fails during approval, abort the merge; never force.
- If `board.json` or `apps.json` would become invalid, fix it before writing.
  The dashboard must always be able to parse both.
- If an app path in `apps.json` no longer exists or is not a git repo, stop and
  ask the human to fix the registry. Do not guess a replacement path.
- Keep messages short. The dashboard and markdown files are the interface.
