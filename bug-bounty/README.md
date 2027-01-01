# Bug bounty toolkit

Factoria's bug-bounty agents, skills and commands are adapted from
**[Agentic-Bug-Hunter](https://github.com/awarexone/Agentic-Bug-Hunter)** by
AwareXone (formerly published as `shuvonsec/claude-bug-bounty`), MIT licensed:
see [`LICENSE`](./LICENSE) for the original copyright notice.

- Original repo: https://github.com/awarexone/Agentic-Bug-Hunter
- CLI / engine: `pip install agentic-bug-hunter` (`bughunter` command)

## Where the pieces live

| Piece | Location |
| --- | --- |
| Agents | `agents/` |
| Skills | `skills/` |
| Commands | `commands/` |
| Auditor | `agents/auditor.md` (Factoria's own agent, uses the skills above) |

Included agents: `autopilot`, `chain-builder`, `recon-agent`, `recon-ranker`,
`report-writer`, `validator`, `web3-auditor`.
Included skills: `bb-methodology`, `bug-bounty`, `report-writing`,
`security-arsenal` (plus `METHODOLOGY_CHEATSHEET.md` and `REFERENCES.md`),
`triage-validation`, `web2-recon`, `web2-vuln-classes`, `web3-audit`.
Included commands: `autopilot`, `chain`, `hunt`, `intel`, `recon`, `remember`,
`report`, `scope`, `surface`, `triage`, `validate`, `web3-audit`.

Sections that mention `bughunter/tools/*` scripts refer to the upstream engine:
use the equivalent CLI tool (subfinder, httpx, nuclei, katana, ffuf, ...) or the
manual steps when the script is not available.

## Rules of the road

Use only on programs you are authorized to test, follow each program's scope
and out-of-scope list, and never submit a report without human approval. The
upstream 7 rules apply: read full scope first, real bugs only, kill weak
findings fast, never go out of scope, 5-minute rule, validate before report,
impact first.
