# Bug bounty toolkit

`bug-bounty/` is a copy of
**[Agentic-Bug-Hunter](https://github.com/awarexone/Agentic-Bug-Hunter)** by
AwareXone (formerly published as `shuvonsec/claude-bug-bounty`), MIT licensed:
see [`LICENSE`](./LICENSE) for the original copyright notice.

- Original repo: https://github.com/awarexone/Agentic-Bug-Hunter
- Upstream CLI / engine: `pip install agentic-bug-hunter` (`bughunter` command)

## Structure

```
bug-bounty/
  skills/            25 skills (bb-methodology, bug-bounty, web2-recon, web2-vuln-classes, ...)
  commands/          42 commands (/hunt, /recon, /scope, /triage, /validate, /report, ...)
  bughunter/
    agents/          9 agents (recon-agent, recon-ranker, validator, chain-builder, ...)
    tools/           engine scripts (hunt.py, recon_engine.sh, scope_checker.py, ...)
    memory/ mcp/ wordlists/
  rules/ docs/ web3/ hooks/ scripts/
  install.ps1  install-tools.ps1  uninstall.ps1    (Windows)
  install.sh   install_tools.sh   uninstall.sh     (upstream, Linux/macOS)
```

## Windows scripts

```powershell
.\install.ps1           # skills + commands + agents -> ~/.config/opencode
.\install-tools.ps1     # Python deps + Go tools (subfinder, httpx, nuclei, ...)
.\uninstall.ps1         # remove them from ~/.config/opencode
```

- `install.ps1` rewrites the agent frontmatter (upstream uses Claude Code
  `tools`/`model`) to OpenCode: `mode: subagent`,
  `model: opencode-go/deepseek-v4.1-flash#high` (`-Model` to override).
- Run the engine from this folder (`python bughunter\tools\...`): its state
  (`recon/`, `findings/`, `hunt-memory/`, `.private/`) lives here and is
  git-ignored by `.gitignore`.
- Without Python, the skills/commands still guide the manual steps with the
  external CLIs (subfinder, httpx, nuclei, katana, ffuf, ...).

## Rules of the road

Use only on programs you are authorized to test, follow each program's scope
and out-of-scope list, and never submit a report without human approval. The
upstream 7 rules apply: read full scope first, real bugs only, kill weak
findings fast, never go out of scope, 5-minute rule, validate before report,
impact first.
