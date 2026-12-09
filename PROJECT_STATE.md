# PROJECT_STATE

> อัปเดตล่าสุด: 9 ธ.ค. 2026 · โดย: บทที่ 3

## Current
- Phase: Go backend (บทที่ 2 merge แล้วผ่าน PR #4; บทที่ 3 เขียนแล้วใน branch `worktree-lesson-03-postgres`, PR #7 เปิดแล้ว ผ่าน Opus review รอบ 1 และแก้แล้ว รอ Opus review รอบ 2)
- สถานะ: บทที่ 1–3 เขียนแล้ว (Claude ทำ Exercise ตามคำขอผู้เรียน); ยังไม่มี `web/`, `api/internal/coach`; CI เขียนแล้ว (PR #8) รันบน GitHub ยังไม่ได้
- หมายเหตุ: งานแก้ไฟล์ทำใน worktree `lesson-03-postgres`

## Decisions Log
| วันที่ | การตัดสินใจ | เหตุผล | สถานะ |
|---|---|---|---|
| 2026-12-09 | Capstone = แอป personal trainer: บันทึกการออกกำลังกาย, โปรแกรมฝึก, AI coach | ผู้เรียนเลือก | อนุมัติ 2026-12-09 |
| 2026-12-09 | Go + React; โครง `api/` + `web/` + `agent/` (agent เพิ่มทีหลัง); ผู้เรียนรู้ C#, Python, JS/TS | ผู้เรียนเลือก | อนุมัติ 2026-12-09; ส่วน `agent/` ถูกแทนโดยแถวถัดไป |
| 2026-12-09 | AI coach เขียนด้วย Go ที่ `api/internal/coach` (เปลี่ยนจาก `agent/` Python); ไม่มี service แยก | ผู้เรียนเลือก; ไม่ต้องมี service เพิ่ม เรียก `workout.Service` ได้ตรง | อนุมัติ 2026-12-09 (แทนแถว `agent/` ด้านบน) |
| 2026-12-09 | ไม่ผูกสัปดาห์ เรียงเป็นบท; ภาษาและกฎเอกสารเหมือนโปรเจกต์ต้นแบบ | ผู้เรียนเลือก | อนุมัติ 2026-12-09 |
| 2026-12-09 | PWA (React เว็บ) + offline-first + deploy `api/`; ไม่ทำ React Native/Expo | ใช้ที่ gym ได้โดยไม่มี Wi-Fi ที่บ้าน; ไม่มี Mac จึง build iOS เองไม่ได้ | อนุมัติ 2026-12-09 |
| 2026-12-09 | อ่าน CSV InBody ใน TypeScript ในเบราว์เซอร์ เก็บทุกคอลัมน์ (~50) ในเครื่อง | ข้อมูลสุขภาพไม่ออกจากเครื่อง | อนุมัติ 2026-12-09 |
| 2026-12-09 | เพศในสูตรมีตัวเลือก "ไม่ระบุ" (ค่ากลาง −78); BMR จาก InBody เสนอให้เลือก ไม่แทนอัตโนมัติ | ผู้เรียนเลือก | อนุมัติ 2026-12-09 |
| 2026-12-09 | TS เป็นตัวคำนวณ TDEE หลัก; Go ตรวจซ้ำด้วย test vector JSON เดียวกัน | offline-first ต้องคำนวณบนมือถือ | อนุมัติ 2026-12-09 (ภายในแผนฉบับที่ 4) |
| 2026-12-09 | ใช้ git/GitHub, PR ต่อบท, Opus review หลังเปิด PR, worktree, ลบ branch หลัง merge | เหมือนต้นแบบ | อนุมัติ 2026-12-09 (ยังไม่ได้สร้าง repo บน GitHub) |
| 2026-12-09 | กฎโค้ด: doc comment ทุกฟังก์ชัน, ห้าม nest, SonarQube ของ `web/`, กฎปลอดภัยทั่วไป | เลือกจากต้นแบบ | อนุมัติ 2026-12-09 |
| 2026-12-09 | คำสั่ง check/test/lint ตัดสินในบทที่ 1 | ยังไม่มีโค้ด | อนุมัติ 2026-12-09: gofmt, go vet, golangci-lint v2.15.0 (ปักเวอร์ชัน), go test -count=1, -race ใน Docker; อัปเดต CLAUDE.md แล้ว |
| 2026-12-09 | สูตร BMR/TDEE/macro/เพดานแคลอรี่ตาม ROADMAP หัวข้อ 3 | ข้อเสนอของ Opus | รออนุมัติ (ยังไม่ได้ตรวจกับแหล่งอ้างอิง) |
| 2026-12-09 | Exercise: ID `e_`+128 บิต, ชื่อ ≤ 100 ตัวอักษร, กลุ่มกล้ามเนื้อ 6 กลุ่ม, `Save` เป็น upsert, กลุ่มไม่รู้จักตอน list = validation error | ต้องเลือกกติกาเพื่อเขียนบทที่ 1 | รออนุมัติ |
| 2026-12-09 | API บทที่ 2: `POST /exercises`, `GET /exercises/{id}`, `GET /exercises?group=`; JSON `id/name/group`; ซอง error `{"error":{code,field,message}}`; list = `{"items":[]}`; body ≤ 16 KiB; `127.0.0.1:8080` ผ่าน `ADDR`; `Service`/`Repository` รับ `ctx` ตัวแรก | แผน Opus | อนุมัติ 2026-12-09 |
| 2026-12-09 | บทที่ 3: pgx v5 + pgxpool (ไม่ใช้ ORM/sqlc), migration runner เขียนเอง forward-only + SHA-256 + advisory lock, migrate ด้วยคำสั่งแยก `cmd/migrate` (server ไม่ migrate เอง), `DATABASE_URL` ว่าง = memory, DB `CHECK` + `COLLATE "C"`, compose `postgres:17` พอร์ต 127.0.0.1:55432 ชื่อโปรเจกต์ `personal-trainer`, contract test `repotest`, ยังไม่มี `created_at`/`updated_at` | แผน Opus | อนุมัติ 2026-12-09 (ผู้เรียนเลือกคำสั่งแยก และให้ถามก่อนถ้า `go` ใน `go.mod` เปลี่ยน; ไม่เปลี่ยน) |
| 2026-12-10 | CI ของ Go: `go-ci.yml` (lint/test/vulncheck), `codeql.yml`, `dependabot.yml`; actions ปักด้วย SHA; เพิ่ม `toolchain go1.26.12` ใน `api/go.mod` | golangci-lint v2.15.0 และ govulncheck ต้องใช้ Go 1.26+ แต่ setup-go ใช้ `GOTOOLCHAIN=local`; ตัด `paths:` filter เพราะ required check ที่ถูกข้ามทำให้ PR ค้าง | อนุมัติ 2026-12-10 (แผนผ่าน Opus review) |

## Verified Versions
| รายการ | เวอร์ชัน | ตรวจเมื่อ | แหล่ง |
|---|---|---|---|
| Go (ที่ใช้ทดสอบ) | go1.27.4 windows/amd64; `go.mod` = 1.25.0 | 2026-12-09 | `go version` บนเครื่องผู้เรียน |
| pgx | v5.13.0 (ตัวล่าสุดใน `go list -m -versions`); `go` ใน `go.mod` ยัง 1.25.0 | 2026-12-09 | `go get` + `go mod tidy` |
| PostgreSQL | 17.6 (image `postgres:17`) | 2026-12-09 | log ของ container |
| Node | v26.14.0 (ไม่ได้ใช้ในบทที่ 1) | 2026-12-09 | `node -v` |
| Docker | 29.10.1 | 2026-12-09 | `docker -v` |
| React, Vite, TypeScript, SDK ของ LLM (Go) | **ยังไม่ตรวจ** | — | ตรวจตอนเริ่มบทที่ใช้ |

## Done
- 2026-12-09: ตั้งโปรเจกต์: `git init`, commit แรก `316b395`, push ไป https://github.com/ijames123456/personal-trainer (public), `.gitignore` (กัน `InBody*.csv`), `.gitattributes`, เอกสาร 5 ไฟล์, memory 7 ไฟล์
- 2026-12-09: `api/internal/workout` (Exercise, Repository, MemoryRepository, Service, test): `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, `go test -count=1 ./...` ผ่าน
- 2026-12-09: Opus review commit แรก แล้วแก้ใน branch `review-fixes`: ข้อเท็จจริง TS ในบท, `rand.Read` ไม่คืน error, ตรวจชื่อ (UTF-8/ตัวควบคุม), `Get` ตรวจรูปแบบ ID, test เพิ่ม (ลำดับ, round trip, repo ล้ม, upsert, concurrent), `.gitignore` ไม่แยกตัวพิมพ์ใหญ่เล็ก, ลบชื่อรุ่น InBody; รอ Opus review ซ้ำ
- 2026-12-09: บทที่ 1 เขียนแล้ว; Exercise `ListByGroup` ทำโดย Claude ตามคำขอผู้เรียน (memory finish-lesson-and-teach)
- 2026-12-09: เปลี่ยน AI coach จาก Python เป็น Go (`api/internal/coach`): แก้ CLAUDE.md, CONTEXT.md, README.md, ROADMAP.md, PROJECT_STATE.md (เอกสารเท่านั้น ยังไม่มีโค้ด) ใน branch `worktree-coach-in-go`; แก้ตามผล Opus review (`.gitignore`, สถานะแถวเก่า)
- 2026-12-09: บทที่ 2 เขียนแล้ว: `api/internal/httpapi`, `api/cmd/server`, เพิ่ม `ctx` ใน `workout`, `lessons/02-...md`; Exercise `GET /exercises?group=` ทำโดย Claude ตามคำขอผู้เรียน (memory finish-lesson-and-teach)
- รันแล้ว 2026-12-09 (บทที่ 2): `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, `go test -count=1 ./...` ผ่าน 3 แพ็กเกจ, golangci-lint v2.15.0 = 0 issues, mutation 2 จุดทำให้ test ล้มจริง, รัน binary พอร์ต 18080 + `curl` ผ่าน
- 2026-12-09: PR #4 (บทที่ 2) ผ่าน Opus review 3 รอบ (รอบ 1: ข้อเท็จจริง `WriteTimeout` ในบท, test ที่ผ่านแบบผิด, `context.Canceled` → 499 แบบ debug, test ปิดสุภาพ; รอบ 2–3: 499 เฉพาะเมื่อ ctx ของ request หมดอายุ, test กรณี cancel ภายใน) แล้ว merge โดยผู้เรียนสั่ง; ผล ณ commit สุดท้าย `ee6d94a`: `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, `go test -count=1 ./...` ผ่าน 3 แพ็กเกจ, golangci-lint v2.15.0 = 0 issues; ลบ branch และ worktree แล้ว
- 2026-12-09: บทที่ 3 เขียนแล้ว: `api/internal/postgres` (Open, Migrate, ExerciseRepository, migration 0001–0002), `api/internal/workout/repotest`, `api/cmd/migrate`, `newRepository` ใน `cmd/server`, `api/compose.yaml`, `lessons/03-...md`; Exercise (migration 0002 + test) ทำโดย Claude ตามคำขอผู้เรียน
- รันแล้ว 2026-12-09 (บทที่ 3): `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, golangci-lint v2.15.0 = 0 issues, `go test -count=1 ./...` ผ่านทั้งแบบไม่ตั้งและตั้ง `TEST_DATABASE_URL` (DB `personal_trainer_test` ใน Docker), ด่าน `_test` FAIL เมื่อชื่อผิด, mutation 3 จุดทำให้ test ล้มจริง, `cmd/migrate` สองครั้ง, EXPLAIN, smoke test พอร์ต 18080 (ข้อมูลอยู่หลัง restart, 404, log ไม่มีรหัสผ่าน)
- 2026-12-10: เปิด branch protection บน `master` (ต้องผ่าน PR, 0 approval, ห้าม force-push/ลบ branch, `enforce_admins` ปิด); เขียน CI ใน branch `worktree-ci-go` — รันในเครื่องแล้ว: `gofmt -l .` ว่าง, `go mod tidy -diff` ผ่าน, `go vet`, `go build`, `go test -count=1` ผ่าน; ยังไม่ได้รัน: workflow จริงบน GitHub, `-race`/golangci-lint/govulncheck ในเครื่อง, ตรวจ YAML syntax; ยังไม่ได้ตั้ง required status checks (ทำหลัง check เขียวบน PR และผู้เรียนยืนยัน)

## In Progress
- บทที่ 1–3: ผู้เรียนอ่านบทและตอบ Knowledge Check
- บทที่ 3: PR #7 (commit `aea983b`) Opus review รอบ 1: 0 บั๊กร้ายแรง; แก้แล้ว: error ของ repository รั่ว user/database/host เมื่อ DB ล่มหลังเริ่ม (เพิ่ม `dbError` + test), test cancel ให้ยกเลิกระหว่าง query จริง, test changed-file ตรวจข้อความ, ลบ test นับ 2 แถวที่ผูกเลข, ปรับคำอธิบาย `COLLATE "C"` ในบท; Opus review รอบ 2: 0 บั๊กร้ายแรง แก้แล้ว (test ว่า context error รอดผ่าน repository, helper `assertNoLeak` ลดการซ้อน, คำอธิบาย `ErrConnect`, ข้อจำกัดในบท: error เครือข่ายกลางคันยังมี host:port และกิ่งเก็บ context ภายใน `dbError` ยังไม่มี test ที่เข้าถึง); Opus review รอบ 3: 0 บั๊กร้ายแรง; แก้ nit 2 ข้อ และเพิ่ม `TestDBErrorKeepsContextCause` ที่ครอบคลุมกิ่ง context ของ `dbError` (ปิดกิ่งแล้ว test ล้ม) แทนข้อจำกัดเดิม; ยังเหลือเฉพาะ error เครือข่ายกลางคันที่มี host:port; ยังไม่ได้ส่งรอบ 4
- คำถามที่ยังเปิด: server ควรล้มทันทีถ้า DB ยังไม่ได้ migrate (ตอนนี้เริ่มได้ แล้วทุก request ได้ 500) หรือไม่
- ยังไม่ได้รัน: `go test -race` (ต้องใช้ Docker + `host.docker.internal`), Ctrl+C จริงบนเทอร์มินัล, พอร์ต 8080 ว่างหรือไม่, CI
- เครื่องนี้มี Docker volume `api_pgdata` (Postgres 16, ไม่ใช่ของโปรเจกต์นี้) ห้ามลบ; ตอนรัน `docker compose up` ครั้งแรกด้วยชื่อโปรเจกต์ `api` Compose สร้างใหม่ container `api-db-1` ซึ่งล้มเพราะ volume เก่า (container นั้นมาจากการรันของ Claude เอง แล้วลบทิ้ง); volume ไม่ถูกแตะ
- container `personal-trainer-db-1` ยังรันอยู่ และ `api/.env` (gitignored) มีรหัสผ่านสำหรับเครื่องนี้

## Next
- บทที่ 4: Profile domain (Go)

## Open Questions
- Auth ข้ามโดเมนระหว่าง `web/` กับ `api/` ที่ deploy (cookie หรือแบบอื่น)
- Deploy `api/` ที่ไหน
- HTTPS สำหรับทดสอบ PWA บน iPhone จริง (deploy หรือ tunnel)
- iOS ลบข้อมูล IndexedDB เมื่อไม่ได้ใช้นานหรือไม่ และจะรับมืออย่างไร
- ลบโปรไฟล์และข้อมูลวัดทั้งหมดได้หรือไม่ (เสนอ: ต้องมี)
- อาการบาดเจ็บ: แท็กอย่างเดียว หรือมีข้อความอิสระ (≤ 500 ตัวอักษร)
- เพดานแคลอรี่และโปรตีนให้ผู้ใช้แก้เองได้หรือไม่
- ไฟล์ InBody บอกเขตเวลาหรือไม่ (ตอนนี้สันนิษฐาน Asia/Bangkok)
- ชื่อหัวคอลัมน์ไทยของ InBody รุ่นอื่นต่างกันหรือไม่

## Known Issues
- ไม่มี (ยังไม่มีผู้ใช้หรือ server)

## File Map
| ไฟล์ | หน้าที่ |
|---|---|
| `CLAUDE.md` | กติกาการทำงานและกฎโค้ด |
| `CONTEXT.md` | คำศัพท์ กฎโดเมน ขอบเขต layer |
| `PROJECT_STATE.md` | ไฟล์นี้ |
| `ROADMAP.md` | แผนบท onboarding/TDEE/InBody และความเสี่ยง |
| `README.md` | ภาพรวมและวิธีรัน |
| `lessons/01-go-fundamentals-and-toolchain.md` | บทที่ 1 |
| `lessons/02-net-http-context-middleware.md` | บทที่ 2 |
| `api/internal/workout/` | โดเมน Exercise (`exercise.go`, `repository.go`, `memory.go`, `service.go`, `service_test.go`) |
| `api/internal/httpapi/` | ชั้น HTTP (`server.go`, `exercises.go`, `json.go`, `errors.go`, `middleware.go`, `server_test.go`) |
| `api/cmd/server/` | `main.go` wiring + ปิดสุภาพ + เลือก repository, `main_test.go` |
| `api/cmd/migrate/` | `main.go` สั่ง apply migration |
| `api/internal/postgres/` | `postgres.go`, `migrate.go`, `exercises.go`, `migrations/*.sql`, test (unit + integration) |
| `api/internal/workout/repotest/` | `contract.go` contract test ของ Repository |
| `api/compose.yaml`, `api/.env.example` | Postgres 17 สำหรับเครื่องนี้ |
| `lessons/03-postgres-pgx-migrations.md` | บทที่ 3 |
| `InBody-*.csv` | ข้อมูลส่วนตัวของผู้เรียน อยู่ใน `.gitignore` ห้าม commit |
