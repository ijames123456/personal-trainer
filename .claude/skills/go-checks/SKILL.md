---
name: go-checks
description: Go checks, CI jobs, race detector and database/integration-test commands for api/. Use before running or reporting any Go test, lint, migration or CI work, or after changing energy formulas or test vectors.
---

# Go checks (run in `api/`)

- Checks: `gofmt -l .` (must print nothing) · `go vet ./...` · `go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 run ./...` (pinned version, so results do not change with an installed `golangci-lint`) · `go test -count=1 ./...`
- CI (`.github/workflows/`): `go-ci.yml` has four jobs: `lint` (the checks above plus `go mod tidy -diff`), `test` (`go build` and `go test -race`, no Docker needed on the Linux runner), `vulncheck` (`govulncheck`) and `integration` (Postgres 17 service container, database `personal_trainer_test`); `codeql.yml` runs CodeQL for Go and the workflow files. Required checks on `master`: `lint`, `test`, `vulncheck`, `integration`, `web`. `api/go.mod` has `toolchain go1.26.12` because the pinned linter needs Go 1.26+ and CI uses `GOTOOLCHAIN=local`.
- Race detector: `go test -race -count=1 ./...` in the `golang` Docker image (command in README once it is tested).
- Database: `docker compose up -d` in `api/` (needs `api/.env`, copy `.env.example`); Postgres is on `127.0.0.1:55432`. Apply migrations with `go run ./cmd/migrate` (needs `DATABASE_URL`). Integration tests: set `TEST_DATABASE_URL` to a database ending in `_test`; unset means they skip.
- `-race` in Docker reaches the database through `host.docker.internal:55432` (not tried yet).
- The AI coach lives in `api/`, so it uses the Go commands above.
- `testdata/energy/vectors.json` is read by both `web/` and `api/` tests: after changing it or a formula, run both.
- No gcc: `-race` needs the Docker image above.
- Docker Desktop's daemon may be off: `docker run` fails with "failed to connect to the docker API"; start Docker Desktop before `-race`.
