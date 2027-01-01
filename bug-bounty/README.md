# Bug bounty toolkit

Factoria's bug-bounty agents, skills and commands are adapted from
**[Agentic-Bug-Hunter](https://github.com/awarexone/Agentic-Bug-Hunter)** by
AwareXone (formerly published as `shuvonsec/claude-bug-bounty`), MIT licensed:
see [`LICENSE`](./LICENSE) for the original copyright notice.

- Upstream: https://github.com/awarexone/Agentic-Bug-Hunter
- Synced from: v6.0.1 (commit `82f4512`, 2026-11-12)
- Upstream CLI / engine: `pip install agentic-bug-hunter` (`bughunter` command)

## Where the pieces live

| Piece | Location | Started from upstream |
| --- | --- | --- |
| Agents | `agents/` | `bughunter/agents/*.md` |
| Skills | `skills/` | `skills/<name>/SKILL.md` |
| Commands | `commands/` | `commands/*.md` |
| Auditor | `agents/auditor.md` | Factoria's own agent (uses the skills above) |

Included agents: `autopilot`, `chain-builder`, `recon-agent`, `recon-ranker`,
`report-writer`, `validator`, `web3-auditor`.
Included skills: `bb-methodology`, `bug-bounty`, `report-writing`,
`security-arsenal` (plus `METHODOLOGY_CHEATSHEET.md` and `REFERENCES.md`),
`triage-validation`, `web2-recon`, `web2-vuln-classes`, `web3-audit`.
Included commands: `autopilot`, `chain`, `hunt`, `intel`, `recon`, `remember`,
`report`, `scope`, `surface`, `triage`, `validate`, `web3-audit`.

## How it relates to upstream

- The skills, the `autopilot` / `report-writer` agents and the `chain`,
  `report`, `triage`, `validate` commands were refreshed to the upstream v6.0.1
  text. The other files were already identical to upstream.
- `hunt`, `recon`, `scope`, `remember` and `autopilot` (command) keep the
  prompt-based flow: upstream v6 runs a Python engine (`python3
  bughunter/tools/*.py`) that is **not** bundled here and Python is not
  installed on this machine.
- Sections in the updated skills that mention `bughunter/tools/*` refer to that
  upstream engine; treat them as optional helpers and use the equivalent CLI
  tool (subfinder, httpx, nuclei, katana, ffuf, ...) or the manual steps.
- Not vendored: upstream `bughunter/` engine (tools, memory, mcp, wordlists),
  the additional skills/commands/agents added in v5-v6 (e.g. `cloud-pentest`,
  `graphql-audit`, `llm-redteam`, `mobile-pentest`, `token-auditor`,
  `credential-hunter`), hooks, MCP configs, tests, site and assets.

## Updating from upstream

```powershell
git clone --depth 1 https://github.com/awarexone/Agentic-Bug-Hunter $env:TEMP\abg
```

Then copy `skills/<name>/SKILL.md` over `skills/<name>/SKILL.md` and
`commands/<name>.md` over `commands/<name>.md`. For agents, keep the local
frontmatter (`description`, `mode: subagent`,
`model: opencode-go/deepseek-v4.1-flash#high`) and replace only the body.
Re-run `.\scripts\sync-config.ps1` to publish to `~/.config/opencode`.

## Rules of the road

Use only on programs you are authorized to test, follow each program's scope
and out-of-scope list, and never submit a report without human approval. The
upstream 7 rules apply: read full scope first, real bugs only, kill weak
findings fast, never go out of scope, 5-minute rule, validate before report,
impact first.
