# CONTEXT

The shared language and rules of the system. Use these names in code, the API and documents.

## Goal
A personal-trainer app that works on a phone (installable PWA), including in the gym without internet: log workouts, follow a training program, get calorie and protein targets from the user's body data, and later ask an AI coach. Data stays on the device first; the Go API syncs it later.

## Vocabulary (already in the code)

| Term | Meaning |
|---|---|
| **Exercise** | One movement the user can train, such as a squat: ID, Name, Group |
| **Muscle group** | `chest`, `back`, `legs`, `shoulders`, `arms` or `core` |
| **Service** | Use cases and business rules (`workout.Service`) |
| **Repository** | Storage interface, declared by its user (`workout.Repository`) |
| **Validation error** | A rule broke; names the field (`workout.ValidationError`) |
| **Profile** | The user's body data for the formulas: weight, height, birth year, sex, activity level, goal (`profile.Profile`) |
| **Sex (for formula)** | `male`, `female` or `unspecified`; used only by the energy formula |
| **Activity level** | `sedentary`, `light`, `moderate`, `active` or `very_active` (1–5) |
| **Goal** | `lose`, `maintain` or `gain` body weight |
| **BMR** | Energy used at rest, kcal per day |
| **TDEE** | Total daily energy expenditure: BMR times an activity multiplier |
| **Calorie target** | TDEE adjusted for the goal |
| **Energy estimate** | BMR, TDEE, calorie target and protein, each as low/point/high |
| **Warning code** | A fixed string naming a safety or accuracy rule that applied |
| **Draft** | An unfinished onboarding: the page and the raw form text (`web/src/profile`) |
| **Training preferences** | Optional answers: days per week, minutes, experience, equipment, injury tags |
| **Saved profile** | The finished onboarding on the device: body data and training preferences, never the estimate |
| **Measurement** | One InBody scan read from a CSV: time and numbers (`web/src/inbody`); stored on the device |
| **Extra column** | A number column of the export without a name in the app, kept under its header text |
| **Import error** | Why a file was refused: code, row, column; never the cell text |

| **Workout** | One training session on the device: start and finish time, optional source program, ordered entries (`web/src/workouts`) |
| **Workout entry** | One exercise inside a workout: exercise ID, name snapshot, optional target, sets |
| **Set** | One performed set: reps and weight in kg. The TypeScript type is `WorkSet`, because `Set` is a built-in |
| **Target** | Planned sets and a rep range |
| **User** | An account: ID `u_` + 32 hex, username, password hash (`auth.User`) |
| **Session** | One signed-in browser: a cookie token; the server keeps its SHA-256 |
| **Program** | A named template of planned exercises, each with a target. A weekly split is several programs |
| **Training consent** | The user's agreement to send finished workouts and programs to one account; separate from the profile consent |
| **Tombstone** | `{id, updatedAt}` of a deleted program, so another device deletes it too |

Coach is not in the code yet. Define it when work on it starts. `api/internal/workout` holds exercises, and the finished workouts and programs the server stores (lesson 12b); the web app syncs them (lesson 12c, `web/src/sync`).

## Domain rules
- Exercise name (pending approval): trimmed, not blank, valid UTF-8, no control characters, at most 100 runes (Unicode code points, not bytes). A Thai vowel or tone mark is its own rune, so "กี่" counts as 3.
- The group must be one of the known muscle groups (pending approval). An unknown group is a validation error, also when listing.
- Exercise IDs are `e_` + 32 lower-case hex digits (128 random bits). The server assigns one unless the signed-in caller sends it (lesson 12b); a sent ID only inserts, never overwrites. A malformed ID passed to `Get` is a validation error, never echoed in a message.
- `Save` is an upsert; `Create`, used for client IDs, is insert-only.

