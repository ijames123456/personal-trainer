# Personal Trainer

A personal-trainer app for the phone: workout log, training programs, calorie targets from body data, and later an AI coach. It is a learning project; the plan is in [ROADMAP.md](ROADMAP.md) (in Thai).

**Status:** planning. There is a small Go domain package (`api/internal/workout`: exercises, validation, in-memory repository, tests). There is no web app, no database and no AI coach yet.

## Layout

| Folder | Content | State |
|---|---|---|
| `api/` | Go API, later with the AI coach (`internal/coach`) | domain package only |
| `web/` | React PWA, offline-first | not started |
| `lessons/` | The lessons in order (in Thai) | lesson 1 |

## Run the tests

Requires Go 1.25 or later.

```bash
cd api
go test -count=1 ./...
```

## More documents

- [CONTEXT.md](CONTEXT.md): vocabulary, domain rules and package boundaries
- [PROJECT_STATE.md](PROJECT_STATE.md): progress, decisions and open questions (in Thai)
- [lessons/](lessons/): the lessons in order (in Thai)
