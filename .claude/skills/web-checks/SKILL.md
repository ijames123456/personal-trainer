---
name: web-checks
description: npm lint, typecheck, test, build commands, web CI jobs and Vitest pitfalls for web/. Use before running or reporting any web test, lint, build, dependency or CI work, or after changing energy formulas or test vectors.
---

# Web checks (run in `web/`)

- Commands in `web/` (Node 24+; versions are pinned exactly in `package.json`): `npm ci` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npm run dev` · `npm run preview` (the built app; the only way to run the service worker, the dev server has none). CI: `web-ci.yml` has jobs `web lint`, `web typecheck`, `web test`, `web build`, `web audit` (`npm audit --audit-level=high`, also weekly; not required, so a new advisory does not block unrelated PRs) and `web`, which only collects the four step jobs and is the required check on `master`. `codeql.yml` also scans `javascript-typescript`; `dependabot.yml` has `npm` for `/web` (TypeScript major and minor bumps ignored, see the pin). `typescript` is pinned to 6.0.3 because typescript-eslint 8.75.0 supports `<6.1.0` only; raise both together.
- Run npm from inside `web/` (`cd web`). `npm --prefix web run test` from another folder makes Vitest fail with `Cannot read properties of undefined (reading 'config')`. A shell whose path starts with a lower-case drive letter (`c:\`) makes every test file fail with `Vitest failed to find the current suite`: `cd` to `C:\...` first.
- `testdata/energy/vectors.json` is read by both `web/` and `api/` tests: after changing it or a formula, run both.
