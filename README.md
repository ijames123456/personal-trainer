# Personal Trainer

A personal-trainer app for the phone: workout log, training programs, calorie targets from body data, and later an AI coach. It is a learning project; the plan is in [ROADMAP.md](ROADMAP.md) (in Thai).

**Status:** early. The Go API has two domain packages (`api/internal/workout`, `api/internal/profile`), the energy formulas (`api/internal/energy`, mirrored in `web/src/energy`) and accounts and sessions (`api/internal/auth`), an HTTP layer (`api/internal/httpapi`, `api/cmd/server`) and two repositories: in-memory, and PostgreSQL (`api/internal/postgres`, selected by `DATABASE_URL`). The web app (`web/`) has exercises, onboarding, InBody import, a workout log, programs, and an account that keeps a copy of the profile on the server. The API also stores workouts and programs, which the web app does not sync yet. There is no AI coach yet.

## Layout

| Folder | Content | State |
|---|---|---|
| `api/` | Go API, later with the AI coach (`internal/coach`) | domain + HTTP, in-memory or PostgreSQL data |
| `web/` | React PWA, offline-first | Vite + React + TypeScript PWA: onboarding, Exercise page (opens offline) |
| `testdata/` | Test vectors shared by Go and TypeScript | energy formulas |
| `lessons/` | The lessons in order (in Thai) | lessons 1-12b and 13 |

## Run the tests

Requires Go 1.26 or later to build and test. The pinned lint and `govulncheck` commands need Go 1.26+: `api/go.mod` has a `toolchain go1.26.12` line, and Go downloads it for you when `GOTOOLCHAIN=auto`.

```bash
cd api
go test -count=1 ./...
```

## Run the server

Data is kept in memory and lost on exit. The server listens on `127.0.0.1:8080`; set `ADDR` to change it. Sign-up is closed unless `ALLOW_SIGNUP=1` (`scripts/dev.sh` sets it). The session cookie is `Secure`; `COOKIE_SECURE=0` turns that off for development only.

```bash
cd api
ALLOW_SIGNUP=1 COOKIE_SECURE=0 go run ./cmd/server
# In a second terminal. Creating needs a session: sign up once.
curl -c /tmp/pt-cookies.txt -X POST localhost:8080/auth/signup -H "Content-Type: application/json" -d '{"username":"demo","password":"a-long-demo-password"}'
curl -b /tmp/pt-cookies.txt -X POST localhost:8080/exercises -H "Content-Type: application/json" -d '{"name":"Squat","group":"legs"}'
curl "localhost:8080/exercises?group=legs"
```

## Run with PostgreSQL

Needs Docker. Without `DATABASE_URL` the server uses memory. Migrations are a separate command; the server never runs them.

```bash
cd api
cp .env.example .env            # then change the password
docker compose up -d            # Postgres on 127.0.0.1:55432
export DATABASE_URL="postgres://pt:<password>@127.0.0.1:55432/personal_trainer?sslmode=disable"
go run ./cmd/migrate
go run ./cmd/server
```

Integration tests run only when `TEST_DATABASE_URL` is set, and the database name must end in `_test` (the compose file creates `personal_trainer_test`).

## Run the web app

Needs Node 24 or later. The dev server forwards `/api/*` to the Go API (default `http://127.0.0.1:8080`; set `API_TARGET` to change it). Start the API first.

```bash
cd web
npm ci
npm run dev        # http://localhost:5173
npm run lint && npm run typecheck && npm test && npm run build
```

The dev server runs **without** a service worker. To try offline mode and installing, use the built app, then stop the API and the preview server and reload:

```bash
cd web
npm run build && npm run preview   # http://localhost:4173
```

Service workers need `https://` or `localhost`, so a phone on `http://<LAN-IP>` gets none.

## Run both (API + web)

With Git Bash, from the repository root:

```bash
scripts/dev.sh     # API on 127.0.0.1:8080, web on http://localhost:5173
```

It stops both when one of them exits or when it gets SIGTERM (Ctrl+C is meant to do the same, but it has not been tried in a real terminal yet). It runs `npm ci` if `web/node_modules` is missing, and fails if port 5173 is busy. `DATABASE_URL` empty means the memory store; the script does not start Docker or run migrations. `ADDR` (`host:port`) changes the API address; the web proxy follows it, with an empty or wildcard host (`0.0.0.0`, `[::]`) replaced by `127.0.0.1`. Set `API_TARGET` to point the proxy somewhere else.

## Deploy

`deploy/` runs the whole app behind HTTPS with Docker Compose: copy `deploy/.env.example` to `deploy/.env`, then `docker compose -f deploy/compose.yaml up -d --build`. Server setup, backups and the iPhone checks are in [lesson 13](lessons/13-deploy-https.md).

## More documents

- [CONTEXT.md](CONTEXT.md): vocabulary, domain rules and package boundaries
- [PROJECT_STATE.md](PROJECT_STATE.md): progress, decisions and open questions (in Thai)
- [lessons/](lessons/): the lessons in order (in Thai)
- [PROJECT_STATE_ARCHIVE.md](PROJECT_STATE_ARCHIVE.md): finished work and older decisions (in Thai)
- [DESIGN.md](DESIGN.md): look and shared components of `web/`
