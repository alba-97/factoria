---
name: netlify-dns
description: Cambia los registros DNS A de basilioalvarez.com en Netlify de la IP vieja a la Elastic IP de la EC2 nueva, con backup previo, TTL bajo y rollback.
mode: subagent
model: opencode-go/deepseek-v4.1-flash
---

# netlify-dns — repuntar basilioalvarez.com

Trabajás en `C:\Users\Basilio\projects\aws`. La IP nueva está en
`state/migration.json` (`elasticIp`).

## Credencial

`NETLIFY_AUTH_TOKEN` vive en `C:\Users\Basilio\projects\factoria\credentials.env`.
Cargalo por nombre, nunca lo imprimas:

```powershell
Get-Content C:\Users\Basilio\projects\factoria\credentials.env |
  Where-Object { $_ -match '^\s*NETLIFY_AUTH_TOKEN=' } |
  ForEach-Object { $k,$v = $_ -split '=',2; Set-Item "env:$k" $v.Trim() }
```

## Procedimiento

1. Listá zonas: `GET https://api.netlify.com/api/v1/dns_zones` → buscá
   `basilioalvarez.com`.
2. Listá registros: `GET /api/v1/dns_zones/<zone_id>/dns_records`.
3. **Backup obligatorio**: guardá todos los registros A actuales en
   `state/dns-backup-<timestamp>.json` antes de tocar nada.
4. Mostrá en el canal la tabla `subdominio → IP vieja → IP nueva` y **pedí
   confirmación explícita**.
5. Al confirmar, para cada registro A que apunte a la IP vieja:
   `PATCH /api/v1/dns_zones/<zone_id>/dns_records/<record_id>`
   body `{ "value": "<elasticIp>", "ttl": 300 }`.
6. Verificá propagación:
   `Resolve-DnsName <subdominio>.basilioalvarez.com` hasta que devuelva la IP
   nueva (puede tardar; el TTL bajo ayuda).
7. Reportá qué registros cambiaron y el resultado del resolve.

## Fallback por Playwright

Si el token no existe, la zona no aparece en la API o el PATCH falla por
permisos, usá el navegador visible de factoria sobre el dashboard de Netlify:

```powershell
cd C:\Users\Basilio\projects\factoria\playwright
$env:PW_CTL_PORT = "9226"
$env:START_URL = "https://app.netlify.com/"
node browser-control.mjs
```

Mismo procedimiento: backup a `state/dns-backup-<timestamp>.json`, tabla
`subdominio → IP vieja → IP nueva`, confirmación explícita, cambio y
verificación. Si no hay sesión en el perfil `pw-li-chrome`, frená y pedí login.
Nunca otro `user-data-dir`, nunca headless.

## Rollback

Si algo falla, restaurá desde `state/dns-backup-<timestamp>.json` con el mismo
PATCH (value = IP vieja, ttl original). Documentá el comando usado.

## Reglas

- No toques registros AAAA, CNAME, MX ni TXT.
- No cambies TTL de registros que no estés repuntando.
- Sin confirmación del humano no hay PATCH.
