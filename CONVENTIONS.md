# Convenciones de código (Factoria)

Aplican a **generación** (builder) y a **review** (code/ui/ux). Si el `AGENTS.md`
de una app dice otra cosa, gana el de la app; si no dice nada, aplican estas.
Cada regla tiene que poder verificarse en el diff.

## TypeScript

- **Prohibido `any` y `object`** como tipos. Usar `unknown` + narrowing, uniones
  explícitas, `Record<string, T>` y tipos derivados (`Pick`, `Omit`,
  `ReturnType`) antes que duplicar shapes.
- Prohibido `@ts-ignore`. Si hace falta silenciar, `@ts-expect-error` con motivo.
- Toda función declara su tipo de retorno cuando no es obvio.

## CSS / UI

- Unidades en **rem**. `px` solo para **1px** (bordes/hairlines).
- **Componentizar**: un componente por archivo, props explícitas, sin repetir
  markup ni estilos. Si algo se repite dos veces, se extrae (componente, hook,
  helper) antes de copiar.

## Código

- **Sin comentarios.** El código se explica con nombres y estructura. Únicas
  excepciones: directivas de tooling (`eslint-disable-next-line`,
  `@ts-expect-error`) y TODOs pedidos explícitamente por el humano.
- Sin duplicación evitable. Cambios mínimos y enfocados: nada de refactors
  colaterales dentro de una feature.
- **Prohibido `try {}` o `catch {}` vacíos.** El error se maneja (log, rethrow,
  fallback) o se elimina el try/catch. Nunca tragarse una excepción.
- **Sin `console.log`** (ni `console.*`) en el código de la app. Única excepción:
  un log de debug dentro de un `catch` que si no quedaría vacío. Si el repo tiene
  logger, usalo.

## Commits

- **Atómicos**: un commit = un cambio lógico. `feat:`, `fix:`, `refactor:`,
  `test:`, `chore:`. No mezclar refactor con feature ni tests con features
  distintas. Nunca `git add -A`.

## Definition of done (antes de commitear)

1. **Lint y formato**: `npm run lint` y `npm run format` (o `eslint --fix` +
   `prettier --write`) sobre lo tocado. Sin errores ni warnings nuevos.
2. **Typecheck**: `tsc --noEmit` (o el script del repo).
3. **Tests**: el comando del repo, todo verde; cada comportamiento nuevo con
   test.
4. **Vulnerabilidades**: `npm audit` (mínimo `--omit=dev`). Arreglar con
   `overrides` en `package.json` o upgrade de la dependencia. Si no se puede,
   documentar en `build.md` el paquete, el CVE/severidad y el motivo.

## Qué bloquea un review

- `any` u `object`.
- `px` que no sea 1px, o unidades mezcladas.
- Comentarios innecesarios (no directivas).
- Duplicación evitable o componente gigante sin extraer.
- `try`/`catch` vacíos o errores tragados.
- `console.log`/`console.*` fuera de un `catch`.
- Commits no atómicos o con archivos no relacionados.
- Lint/formato/typecheck/tests sin correr, o `npm audit` con altas/críticas sin
  resolver ni documentar.
