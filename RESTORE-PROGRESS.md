# Factory / MobileGear — restoration and migration

| | |
|---|---|
| Launcher (Docker) | `C:\Users\Basilio\projects\factoria` |
| Native workspace | `C:\Users\Basilio\projects\mobilegear` |
| Source backup | `C:\Users\Basilio\projects\factory-backup-2026-12-06` |

## Status

| Step | Status |
|---|---|
| Windows 10 21H2 → 22H2 | DONE (19045.6456) |
| WSL2 | DONE (3.0.5, kernel 6.18.58.1) |
| Docker Desktop | DONE (engine 29.10.1, compose v5.8.1) |
| Container + dashboard | DONE at the time (HTTP 200, 5/5 tests) |
| Export `/workspace` → `projects\mobilegear` | DONE (2 exports, latest at 01:49) |
| Docker stopped | DONE: container and network removed; `software-factory-*` volumes intact |
| Unified credentials | DONE: `mobilegear\factory\secrets\credentials.env` |
| Git for Windows | PENDING |
| `npm ci` + native tests in mobilegear | PENDING |
| Resume job 006 (MongoDB) | PENDING |

## Native workspace

`C:\Users\Basilio\projects\mobilegear` contains the factory structure:

```
apps/mobilegear     branch factory/006-mongodb-migration, .git, generated .env
apps/notes-api
factory/            board.json (9 jobs), jobs/, tickets/, scripts/, secrets/
.opencode/
inbox/
README.md
```

`node_modules` was not copied (Linux binaries). Reinstall with `npm ci` using the
host Node.

## Credentials

A single cross-cutting file (for all projects):
`C:\Users\Basilio\projects\factoria\credentials.env`
— Atlas Admin API (`ATLAS_PUBLIC_KEY`/`ATLAS_PRIVATE_KEY`) and `GITHUB_TOKEN`.

Runtime secrets for each app go in its `.env`
(`mobilegear\apps\mobilegear\.env` has `MONGODB_URI`/`MONGODB_DB`).

`factoria\AGENTS.md` is registered in `~/.config/opencode/opencode.json` as
`instructions`, so agents know where to find credentials without injecting the
values.

Atlas requires an API Access List: add `138.122.156.201` and give the key a
sufficient role (Organization Owner or Project Owner).

## Resume 006 without Docker

```powershell
cd C:\Users\Basilio\projects\mobilegear
cd apps\mobilegear
npm ci
npm run test:unit
```

Then open OpenCode in `C:\Users\Basilio\projects\mobilegear` and continue job
006 (the sandbox builder was interrupted; resume with a new builder using
`factory/jobs/mobilegear/006-mongodb-migration/spec.md`).

## Deploy (Netlify)

| | |
|---|---|
| Site | `mobilegear-app` → https://mobilegear-app.netlify.app |
| Repo | `alba-97/mobilegear`, branch `main` |
| Build | `npm run build` / publish `.next` |
| Runtime | `@netlify/plugin-nextjs` declared in `netlify.toml` |
| Env | `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `PAYMENTS_PROVIDER=mock`, `CYPRESS_INSTALL_BINARY=0` |
| Atlas | DB `mobilegear`: 36 products, 6 orders, 2 users (seed) |
| Admin | `admin@test.com` — password in `credentials.env` (`MOBILEGEAR_ADMIN_PASSWORD`) |

Merged PRs: #2 #4 #6 #8 #10 (integration), #11 (006 MongoDB), #12 (conditional
output for Netlify), #13 (Next plugin).

The current `mobilegear` site (`mobilegear.netlify.app`) still points to
`mobile-gear/ui` (front-only); do not touch it.

## Staging + audit

| | |
|---|---|
| Staging site | `mobilegear-staging` → https://mobilegear-staging.netlify.app |
| Branch | `staging` (own deploy; merge `main` when there are changes) |
| DB | `mobilegear_staging` (Atlas user `mobilegear_staging`, readWrite only that DB) |
| Seed | 36 products, 6 orders, 2 users |
| Credentials | `credentials.env`: `MOBILEGEAR_STAGING_*` + `MOBILEGEAR_STAGING_MONGODB_URI` |

Runtime audit with Playwright:

```powershell
cd C:\Users\Basilio\projects\mobilegear
node factory\audit\audit.mjs --url https://mobilegear-staging.netlify.app
```

Reads credentials from `factoria\credentials.env`, writes
`factory/audits/<host>-<timestamp>/` (`report.md`, `findings.json`,
screenshots) and is read-only. Also available as `/factoria audit`.

Latest result: 0 critical, 7 high, 4 medium (cookie without `Secure`, axe
contrast/labels/carousel/selects, CSP/Referrer/clickjacking headers and mobile
header overflow).

## Notes

- The clipboard bridge (`clipboard-bridge.ps1`) was a workaround for the
  container. On native Windows OpenCode reads the host clipboard: pasting images
  should work directly.
- Docker volumes kept: `software-factory-workspace`,
  `software-factory-opencode`, `software-factory-config`.
- Backups: `factoria\factory-workspace-backup.tgz` and
  `mobilegear\factory-workspace-export.tgz`.
- Installation logs were left in `factoria\setup\*.log`.