## Profile rules (lesson 4, approved; log entry in PROJECT_STATE_ARCHIVE)
- Bounds are inclusive: weight 30–300 kg, height 120–230 cm (finite numbers only: NaN and ±Inf are refused), birth year from `now.Year()-100` to `now.Year()-18`, so the age is 18–100 by year only.
- Sex is `male`, `female` or `unspecified` (case-sensitive; empty is invalid). Activity level is 1–5; 0 means "not set" and is invalid. Goal is `lose`, `maintain` or `gain`.
- Error field names are snake_case: `weight_kg`, `height_cm`, `birth_year`, `sex`, `activity_level`, `goal`. `profile.New` reports every bad field at once (`errors.Join`).
- Error messages and the `fmt`/slog output of `profile.Profile` and `profile.Input` never contain values (`Format`, `String`, `LogValue`). Limits: `fmt` cannot call methods on a value in an unexported field of another struct; `%p` and the `%w` of `fmt.Errorf` skip `Format`; slog resolves `LogValue` only on the top-level value and `JSONHandler` marshals exported fields, so `json.Marshal(Input)` and a slice, map or struct holding an Input leak. Never format or log a struct, slice or map that holds a Profile or an Input, and never pass one to `%p` or `%w`. Metric units only; the app stores the birth year, never a full birth date.
- `profile.New` takes `now` as an argument; the domain never reads the clock.

## Energy rules (lesson 6)
- The same formulas live in `web/src/energy` and `api/internal/energy`; `testdata/energy/vectors.json` (synthetic data) keeps them equal. Formulas and constants are not yet checked against their sources.
- Results are estimates, shown as ranges; no medical advice. Round only at the end; BMI rules compare the unrounded value.
- No deficit below BMI 18.5. The safety floor applies to the `lose` goal only and never raises a target above TDEE.
- Warnings are codes, in a fixed order; the UI owns the wording.
- Inputs and estimates are health data: never log or format them. Unlike `profile.Profile`, `energy.Estimate` has no redaction methods.

## Layer boundaries

| Package (under `api/`) | Owns | Must not |
|---|---|---|
| `internal/workout` | Domain, validation, use cases | Know about HTTP or the database |
| `internal/httpapi` | Routes, JSON shapes (DTOs), status codes, middleware | Hold business rules; send internal error text to clients |
| `internal/profile` | Profile domain, validation | Know about HTTP, the database or the formulas; put values in errors, `Format`, `String` or logs |
| `internal/auth` | Users, passwords, sessions, attempt limit | Know about HTTP or the database; put a password or token in an error or log |
| `internal/energy` | Energy formulas; imports only `profile` | Know about HTTP or the database; log an estimate |
| `internal/postgres` | SQL, `pgxpool`, migrations, `workout.Repository` for PostgreSQL | Hold business rules; put the DSN, SQL or values in errors |
| `cmd/server` | Wiring only: listener, `http.Server`, shutdown, choosing the repository | Hold rules or routes; run migrations |
| `cmd/migrate` | Wiring only: apply migrations, then exit | Hold rules |

Other layers are added with their lessons.

## API (lesson 2)
- `POST /exercises` (sign-in required, optional `id`) → 201, or 200 for a repeat, 409 for other content; `GET /exercises/{id}` → 200; `GET /exercises?group=` → 200 `{"items":[...]}`. JSON fields: `id`, `name`, `group`.
- Errors use `{"error":{"code","field"?,"message"}}`. A validation error also has `fields: [{field, message}]` with every broken field; `field` repeats the first. Codes: `validation` (400), `invalid_json` (400), `not_found` (404), `too_large` (413), `unsupported_media_type` (415), `canceled` (499, only when the request context is done, i.e. the client hung up; debug log only; any other `context.Canceled` is a 500), `internal` (500).
- Every `Service` and `Repository` method takes a `context.Context` first.
- Logs hold the route pattern, status, duration and request ID: never the URL, query, headers or body.

