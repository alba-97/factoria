# Factory / MobileGear — restauración y migración

| | |
|---|---|
| Launcher (Docker) | `C:\Users\Basilio\projects\factoria` |
| Workspace nativo | `C:\Users\Basilio\projects\mobilegear` |
| Backup de origen | `C:\Users\Basilio\projects\factory-backup-2026-12-06` |

## Estado

| Paso | Estado |
|---|---|
| Windows 10 21H2 → 22H2 | LISTO (19045.6456) |
| WSL2 | LISTO (3.0.5, kernel 6.18.58.1) |
| Docker Desktop | LISTO (engine 29.10.1, compose v5.8.1) |
| Contenedor + dashboard | LISTO en su momento (HTTP 200, 5/5 tests) |
| Export `/workspace` → `projects\mobilegear` | LISTO (2 exports, último a las 01:49) |
| Docker detenido | LISTO: contenedor y red removidos; volúmenes `software-factory-*` intactos |
| Credenciales unificadas | LISTO: `mobilegear\factory\secrets\credentials.env` |
| Git para Windows | PENDIENTE |
| `npm ci` + tests nativos en mobilegear | PENDIENTE |
| Retomar job 006 (MongoDB) | PENDIENTE |

## Workspace nativo

`C:\Users\Basilio\projects\mobilegear` contiene la estructura de factory:

```
apps/mobilegear     rama factory/006-mongodb-migration, .git, .env generado
apps/notes-api
factory/            board.json (9 jobs), jobs/, tickets/, scripts/, secrets/
.opencode/
inbox/
README.md
```

`node_modules` no se copió (binarios Linux). Se reinstalan con `npm ci` usando
Node del host.

## Credenciales

Un solo archivo transversal (para todos los proyectos):
`C:\Users\Basilio\projects\factoria\credentials.env`
— Atlas Admin API (`ATLAS_PUBLIC_KEY`/`ATLAS_PRIVATE_KEY`) y `GITHUB_TOKEN`.

Los secretos de runtime de cada app van en su `.env`
(`mobilegear\apps\mobilegear\.env` tiene `MONGODB_URI`/`MONGODB_DB`).

`factoria\AGENTS.md` está registrado en `~/.config/opencode/opencode.json` como
`instructions`, así que los agentes saben dónde buscar las credenciales sin
inyectar los valores.

Atlas exige API Access List: agregar `138.122.156.201` y dar rol suficiente a la
clave (Organization Owner o Project Owner).

## Retomar 006 sin Docker

```powershell
cd C:\Users\Basilio\projects\mobilegear
cd apps\mobilegear
npm ci
npm run test:unit
```

Después abrir OpenCode en `C:\Users\Basilio\projects\mobilegear` y continuar el
job 006 (el builder del sandbox quedó interrumpido; se retoma con un builder
nuevo usando `factory/jobs/mobilegear/006-mongodb-migration/spec.md`).

## Deploy (Netlify)

| | |
|---|---|
| Sitio | `mobilegear-app` → https://mobilegear-app.netlify.app |
| Repo | `alba-97/mobilegear`, branch `main` |
| Build | `npm run build` / publish `.next` |
| Runtime | `@netlify/plugin-nextjs` declarado en `netlify.toml` |
| Env | `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `PAYMENTS_PROVIDER=mock`, `CYPRESS_INSTALL_BINARY=0` |
| Atlas | DB `mobilegear`: 36 productos, 6 órdenes, 2 usuarios (seed) |
| Admin | `admin@test.com` — password en `credentials.env` (`MOBILEGEAR_ADMIN_PASSWORD`) |

PRs mergeados: #2 #4 #6 #8 #10 (integración), #11 (006 MongoDB), #12 (output
condicional para Netlify), #13 (plugin Next).

El sitio actual `mobilegear` (`mobilegear.netlify.app`) sigue apuntando a
`mobile-gear/ui` (front-only); no tocar.

## Staging + audit

| | |
|---|---|
| Sitio staging | `mobilegear-staging` → https://mobilegear-staging.netlify.app |
| Rama | `staging` (deploy propio; mergear `main` cuando haya cambios) |
| DB | `mobilegear_staging` (usuario Atlas `mobilegear_staging`, readWrite solo esa DB) |
| Seed | 36 productos, 6 órdenes, 2 usuarios |
| Credenciales | `credentials.env`: `MOBILEGEAR_STAGING_*` + `MOBILEGEAR_STAGING_MONGODB_URI` |

Audit runtime con Playwright:

```powershell
cd C:\Users\Basilio\projects\mobilegear
node factory\audit\audit.mjs --url https://mobilegear-staging.netlify.app
```

Lee credenciales de `factoria\credentials.env`, escribe
`factory/audits/<host>-<timestamp>/` (`report.md`, `findings.json`,
screenshots) y es read-only. También disponible como `/factory audit`.

Último resultado: 0 critical, 7 high, 4 medium (cookie sin `Secure`, axe de
contraste/labels/carousel/selects, headers CSP/Referrer/clickjacking y overflow
mobile del header).

## Notas

- El bridge de portapapeles (`clipboard-bridge.ps1`) era un workaround del
  contenedor. En Windows nativo OpenCode lee el portapapeles del host: pegar
  imágenes debería funcionar directo.
- Volúmenes Docker conservados: `software-factory-workspace`,
  `software-factory-opencode`, `software-factory-config`.
- Backups: `factoria\factory-workspace-backup.tgz` y
  `mobilegear\factory-workspace-export.tgz`.
- Los logs de instalación quedaron en `factoria\setup\*.log`.
