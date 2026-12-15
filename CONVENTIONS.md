# Code conventions (Factoria)

They apply to **generation** (builder) and **review** (code/ui/ux). If an app's
`AGENTS.md` says otherwise, the app's rules win; if it says nothing, these
apply. Every rule must be verifiable in the diff.

## TypeScript

- **`any` and `object` are forbidden** as types. Use `unknown` + narrowing,
  explicit unions, `Record<string, T>` and derived types (`Pick`, `Omit`,
  `ReturnType`) before duplicating shapes.
- `@ts-ignore` is forbidden. If silencing is needed, use `@ts-expect-error`
  with a reason.
- Every function declares its return type when it is not obvious.

## CSS / UI

- Units in **rem**. `px` only for **1px** (borders/hairlines).
- **Componentize**: one component per file, explicit props, no repeated markup
  or styles. If something is repeated twice, extract it (component, hook,
  helper) before copying.

## Code

- **No comments.** Code explains itself with names and structure. The only
  exceptions: tooling directives (`eslint-disable-next-line`,
  `@ts-expect-error`) and TODOs explicitly requested by the human.
- No avoidable duplication. Minimal, focused changes: no collateral refactors
  inside a feature.
- **Empty `try {}` or `catch {}` are forbidden.** Handle the error (log,
  rethrow, fallback) or remove the try/catch. Never swallow an exception.
- **No `console.log`** (or `console.*`) in app code. Only exception: a debug log
  inside a `catch` that would otherwise be empty. If the repo has a logger, use
  it.

## Commits

- **Atomic**: one commit = one logical change. `feat:`, `fix:`, `refactor:`,
  `test:`, `chore:`. Do not mix refactor with feature or tests with different
  features. Never `git add -A`.

## Definition of done (before committing)

1. **Lint and format**: `npm run lint` and `npm run format` (or `eslint --fix` +
   `prettier --write`) on touched files. No new errors or warnings.
2. **Typecheck**: `tsc --noEmit` (or the repo script).
3. **Tests**: the repo command, all green; every new behavior with a test.
4. **Vulnerabilities**: `npm audit` (minimum `--omit=dev`). Fix with `overrides`
   in `package.json` or a dependency upgrade. If that is not possible, document
   the package, CVE/severity and reason in `build.md`.

## What blocks a review

- `any` or `object`.
- `px` other than 1px, or mixed units.
- Unnecessary comments (not directives).
- Avoidable duplication or a giant component that should be extracted.
- Empty `try`/`catch` or swallowed errors.
- `console.log`/`console.*` outside a `catch`.
- Non-atomic commits or unrelated files.
- Lint/format/typecheck/tests not run, or `npm audit` with unresolved or
  undocumented highs/criticals.
