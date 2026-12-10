---
name: run-dev
description: How to start the API, web dev server and database on this Windows machine (ports, proxy, scripts/dev.sh, Docker). Use when running or smoke-testing the app.
---

# Run the app locally

- Dev: `web/` calls `/api/...` and Vite proxies it to the Go API (`API_TARGET`, default `http://127.0.0.1:8080`), so there is no CORS yet. `npm run dev` listens on `localhost`, so use `localhost`, not `127.0.0.1`, in `curl`.
- Database: `docker compose up -d` in `api/` (needs `api/.env`, copy `.env.example`); Postgres is on `127.0.0.1:55432`. Apply migrations with `go run ./cmd/migrate` (needs `DATABASE_URL`). Integration tests: set `TEST_DATABASE_URL` to a database ending in `_test`; unset means they skip.
- Run `scripts/*.sh` with Git Bash, not the WSL `bash`. `scripts/dev.sh` starts the API and the web dev server together (stops both on SIGTERM or when one exits; Ctrl+C in a real terminal not tried yet); it runs the built binary and `node` directly because `go run` and `npm run` leave child processes behind when killed from Git Bash.
- The server defaults to `127.0.0.1:8080` (set `ADDR` to change it). Whether 8080 is free on this machine is not checked; the lesson 2 smoke test used 18080.
- Docker Desktop's daemon may be off: `docker run` fails with "failed to connect to the docker API"; start Docker Desktop before `-race`.
- This machine already has a Docker volume `api_pgdata` (Postgres 16, not from this project). `api/compose.yaml` sets `name: personal-trainer` so it does not collide; never delete `api_pgdata`.
- Other ports and limits: add them here when found.
