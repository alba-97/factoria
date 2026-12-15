# Credenciales transversales

Archivo: `C:\Users\Basilio\projects\factoria\credentials.env`

Contiene las credenciales que sirven para **todos** los proyectos:

| Clave | Uso |
|---|---|
| `ATLAS_PUBLIC_KEY` + `ATLAS_PRIVATE_KEY` | MongoDB Atlas Admin API (crear/modificar proyectos, clusters y bases). Autenticación digest. |
| `GITHUB_TOKEN` | PAT de GitHub para repos, PRs, issues y workflows. |
| `GITHUB_TOKEN_FACTORIA` | Token de la identidad `factoria` (machine user o GitHub App) para pushear/abrir PRs como factoria. |
| `NETLIFY_AUTH_TOKEN` | Personal access token de Netlify para crear/administrar sitios, deploys y variables de entorno. |

## Reglas para agentes

1. Cargar el archivo **solo** cuando la tarea requiera Atlas Admin API o GitHub.
2. Nunca imprimir ni copiar los valores en prompts, logs, commits, `board.json`,
   reviews, specs, `request.md` ni mensajes al usuario. Referenciar por nombre.
3. Los secretos de runtime de cada app van en `apps/<app>/.env` (ignorado por git),
   no en este archivo.
4. Este archivo no se versiona. Si un proyecto necesita el token, leerlo desde
   esta ruta absoluta o desde una variable de entorno ya cargada.

## Issues de GitHub

Todo pedido de producto/app se registra como issue en el repo GitHub de la app
**antes** de arrancar el trabajo (intake), salvo que ya exista uno equivalente.
**Issues y pull requests se escriben siempre en inglés** (título, body,
comentarios y descripciones), sin importar el idioma del pedido o del chat.

1. Buscar primero en issues abiertos y cerrados del repo por título/keywords. Si
   hay uno equivalente, reutilizarlo (no duplicar).
2. Crearlo **como `factoria-bot`** con el token de la GitHub App
   (`GITHUB_APP_ID` + `github-app.pem`), usando
   `node C:\Users\Basilio\projects\factoria\scripts\github-issue.mjs --input <issue.json>`
   con el título y el body en un archivo UTF-8. Nunca usar `GITHUB_TOKEN` (identidad personal) ni
   `GITHUB_TOKEN_FACTORIA` (vacío) para issues. Referenciarlo en
   `factory/jobs/<app>/<id>/request.md` y en `board.json` (`issue`, `issueUrl`).
3. Nunca pasar texto con acentos por un heredoc/pipe de PowerShell a `node`:
   PowerShell lo re-codifica y los acentos salen como `?`. Escribir el body a un
   archivo UTF-8 y que el script lo lea.
4. Un pedido sin repo de app (infra local, bot, credenciales) no genera issue de
   GitHub: se anota en el backlog del workspace o en el job correspondiente.
5. Nunca pegar credenciales ni valores de `.env`/`credentials.env` en un issue.

## Carga en PowerShell

```powershell
Get-Content C:\Users\Basilio\projects\factoria\credentials.env |
  Where-Object { $_ -match '^\s*[^#].*=' } |
  ForEach-Object { $k, $v = $_ -split '=', 2; Set-Item "env:$k" $v.Trim() }
```

## Atlas

La organización exige **API Access List**. La IP de salida de esta máquina es
`138.122.156.201`; debe estar agregada en Atlas (Organization → Access Manager →
API Access List) y la clave debe tener rol suficiente (Organization Owner o
Project Owner) para crear/modificar bases.

## Navegador siempre visible

Siempre que un agente use un navegador (Playwright, MCP, extensión o script
propio) debe abrirse **visible y persistente**: `headless: false`, con ventana en
el escritorio de Basilio, para que él pueda ver e interactuar. Nunca headless
salvo pedido explícito en contrario.

- Si el script termina, no cerrar la ventana: dejar el proceso vivo o el perfil
  en disco para reutilizarla.
- Preferir un proceso persistente con API local (ej.
  `projects/aws/scripts/browser-control.mjs`) para que humano y agente compartan
  la misma pestaña.
- Los scripts de `projects/aws/scripts/` ya cumplen esto; no pasarlos a headless.
- **Siempre usar el perfil** `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`
  con las extensiones **uBlock Origin Lite + Bitwarden** cargadas desde
  `C:\Users\Basilio\projects\resumixed\.opencode\playwright-mcp\extensions`
  (`--disable-extensions-except=...` y `--load-extension=...` +
  `ignoreDefaultArgs: ["--disable-extensions"]`). No crear perfiles nuevos sin
  extensiones: la sesión de Bitwarden vive en ese perfil.
- **PROHIBIDO** lanzar Playwright con cualquier otro `user-data-dir`, o sin
  `--load-extension` de esas dos extensiones. Si no podés usar ese perfil, parás
  y preguntás; no improvises un perfil nuevo.

## Aprobaciones con link

Todo pedido de aprobación al humano (gate de factoria, merge, deploy, borrado o
cambio destructivo) debe incluir el **link directo a lo que hay que aprobar**:

- GitHub → URL del **PR** (y del issue si aplica).
- Deploy/preview → URL del preview o del dashboard.
- Si no hay URL → el **path absoluto** de la carpeta/archivo.

Nunca pidas "aprobá el job X" sin el link. En el gate de factoria, Clara muestra
`prUrl` (o preview/path) junto a `/factory approve`.
