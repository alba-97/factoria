# Playwright para factoria

Navegador **siempre visible** y **persistente** para los agentes que no pueden
resolver una tarea por API. Ejemplos: alta de cuentas AWS/Outlook, DNS o dominios
en Namecheap, y el fallback de Netlify cuando el token o el zone no alcanzan.

## Regla dura

- `headless: false` siempre, salvo pedido explícito del humano.
- Perfil único: `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome`.
- Extensiones: **Bitwarden** + **uBlock Origin Lite**, cargadas desde
  `C:\Users\Basilio\projects\resumixed\.opencode\playwright-mcp\extensions`.
- No crear perfiles nuevos. Si el perfil no existe, se crea con las extensiones;
  si no podés cargarlas, pará y preguntá.
- Al terminar un script no cierres la ventana: el proceso queda desprendido o el
  perfil queda en disco.
- Nunca imprimas credenciales, valores de `.env` ni passwords.

## Variables

| Variable | Default |
| --- | --- |
| `PW_PROFILE_DIR` | `C:\Users\Basilio\AppData\Local\Temp\pw-li-chrome` |
| `PW_EXTENSIONS_DIR` | `...\resumixed\.opencode\playwright-mcp\extensions` |
| `PW_CTL_PORT` | `9223` (API HTTP de control) |
| `PW_CDP_PORT` | `9222` (CDP para `ensureBrowser`) |
| `START_URL` | `about:blank` |

## Control por HTTP

```powershell
cd C:\Users\Basilio\projects\factoria\playwright
npm install
node browser-control.mjs
```

Luego, desde otro proceso:

```powershell
$body = @{ op = "goto"; url = "https://www.namecheap.com" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:9223 -Body $body
```

Operaciones: `status`, `pages`, `goto`, `shot`, `fill`, `click`, `press`, `text`,
`probe`, `eval`.

## Desde un script

```js
import { ensureBrowser } from "./lib/browser.mjs";

const { page } = await ensureBrowser({
  root: process.cwd(),
  url: "https://console.aws.amazon.com/",
});
await page.screenshot({ path: "state/shots/aws.png" });
```

`ensureBrowser` levanta Chromium con el perfil y las extensiones si no está
corriendo, y se conecta por CDP. La ventana sobrevive al script.

## Perfiles legacy

`projects/aws/state/pw-profile-aws` y
`projects/namecheap/state/pw-profile-namecheap` son perfiles históricos con
sesiones ya abiertas. Los flujos nuevos usan `pw-li-chrome`; si un agente
necesita el perfil histórico, lo indica explícitamente y nunca crea uno nuevo.