## Accounts and the stored profile (lesson 12a)
- `POST /auth/signup` (201, only with `ALLOW_SIGNUP=1`), `POST /auth/login` (200), `POST /auth/logout` and `/auth/logout-all` (204), `GET /me`, `POST /me/delete` `{password}` (204), `GET /me/profile`, `PUT /me/profile` (200 with the winning copy).
- More codes: `bad_credentials` and `unauthorized` (401), `forbidden` (cross-origin), `signup_closed` and `wrong_password` (403), `conflict` (409), `rate_limited` (429; per minute, in memory: 5 per address and name and 20 per address for sign-in, 5 for sign-up and account deletion).
- Username: 3-32 of `a-z 0-9 . _ -`, lower-cased. Password: 12-128 bytes, hashed with argon2id. No password reset and no e-mail.
- Session: random token in an `HttpOnly`, `SameSite=Lax` cookie, 30 days, extended by use. CSRF: `http.CrossOriginProtection`. The web app and `/api` must share one origin.
- The server holds only the six profile fields and `saved_at` (milliseconds) of the profile. Body fat, injuries, training answers and InBody stay on the device. Workouts and programs have their own API (below) and need their own consent in the web app.
- Conflict: the newer `saved_at` wins, a tie keeps the server copy, and a time more than one day ahead is refused.
- The device uploads only after the user agrees, and only to the account recorded in `sync_meta` (`{userId, profile, training}`; a record with only `userId` means profile). "Delete my data" clears that record and signs out; "Delete account" also removes the server data.

## Training log on the server (lesson 12b)
- `GET /me/workouts/ids`, `GET /me/workouts?id=` (at most 20), `POST /me/workouts` `{items}` (at most 20, 2 MiB; one result each: `created`, `exists`, `conflict`, `invalid`), `GET /me/programs`, `PUT /me/programs/{id}` (body `{name, items, updated_at, deleted}`, no `id`; 64 KiB; 200 with the winning copy).
- Only finished workouts, written once. The same ID with other content keeps the stored copy.
- Programs: the newer `updated_at` wins, a tie keeps the server copy; deletion is a tombstone `{id, updated_at, deleted: true}`.
- Every row is keyed by `(user_id, id)`; the owner comes from the session only. Times are at most one day ahead.
- Bounds equal the web app's (lesson 11). Names must already be trimmed. Entry and item keys are unique.
- The domain types carry the `json` tags: the stored `jsonb` document and the wire shape are one. Renaming a tag breaks stored data.
- These are personal data: never logged; `postgres` keeps only the SQLSTATE of a database error. Account deletion removes them.

## Training sync on the device (lesson 12c)
- Runs after a workout is finished, after a program is saved or deleted (both quiet), and on "Sync now". Never while a workout is in progress.
- Every upload and program `PUT` re-checks owner and consent first.
- Every write of downloaded data re-checks owner, consent and "no workout in progress" inside its own transaction.
- A program edit gets `max(now, previous + 1)`; a deletion leaves a tombstone in `deleted_programs` until the server has it.
- A workout dated more than a day ahead is not sent and is not changed; one that starts in the future is not downloaded yet.
- Sign-out, account deletion, "Delete my data" and withdrawing the consent cancel a running sync.
- Known limit: another tab signing in as another account between `GET /me` and an upload is not detected.

## Storage (lesson 3)
- `DATABASE_URL` empty: the server uses memory. Set: PostgreSQL. The server never migrates; `go run ./cmd/migrate` does.
- Migrations are embedded `internal/postgres/migrations/*.sql`, forward-only. A recorded SHA-256 makes an edited, already-applied file an error.
- The table keeps the domain rules as `CHECK`s too; the column is `muscle_group` (`group` is reserved in SQL). `id` is `COLLATE "C"` so the order matches Go.
- Integration tests run only with `TEST_DATABASE_URL`, and fail if the database name does not end in `_test`.

## Offline (lesson 7)
- The service worker (`web/src/sw.ts`) caches build files only. It has no route for `/api`, so API answers never enter Cache Storage.
- Data kept on the device goes to IndexedDB (`web/src/storage/db.ts`); upgrade steps are forward-only. It is not encrypted by the app. The `sync_meta` store (version 6) holds the account that may sync and its consents; `deleted_programs` (version 7) holds tombstones. The `profile` store (draft and saved profile) and the `inbody_measurements` store (version 4, keyed by measuring time) hold health data; the `workouts` and `programs` stores (version 5) hold personal data; the other stores hold exercise names.
- Network first: the device copy is used only for the `network` error. Any other error is shown. The exercise picker is the exception: it shows the device copy first, then the lists from the API.
- A new version waits for the user to press Reload.

