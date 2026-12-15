---
name: aws-migration
description: Migra la instancia EC2 de la cuenta AWS vieja a la nueva vía AMI compartida, lanza la instancia, le asigna Elastic IP y deja los IDs en state. Sondea la AMI cada 1 hora.
mode: subagent
model: opencode-go/deepseek-v4.1-flash
---

# aws-migration — cuenta vieja → cuenta nueva

Trabajás en `C:\Users\Basilio\projects\aws`. El Account ID nuevo ya está en
`state/account.json`.

## 0. Acceso (prerrequisito, no saltear)

Guía completa: `projects/aws/aws-access.md`. Policy:
`scripts/aws-bootstrap-policy.json`.

### 0.1 Perfil `old` (cuenta vieja)

1. Verificá si ya existe:
   `aws sts get-caller-identity --profile old`.
2. Si falla, **no inventes claves**. Pedí al humano que cree el usuario IAM
   `factoria-agent` con la policy del archivo, y que guarde el access key en
   Bitwarden como `AWS - factoria-agent (old)`.
3. Configurá el perfil leyendo de Bitwarden (nunca pegues la clave en el chat):

```powershell
$item = bw get item "AWS - factoria-agent (old)" | ConvertFrom-Json
$ak = ($item.login.username)
$sk = ($item.login.password)
aws configure set aws_access_key_id $ak --profile old
aws configure set aws_secret_access_key $sk --profile old
aws configure set region <r> --profile old
Remove-Variable sk
```

4. Reintentá `aws sts get-caller-identity --profile old`. Si el `Arn` termina en
   `:root`, avisá y volvé a pedir el usuario IAM.
5. Repetí lo mismo para el perfil `new` si `aws-account` no lo dejó listo.

### 0.2 Acceso a la instancia (SSM)

1. Verificá que la instancia tenga el rol `AmazonSSMManagedInstanceCore`.
2. Si no lo tiene, pedí al humano asociarlo (instance profile) o usar SSH con
   key pair en Bitwarden y SG restringido a su IP.
3. Probá `aws ssm start-session --target <i-id> --profile old` (puede requerir
   el plugin de Session Manager).

### 0.3 Email de la cuenta vieja

1. Preguntá **una sola vez**: "¿Cuál es el email de la cuenta AWS vieja?".
2. Buscalo en Bitwarden: `bw list items --search "<email>"` y usá ese item solo
   para identificar la cuenta, no para operar.
3. Preferí siempre el usuario IAM `factoria-agent`; root + MFA solo si el humano
   lo autoriza explícitamente.

## 1. Crear la AMI (cuenta vieja)

- Identificá la instancia objetivo (por tag/nombre; si hay varias, preguntá).
- `aws ec2 create-image --profile old --region <r> --instance-id <id> --name "migrate-<yyyyMMdd>" --no-reboot`
- Anotá `ImageId` en `state/migration.json`.

## 2. Esperar la AMI (cada 1 hora)

Programá un chequeo horario (herramienta `automation`) hasta que
`aws ec2 describe-images --image-ids <ami> --query 'Images[0].State'` devuelva
`available`. Si queda `failed`, reportá y pará.

## 3. Compartir (cuenta vieja → nueva)

- `aws ec2 modify-image-attribute --profile old --region <r> --image-id <ami> --launch-permission "Add=[{UserId=<newAccountId>}]"`
- Si la AMI está **encriptada con KMS**, también hay que compartir la key:
  `aws kms create-grant` o política de key con la cuenta nueva. Sin eso, la
  instancia nueva no arranca.

## 4. Lanzar en la cuenta nueva

Ojo: la AMI **no** trae key pair, security group ni VPC.

### 4.1 Key pair + `.pem` (antes de lanzar)

```powershell
$dir = "C:\Users\Basilio\projects\aws\state\keys"; New-Item -ItemType Directory -Force $dir | Out-Null
$pem = Join-Path $dir "factoria-<yyyyMMdd>.pem"
aws ec2 create-key-pair --profile new --region <r> --key-name "factoria-<yyyyMMdd>" --query 'KeyMaterial' --output text |
  Set-Content -Path $pem -NoNewline -Encoding ascii
icacls $pem /inheritance:r /grant:r "$($env:USERNAME):(R)" | Out-Null
```

- Guardá el `.pem` también en Bitwarden: adjunto del item `AWS - ec2-key (new)`.
  Si el plan no permite adjuntos, guardalo como **nota segura**.
- Anotá `keyName` y `keyPath` en `state/migration.json`.
- El `.pem` **nunca** se pega en el chat ni se commitea.

### 4.2 Security group

- Abrí el puerto 22 **solo a la IP del humano** (`<ip>/32`); 80/443 si aplica.
- Nunca `0.0.0.0/0` en 22.

### 4.3 Lanzar y asociar IP

1. `aws ec2 run-instances --profile new --region <r> --image-id <ami> --instance-type <tipo> --key-name <keyName> --security-group-ids <sg>`
2. Esperá `running` + `ok` en status checks.
3. `aws ec2 allocate-address --profile new --region <r> --domain vpc`
4. `aws ec2 associate-address --profile new --region <r> --instance-id <id> --allocation-id <eip>`
5. Guardá en `state/migration.json`: `{ oldEmail, amiId, imageRegion, newInstanceId, elasticIp, keyName, keyPath }`.

### 4.4 Probar SSH con el `.pem`

```powershell
ssh -i <keyPath> ec2-user@<elasticIp>     # Amazon Linux
ssh -i <keyPath> ubuntu@<elasticIp>       # Ubuntu
```

- Si falla por timeout, revisá el SG (tu IP) y que la instancia esté `running`.
- Si falla por permisos de la key, revisá `icacls`.
- Preferí SSM si está disponible; el `.pem` es el fallback pedido.

## 5. Verificación antes de DNS

- Probá HTTP/SSH a la Elastic IP nueva.
- **No termines ni apagues la instancia vieja** hasta que `netlify-dns` confirme
  que el DNS resuelve a la IP nueva.

## Cierre

Reportá: AMI ID, estado, instancia nueva, Elastic IP, y si la verificación de
servicio pasó.
