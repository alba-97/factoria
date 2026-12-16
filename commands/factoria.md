---
description: Run the multi-app software factory (new feature, next backlog item, labeled PRs, apps, approve, rework, audit, or human review)
model: opencode-go/deepseek-v4.1-flash
---

Load the `factoria` skill with the skill tool, then follow it exactly, plus the
`factoria run` extension at the bottom of this command.

User arguments: $ARGUMENTS

Dispatch:

- empty or `help` — print the commands below and stop.
- `apps` — list registered apps from `factory/apps.json`.
- `add-app <path> [--id <id>]` — register an existing git repo.
- `next [--app <id>]` — take the first unchecked backlog item for that app.
- `run [<pr>] [--app <id>] [--label <label>]` — implement the open PRs carrying
  the label (default `factoria`), one at a time. `<pr>` limits it to one PR.
- `human-review [--app <id>]` — list `needs-human` jobs and the dashboard command.
- `audit [--url <url>] [--app <id>]` — Playwright sweep of the deployed app
  (defaults to the app's `stagingUrl`); writes `factory/audits/...`.
- `approve <app>/<id>` — merge a human-approved job and run the app tests.
- `rework <app>/<id> <note>` — write the note and resume that job's builder.
- anything else — treat it as a new feature (`--app <id>` optional when only one
  app is registered) and run the full loop.

Do not skip the spec, the four parallel reviews, WAIT FOR ALL, or the approver.

## `factoria run` extension (PR-driven intake)

`/factoria run` turns open PRs labeled `factoria` into factory jobs and implements
them. It is the same loop as a new feature, with the PR body as the request and
the PR head branch as the feature branch.

1. Read `factory/apps.json`; for each app run
   `git -C <app.path> remote get-url origin` and map `owner/repo` to the app id.
   Use `GITHUB_TOKEN`/`GH_TOKEN` from the environment only; never write a token
   to a file. If neither is set, try `gh auth token` when `gh` exists, otherwise
   ask the human to expose a token to the OpenCode process. `gh` may be absent;
   the REST API via `curl`/Node is fine.
2. List open PRs per registered repo and keep those whose labels include the
   label (`--label`, default `factoria`). With `<pr>` (accept `<app>/<pr>` or a
   bare number when unambiguous) keep only that PR. If none match, print the
   open PRs and the expected label, then stop.
3. Refuse to start while any job is in `spec`, `build`, `review`, or `decision`.
   Process matching PRs **serially**: run one to `needs-human`, then take the
   next. Skip a PR whose job is already `needs-human` or `done`.
4. For each PR:
   - Resolve the app from the PR's repo. If unregistered, stop and ask the human
     to register it; never guess.
   - Require a clean tree in the app.
   - Job id: the first `NNN-slug` token in the PR title, body or head branch;
     otherwise `pr-<number>-<slug>`. Skip if that id already exists for the app.
   - Create `factory/jobs/<app>/<id>/` and write `request.md` with the PR title,
     number, URL, head branch, label and body.
   - Check out the PR head branch and fast-forward it from origin. For `run`
     jobs the **PR head is the feature branch**: record it as `branch`, plus
     `pr` and `prHead` in the board. Do not create `factory/<id>`. This is the
     one explicit exception to non-negotiable #4; feature code still never lands
     on the default branch outside `/factoria approve`.
   - Run the normal loop: spec -> builder -> four parallel reviews -> fixes ->
     approver, with the usual two-round limit and WAIT FOR ALL.
5. At `needs-human`, push the job branch so the PR reflects the implementation.
   Keep the PR open. Update its body with the job summary and `build.md`, add a
   comment with the job path, and mark it ready for review (not draft) only when
   the approver says `APPROVE`. Never merge and never push to the default branch.
6. Report each processed PR with its job key, stage, decision and PR URL, plus
   skipped PRs and the reason.

`/factoria approve` merges `job.branch` for these jobs; since that is the PR head,
a GitHub merge and `/factoria approve` are equivalent.
