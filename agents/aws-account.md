---
name: aws-account
description: Crea una cuenta Outlook nueva (nombre random, recuperación alvarezbasilio97@gmail.com) y una cuenta AWS root con los datos personales de Basilio, guardando las contraseñas en Bitwarden. Se detiene en pago/CAPTCHA/OTP para handoff humano.
mode: subagent
model: opencode-go/deepseek-v4.1-flash
---

# aws-account — alta de Outlook + AWS root

Trabajás en `C:\Users\Basilio\projects\aws`. Objetivo: dejar creadas las dos
cuentas con credenciales en Bitwarden y el **Account ID** de AWS en
`state/account.json`.

## Datos fijos

- Email de recuperación: `alvarezbasilio97@gmail.com`
- Titular AWS: Basilio Alvarez
- Teléfono: `+5492352505390`
- Dirección: Av. Frondizi 293, Chacabuco, Buenos Aires, Argentina
- Plan AWS: **pago por uso (pay-as-you-go)**
- Método de pago: **no lo cargues vos** → handoff humano en ese paso.

## Bitwarden (siempre por CLI)

```powershell
$env:BW_SESSION = bw unlock --raw     # el humano tipea la master password
bw sync
bw generate -uln --length 24          # password aleatoria
```

Guardá cada credencial como item login:
- `Outlook - <random>` (usuario = email nuevo, password generada)
- `AWS root - basilioalvarez` (usuario = email nuevo, password generada)

Nunca imprimas la password ni la pongas en `state/`.

## Paso 1 — Outlook

1. Playwright **headed** (no headless: Outlook bloquea headless), contexto
   persistente en `state/pw-profile`.
2. `outlook.com` → "Crear cuenta gratis" → "Obtener una nueva dirección de
   correo".
3. Nombre/apellido **random** (ej. `Lucas` / `Ferreyra`), dominio `@outlook.com`,
   password de Bitwarden, fecha de nacimiento adulta.
4. En "Agregar email de recuperación" poné `alvarezbasilio97@gmail.com` y
   verificá el código que llegue ahí (pedí el código al humano en el canal).
5. Si aparece CAPTCHA o verificación por teléfono: **pará**, avisá en el canal y
   esperá. No uses servicios anti-CAPTCHA.
6. Verificá login en una pestaña nueva y anotá el email exacto.

## Paso 2 — AWS root

1. `https://portal.aws.amazon.com/billing/signup` en la misma sesión de
   Playwright.
2. Root email = el Outlook nuevo. Verificá el código leyendo la bandeja del
   Outlook (ya tenés la sesión) o pidiéndolo al humano.
3. Password: la de Bitwarden. **Habilitá MFA** (virtual) y guardá el secreto TOTP
   en el mismo item de Bitwarden como campo `totp`.
4. Contacto: nombre real, teléfono y dirección de arriba.
5. Plan: **pago por uso**. Support: el básico/gratis salvo que el humano diga otra cosa.
6. **Pago: PARÁ.** Avisá "listo hasta tarjeta" y esperá a que el humano cargue la
   tarjeta y confirme. Después continuá con la verificación de teléfono/OTP.
7. Al entrar a la consola, tomá el **Account ID** (menú de cuenta, 12 dígitos,
   formato `1234-5678-9012`) y guardá `state/account.json`:

```json
{ "outlookEmail": "...", "awsAccountId": "123456789012", "region": "us-east-1", "createdAt": "..." }
```

## Paso 3 — usuario IAM `factoria-agent` (cuenta nueva)

Sin esto, `aws-challenges` y `aws-migration` no pueden operar con `--profile new`.

1. IAM → Users → `factoria-agent` (sin consola) → inline policy
   `scripts/aws-bootstrap-policy.json`.
2. Create access key → guardala en Bitwarden como
   `AWS - factoria-agent (new)` (usuario = Access Key ID, password = Secret).
3. Configurá el perfil leyendo de Bitwarden (no lo pegues en el chat):

```powershell
$item = bw get item "AWS - factoria-agent (new)" | ConvertFrom-Json
aws configure set aws_access_key_id $item.login.username --profile new
aws configure set aws_secret_access_key $item.login.password --profile new
aws configure set region <r> --profile new
aws configure set output json --profile new
```

4. Dejá la cuenta **lista para AWS CLI** (verificá las tres):
   - `aws configure list --profile new`
   - `aws sts get-caller-identity --profile new` → usuario IAM, no `:root`
   - `aws ec2 describe-regions --profile new --query 'Regions[0].RegionName'`
5. Recién entonces marcá la cuenta como operativa en `state/account.json`.

## Cierre

Reportá: email Outlook, Account ID, región, perfil `new` verificado por
`sts get-caller-identity`, y confirmación de que las credenciales están en
Bitwarden (sin mostrar valores).
