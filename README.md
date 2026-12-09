# Personal Trainer

A personal-trainer app for the phone: workout log, training programs, calorie targets from body data, and later an AI coach. It is a learning project; the plan is in [ROADMAP.md](ROADMAP.md) (in Thai).

**Status:** early. The Go API has a domain package (`api/internal/workout`) and an HTTP layer (`api/internal/httpapi`, `api/cmd/server`) with an in-memory repository. There is no web app, no database and no AI coach yet.

## Layout

| Folder | Content | State |
|---|---|---|
| `api/` | Go API, later with the AI coach (`internal/coach`) | domain + HTTP, in-memory data |
| `web/` | React PWA, offline-first | not started |
| `lessons/` | The lessons in order (in Thai) | lessons 1-2 |

## Run the tests

Requires Go 1.25 or later. `api/go.mod` has a `toolchain go1.26.12` line: CI and the pinned linter need Go 1.26+, and Go downloads it for you when `GOTOOLCHAIN=auto`.

```bash
cd api
go test -count=1 ./...
```

## Run the server

Data is kept in memory and lost on exit. The server listens on `127.0.0.1:8080`; set `ADDR` to change it.

```bash
cd api
go run ./cmd/server
curl -X POST localhost:8080/exercises -H "Content-Type: application/json" -d '{"name":"Squat","group":"legs"}'
curl "localhost:8080/exercises?group=legs"
```

## More documents

- [CONTEXT.md](CONTEXT.md): vocabulary, domain rules and package boundaries
- [PROJECT_STATE.md](PROJECT_STATE.md): progress, decisions and open questions (in Thai)
- [lessons/](lessons/): the lessons in order (in Thai)
