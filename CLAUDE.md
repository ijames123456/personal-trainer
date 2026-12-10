# CLAUDE.md

This is a **learning project**: the learner knows C#, Python and JavaScript/TypeScript, and is learning Go and React through the capstone in `api/` (Go), `web/` (React PWA) and later the AI coach (Go, `api/internal/coach`).

Read [CONTEXT.md](CONTEXT.md) (names, domain rules, layer boundaries) before planning or changing code, the API or documents.

## Starting work
- Read `PROJECT_STATE.md` first. The overall plan is in `ROADMAP.md`. Finished work and older decisions are in `PROJECT_STATE_ARCHIVE.md`; read it only when history matters.
- When work changes the status, update `PROJECT_STATE.md`.
- Plan first, get the learner's approval, then implement.
- When the learner starts an unrelated task, first suggest running `/clear`.

## How to work
- Reply to the learner and write lessons in Thai. Code and comments are in English.
- README.md, CONTEXT.md and CLAUDE.md are written in English. ROADMAP.md, PROJECT_STATE.md and PROJECT_STATE_ARCHIVE.md are in Thai. `web/CLAUDE.md` and `.claude/skills/` are in English.
- After a new lesson, Claude does its Exercise and Knowledge Check and teaches the learner (standing request, recorded in PROJECT_STATE as "done by Claude on request"). Exercise solutions may therefore be in `api/` and `web/`.
- Code comments explain "why" for teaching purposes; keep that style.
- Report faithfully: separate what was run, what was not run, and what was skipped.

## Privacy
- The learner's InBody export (`InBody*.csv`/`.xls*`) and any body data are health data. They are gitignored and must never be committed, logged, or sent to an outside service.
- Tests, lessons and docs use synthetic data only, never values copied from the real file.
- Health-data handling rules (redaction, logging limits, InBody) are in CONTEXT.md: read it before touching `profile`, `energy`, `inbody` or logs.

## Commands
- Commands, CI and machine pitfalls are in skills: `go-checks` (`api/`), `web-checks` (`web/`), `run-dev` (start the app). Load the matching one before running anything.
- Run npm from inside `web/`, from a path with an upper-case drive letter (`C:\`).
- Never delete the Docker volume `api_pgdata` (not from this project).

## Code rules
- Every function has a doc comment that describes its arguments and return values (Go: a doc comment starting with the function name; TypeScript: JSDoc). Other comments still explain "why".
- Do not nest code: extract nested logic into separate functions.
- SQL uses `$n` placeholders only; never build it from input.
- Migrations are forward-only: never edit an applied file, add a new one.
- Integration tests delete data: use only a database whose name ends in `_test`.
- Never log the DSN, query strings or health data; never send internal error text to clients.
- Rules for `web/` UI and SonarQube are in [web/CLAUDE.md](web/CLAUDE.md): read it before writing code there.
