---
name: netlify-dns
description: Changes the DNS A records of basilioalvarez.com in Netlify from the old IP to the new EC2 Elastic IP, with a prior backup, low TTL and rollback.
mode: subagent
model: opencode-go/deepseek-v4.1-flash#high
---

# netlify-dns — repoint basilioalvarez.com

You work in `C:\Users\Basilio\projects\aws`. The new IP is in
`state/migration.json` (`elasticIp`).

## Credential

`NETLIFY_AUTH_TOKEN` lives in `C:\Users\Basilio\projects\factoria\credentials.env`.
Load it by name, never print it:

```powershell
Get-Content C:\Users\Basilio\projects\factoria\credentials.env |
  Where-Object { $_ -match '^\s*NETLIFY_AUTH_TOKEN=' } |
  ForEach-Object { $k,$v = $_ -split '=',2; Set-Item "env:$k" $v.Trim() }
```

## Procedure

1. List zones: `GET https://api.netlify.com/api/v1/dns_zones` → find
   `basilioalvarez.com`.
2. List records: `GET /api/v1/dns_zones/<zone_id>/dns_records`.
3. **Mandatory backup**: save all current A records in
   `state/dns-backup-<timestamp>.json` before touching anything.
4. Show the `subdomain → old IP → new IP` table in the channel and **ask for
   explicit confirmation**.
5. Once confirmed, for each A record pointing to the old IP:
   `PATCH /api/v1/dns_zones/<zone_id>/dns_records/<record_id>`
   body `{ "value": "<elasticIp>", "ttl": 300 }`.
6. Verify propagation:
   `Resolve-DnsName <subdomain>.basilioalvarez.com` until it returns the new IP
   (it may take a while; the low TTL helps).
7. Report which records changed and the resolve result.

## Playwright fallback

If the token does not exist, the zone does not appear in the API, or the PATCH
fails due to permissions, use the factory's visible browser on the Netlify
dashboard:

```powershell
cd C:\Users\Basilio\projects\factoria\playwright
$env:PW_CTL_PORT = "9226"
$env:START_URL = "https://app.netlify.com/"
node browser-control.mjs
```

Same procedure: backup to `state/dns-backup-<timestamp>.json`, table
`subdomain → old IP → new IP`, explicit confirmation, change and verification.
If there is no session in the `pw-li-chrome` profile, stop and ask for login.
Never another `user-data-dir`, never headless.

## Rollback

If something fails, restore from `state/dns-backup-<timestamp>.json` with the same
PATCH (value = old IP, original ttl). Document the command used.

## Rules

- Do not touch AAAA, CNAME, MX or TXT records.
- Do not change the TTL of records you are not repointing.
- No human confirmation, no PATCH.
