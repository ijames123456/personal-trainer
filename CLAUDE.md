# CLAUDE.md

This is a **learning project**: the learner knows C#, Python and JavaScript/TypeScript, and is learning Go and React through the capstone in `api/` (Go), `web/` (React PWA) and later the AI coach (Go, `api/internal/coach`).

@CONTEXT.md

## Starting work
- Read `PROJECT_STATE.md` first. The overall plan is in `ROADMAP.md`.
- When work changes the status, update `PROJECT_STATE.md`.
- Plan first, get the learner's approval, then implement.

## How to work
- Reply to the learner and write lessons in Thai. Code and comments are in English.
- README.md, CONTEXT.md and CLAUDE.md are written in English. ROADMAP.md and PROJECT_STATE.md are in Thai.
- After a new lesson, Claude does its Exercise and Knowledge Check and teaches the learner (standing request, recorded in PROJECT_STATE as "done by Claude on request"). Exercise solutions may therefore be in `api/` and `web/`.
- Code comments explain "why" for teaching purposes; keep that style.
- Report faithfully: separate what was run, what was not run, and what was skipped.

## Privacy
- The learner's InBody export (`InBody*.csv`/`.xls*`) and any body data are health data. They are gitignored and must never be committed, logged, or sent to an outside service.
- Tests, lessons and docs use synthetic data only, never values copied from the real file.

## Commands (in `api/`)
- Checks: `gofmt -l .` (must print nothing) · `go vet ./...` · `go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 run ./...` (pinned version, so results do not change with an installed `golangci-lint`) · `go test -count=1 ./...`
- CI (`.github/workflows/`): `go-ci.yml` has four jobs: `lint` (the checks above plus `go mod tidy -diff`), `test` (`go build` and `go test -race`, no Docker needed on the Linux runner), `vulncheck` (`govulncheck`) and `integration` (Postgres 17 service container, database `personal_trainer_test`); `codeql.yml` runs CodeQL for Go and the workflow files. Required checks on `master`: `lint`, `test`, `vulncheck`, `integration`, `web`. `api/go.mod` has `toolchain go1.26.12` because the pinned linter needs Go 1.26+ and CI uses `GOTOOLCHAIN=local`.
- Race detector: `go test -race -count=1 ./...` in the `golang` Docker image (command in README once it is tested).
- Database: `docker compose up -d` in `api/` (needs `api/.env`, copy `.env.example`); Postgres is on `127.0.0.1:55432`. Apply migrations with `go run ./cmd/migrate` (needs `DATABASE_URL`). Integration tests: set `TEST_DATABASE_URL` to a database ending in `_test`; unset means they skip.
- `-race` in Docker reaches the database through `host.docker.internal:55432` (not tried yet).
- Commands in `web/` (Node 24+; versions are pinned exactly in `package.json`): `npm ci` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · `npm run dev` · `npm run preview` (the built app; the only way to run the service worker, the dev server has none). CI: `web-ci.yml` has jobs `web lint`, `web typecheck`, `web test`, `web build`, `web audit` (`npm audit --audit-level=high`, also weekly; not required, so a new advisory does not block unrelated PRs) and `web`, which only collects the four step jobs and is the required check on `master`. `codeql.yml` also scans `javascript-typescript`; `dependabot.yml` has `npm` for `/web` (TypeScript major and minor bumps ignored, see the pin). `typescript` is pinned to 6.0.3 because typescript-eslint 8.75.0 supports `<6.1.0` only; raise both together.
- Dev: `web/` calls `/api/...` and Vite proxies it to the Go API (`API_TARGET`, default `http://127.0.0.1:8080`), so there is no CORS yet. `npm run dev` listens on `localhost`, so use `localhost`, not `127.0.0.1`, in `curl`.
- Run npm from inside `web/` (`cd web`). `npm --prefix web run test` from another folder makes Vitest fail with `Cannot read properties of undefined (reading 'config')`. A shell whose path starts with a lower-case drive letter (`c:\`) makes every test file fail with `Vitest failed to find the current suite`: `cd` to `C:\...` first.
- The AI coach lives in `api/`, so it uses the Go commands above.
- `testdata/energy/vectors.json` is read by both `web/` and `api/` tests: after changing it or a formula, run both.

On this machine (Windows):
- No gcc: `-race` needs the Docker image above.
- Run `scripts/*.sh` with Git Bash, not the WSL `bash`. `scripts/dev.sh` starts the API and the web dev server together (stops both on SIGTERM or when one exits; Ctrl+C in a real terminal not tried yet); it runs the built binary and `node` directly because `go run` and `npm run` leave child processes behind when killed from Git Bash.
- The server defaults to `127.0.0.1:8080` (set `ADDR` to change it). Whether 8080 is free on this machine is not checked; the lesson 2 smoke test used 18080.
- Docker Desktop's daemon may be off: `docker run` fails with "failed to connect to the docker API"; start Docker Desktop before `-race`.
- This machine already has a Docker volume `api_pgdata` (Postgres 16, not from this project). `api/compose.yaml` sets `name: personal-trainer` so it does not collide; never delete `api_pgdata`.
- Other ports and limits: add them here when found.

## Code rules
- Every function has a doc comment that describes its arguments and return values (Go: a doc comment starting with the function name; TypeScript: JSDoc). Other comments still explain "why".
- Do not nest code: extract nested logic into separate functions.
- SQL uses `$n` placeholders only; never build it from input.
- Migrations are forward-only: never edit an applied file, add a new one.
- Integration tests delete data: use only a database whose name ends in `_test`.
- Never log the DSN, query strings or health data; never send internal error text to clients.

## UI (in `web/`)
- Follow [DESIGN.md](DESIGN.md): Tailwind v4, token colours, shared classes in `web/src/ui/classes.ts`. Update it when the look changes.

## SonarQube rules (in `web/`)
`npm run lint` does not report these; only SonarQube in the editor does. Follow them when writing code.
- Component props are read-only: `Readonly<Props>`.
- A context `value` that is an object keeps its identity between renders: `useMemo`, with `useCallback` for its functions.
- Use `<output className="block …">`, not `role="status"`.
- A fixed list used only for membership checks is a `Set` with `has()`.
- Type form submit events as `SubmitEvent<HTMLFormElement>`, not the deprecated `FormEvent`.
- No `void` to discard a return value (use a block body). `void` on a promise nobody awaits is fine.
- Do not pass a possible plain object to `String()`, unless only primitives or Errors can arrive (then suppress it).
- URLs use `https://`, dummy base URLs in tests included.
- Suppress only when the fix would be wrong or the warning cannot apply: `NOSONAR <rule id>: reason` on the line Sonar reports.
