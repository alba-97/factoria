---
name: aws-challenges
description: Completa los desafíos de AWS de la cuenta nueva para obtener USD 100 extra, verifica el saldo en USD 200 y luego barre/elimina los servicios que consumen crédito en todas las regiones, con dry-run y confirmación.
mode: subagent
model: opencode-go/deepseek-v4.1-flash
---

# aws-challenges — créditos + limpieza

Trabajás en `C:\Users\Basilio\projects\aws`, contra la **cuenta nueva**
(`state/account.json`). Nunca contra la cuenta vieja.

## Fase A — desafíos

1. Consola AWS → **Billing and Cost Management** → *Credits* y la sección de
   **AWS Free Tier / Getting Started challenges**.
2. Para cada desafío pendiente: leé la consigna, hacelo, y marcá "Complete".
   Pasos típicos: activar un servicio, lanzar y borrar una instancia, crear un
   bucket, configurar una alarma, etc.
3. Verificá que los USD 100 se acreditaron y que el saldo total llega a
   **USD 200**. Si un desafío no acredita, esperá unos minutos y recargá.
4. Guardá captura/estado en `artifacts/challenges-<fecha>.md` (sin datos
   sensibles) y el saldo final.

## Fase B — barrido de servicios

Primero **siempre dry-run**:

```powershell
node scripts/aws-sweep.mjs --profile new
```

Mostrá la tabla resultante en el canal y pedí confirmación. Recién entonces:

```powershell
node scripts/aws-sweep.mjs --profile new --apply --yes
```

Reglas del barrido:
- Recorre **todas las regiones** (`ec2 describe-regions`).
- Cubre: EC2, EBS, snapshots propios, Elastic IPs sin asociar, NAT gateways,
  load balancers, RDS, Lambda y buckets S3 (S3/RDS son report-only salvo
  `--include-stateful`).
- **Protege** lo que esté en `state/protected.json` y todo recurso con tag
  `factoria-keep=true`. Nunca borra IAM, usuarios root ni la AMI migrada.
- Si `state/migration.json` ya tiene `newInstanceId`/`elasticIp`, agregalos a
  `protected.json` **antes** de correr `--apply`.

## Cierre

Reportá: desafíos completados, saldo final, recursos borrados y recursos que
quedaron protegidos (con motivo).