## Onboarding (lesson 8)
- Page 1 is required, pages 2 and 3 can be skipped; "Not now" postpones the whole onboarding.
- The draft is saved 400 ms after a change. "Delete my data" removes the draft, the profile, the measurements, workouts, programs and tombstones in one transaction, not the exercise lists.
- `web/src/profile` must not import `web/src/api` (lint rule), and `console` is forbidden by lint. Only `web/src/sync` sends profile and training data, field by field (`sync/profileApi.ts`, `sync/trainingWire.ts`).
- The estimate is computed when shown, never stored.
- Metric units only; injuries are tags, no free text. The birth year is the Christian-era year in both languages.

## InBody import (lessons 9–10)
- Read in the browser only; nothing is sent. Saving happens only after the preview.
- Known columns are range-checked. Another column is kept only if every cell is a finite number, `-` or empty, and its header is not blank, repeated or over 100 characters; at most 100.
- Same time as a stored scan: equal values are not written; different values replace the whole record. Same time twice in a file with different values blocks the save.
- One import is one transaction. `web/src/inbody` must not import `web/src/api` (lint rule).
- Columns are found by header name (NFKC, trimmed), never by position. Date and weight are required; unknown columns are kept only as extra columns (see below), otherwise skipped.
- Limits: 1 MiB, 2,000 rows, UTF-8 only. `-` or an empty cell is `null`.
- Times are `yyyyMMddHHmmss` in Bangkok (+07:00, assumed); accepted from 2000 to one day ahead of now.
- One bad cell or row refuses the whole file; at most 20 errors are listed, with the total.
- Disagreeing lean mass and a repeated time are warnings, not errors (a repeated time with different values still blocks the save).

## Workout log and programs (lesson 11)
- Bounds are inclusive: reps 1–100 (whole), weight 0–500 kg in steps of 0.25 (0 = bodyweight), target sets 1–10 with `repsMin <= repsMax`. At most 30 entries per workout, 20 sets per entry, 30 items per program.
- A program name follows the Exercise name rules.
- IDs are made on the device (`w_`, `p_`, `k_` + 32 hex digits), so lesson 12 must accept client IDs.
- At most one workout is in progress, and it is the newest one. It is saved after every change. A workout without a set cannot be finished, only discarded; finishing drops entries without a set. Finished workouts are read-only.
- The exercise name is copied into entries and program items. The picker shows the exercises saved on the device at once and adds every muscle group's list from the API when it answers; the server's copy wins.
- Workouts and programs are personal data: never logged, cleared by "Delete my data" in the same transaction, and `web/src/workouts` must not import `web/src/api` (lint rule); it may read the exercise lists through `web/src/exercises`, which sends no personal data. Totals are computed when shown, never stored.

## Deployment (lesson 13)
- `deploy/compose.yaml` (project `personal-trainer-prod`): `db`, one-shot `migrate`, `api`, `caddy`. Only Caddy publishes ports; it serves the app and strips `/api` for the API, so there is one origin.
- `X-Forwarded-For` is believed only from `TRUSTED_PROXIES`, read from the right. IPv6 rate-limit keys are the /64.
- The server refuses to start while a migration is pending.
- The session cookie is `__Host-session` (`session` when `COOKIE_SECURE=0`).
- No access log; Caddy's error log drops the request; container logs rotate at 10 MB x 3.
- Backups are `pg_dump` encrypted with `age`; the private key never goes to the server.

## Languages
- The UI is Thai or English (`web/src/i18n`). The API stays English: the UI translates the error `code` and `field`, never the server's `message`.
- Stored and sent values (muscle group, codes) are the English identifiers; only labels are translated.
- `unavailable` is a client-made code: a 5xx answer without the error envelope.

## Planned direction (not built; decision log in PROJECT_STATE and PROJECT_STATE_ARCHIVE)
- `web/` is a React PWA that is offline-first: data lives in the browser first, and syncs to the API later.
- The InBody CSV export is read in the browser, never uploaded. Number columns are kept; text columns are dropped (they may identify a person).
- Calorie and protein numbers are estimates and are shown as ranges. The app gives no medical advice.
- The AI coach is written in Go as `api/internal/coach`, added after the Go and React lessons. There is no separate `agent/` service.

Decisions and their status are logged in [PROJECT_STATE.md](PROJECT_STATE.md).
