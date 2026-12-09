---
id: 03-postgres-pgx-migrations
phase: go-backend
title: "PostgreSQL ด้วย pgx: connection pool, SQL แบบ $n, migration แบบ forward-only"
tier: must
estimated_hours: 4
prerequisites: ["02-net-http-context-middleware"]
outcome: "Exercise ถูกเก็บใน PostgreSQL ผ่าน workout.Repository โดยไม่แก้ workout และ httpapi; มี migration runner ที่ปฏิเสธไฟล์ที่ถูกแก้หลัง apply; integration test ใช้ contract test ชุดเดียวกับ Memory; อธิบายได้ว่า pgxpool ต่างจาก DbContext อย่างไร"
tested_with: "go1.27.4 windows/amd64 (go.mod ตั้ง go 1.25.0) · pgx v5.13.0 · postgres:17 (Docker) · golangci-lint v2.15.0 ผ่าน · go test -race: ไม่ได้รัน"
last_verified: 2026-12-09
---

# บทที่ 3 — PostgreSQL ด้วย `pgx`

บทที่ 1–2 เขียน `workout.Repository` เป็น interface และใช้ `MemoryRepository` เก็บข้อมูล บทนี้เพิ่ม implementation ตัวที่สองที่เก็บลง PostgreSQL **โดยไม่แก้ `workout` และ `httpapi` สักบรรทัด** นี่คือผลตอบแทนของการให้ผู้ใช้ประกาศ interface

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `gofmt -l .` (ไม่แสดงไฟล์), `go vet ./...` | ✅ |
| `go test -count=1 ./...` โดยไม่ตั้ง `TEST_DATABASE_URL` (integration ถูก skip) | ✅ |
| `go test -count=1 ./...` โดยตั้ง `TEST_DATABASE_URL` ไปที่ `personal_trainer_test` ใน Docker (`postgres:17`) | ✅ ผ่านทุกแพ็กเกจ |
| `golangci-lint` v2.15.0 (0 issues) | ✅ |
| ตั้ง `TEST_DATABASE_URL` ไปที่ DB ชื่อไม่ลงท้าย `_test` → test ต้อง FAIL | ✅ ล้มด้วย `database name must end in _test` |
| ทดสอบว่า test จับได้จริง 3 จุด: ลบ `ORDER BY id`, ปิดการแปลง `ErrNoRows`, ปิดการเทียบ checksum → `list_filters_and_orders`, `get_unknown_is_not_found`, `TestMigrateRefusesAChangedFile` ล้มตามลำดับ แล้วคืนโค้ดเดิม | ✅ |
| `go run ./cmd/migrate` สองครั้ง, `schema_migrations` มี 2 แถว, `EXPLAIN` ใช้ index | ✅ |
| รัน server พอร์ต 18080 + `DATABASE_URL`: POST → ปิด → เปิดใหม่ → GET เจอข้อมูลเดิม, id ไม่มีอยู่ → 404, log ไม่มีรหัสผ่าน | ✅ |
| `go test -race` | ⏭️ ไม่ได้รัน (ต้องใช้ Docker image `golang` และเชื่อม DB ผ่าน `host.docker.internal`) |
| Ctrl+C จริง, พอร์ต 8080, CI | ⏭️ ไม่ได้ลอง |

## 1. Learning Objectives

1. เปิด `pgxpool.Pool`, ตรวจด้วย `Ping`, ปิดตอน shutdown และอธิบายได้ว่าทำไมมี pool เดียวทั้ง process
2. เขียน SQL ด้วย `$n` เท่านั้น, ใช้ upsert (`ON CONFLICT DO UPDATE`), แปลง `pgx.ErrNoRows` เป็น `workout.ErrNotFound`
3. ใช้ `pgx.CollectRows` + `RowToStructByName` อ่านแถวเป็น struct
4. เขียน migration runner แบบ forward-only: `embed.FS`, checksum, advisory lock, transaction
5. สลับ implementation หลัง interface โดยไม่แตะโค้ดชั้นอื่น
6. เขียน integration test ที่ skip เมื่อไม่มี DSN, ปฏิเสธ DB ที่ชื่อไม่ลงท้าย `_test`, และใช้ contract test ชุดเดียวกับ Memory

## 2. เทียบกับที่รู้จัก

| เรื่อง | C# | Python | **Go** |
|---|---|---|---|
| Driver | Npgsql (`NpgsqlCommand`) | psycopg 3 | `pgx` |
| อ่านแถวเป็น object | Dapper `Query<T>` | `fetchall()` + dataclass | `pgx.CollectRows(rows, pgx.RowToStructByName[T])` |
| ORM | EF Core `DbContext` (unit of work, change tracking) | SQLAlchemy Session | **ไม่มี** `pgxpool.Pool` เป็นแค่ pool ไม่ใช่ `DbContext` |
| Pool | Npgsql ทำให้เองตาม connection string | `psycopg_pool.ConnectionPool` | `pgxpool.Pool` ที่สร้างเองและส่งต่อด้วยมือ |
| Placeholder | `@name` | `%s` | `$1`, `$2` |
| Transaction | `using var tx` | `with conn.transaction()` | `pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {...})` |
| รหัส error ของ DB | `PostgresException.SqlState` | `e.sqlstate` | `errors.As(err, &pgErr)` แล้วดู `pgErr.Code` |
| Migration | EF Migrations / Alembic (มี Up/Down) | Alembic | runner ของเรา ใกล้ **Flyway**: forward-only + checksum |

## 3. โค้ดที่เพิ่ม

```
api/
  compose.yaml                      Postgres 17 สำหรับเครื่องนี้ (พอร์ต 127.0.0.1:55432)
  compose/initdb/01-test-database.sql   สร้าง personal_trainer_test (ไม่ใช่ migration)
  .env.example                      ตัวอย่างรหัสผ่านและ URL (.env จริงอยู่ใน .gitignore)
  cmd/migrate/main.go               สั่ง apply migration (wiring เท่านั้น)
  cmd/server/main.go                newRepository: DATABASE_URL ว่าง = memory, มี = Postgres
  internal/postgres/
    postgres.go                     Open (pool + Ping, error ไม่มี DSN)
    migrate.go                      Migrate + migrations/*.sql (embed)
    exercises.go                    ExerciseRepository
  internal/workout/repotest/contract.go   contract test ที่ทุก Repository ต้องผ่าน
```

`workout` ไม่รู้จัก `postgres` และ `httpapi` ไม่รู้จัก SQL ตามตารางขอบเขตใน CONTEXT.md

## 4. Schema และ migration

`0001_create_exercises.sql` สร้างตารางเดียว มี 3 เรื่องที่ควรรู้:

- คอลัมน์ชื่อ `muscle_group` เพราะ `group` เป็นคำสงวนของ SQL
- `id ... COLLATE "C"`: `ORDER BY id` เทียบเป็นไบต์เหมือน `sort.Slice` บน string ของ Go ถ้าใช้ locale collation ของ DB ลำดับอาจต่างจาก `MemoryRepository` ตอนนี้ `CHECK` จำกัด id เป็น `e_` + เลขฐานสิบหกตัวเล็ก ซึ่ง collation ทั่วไป (เช่น `en_US.utf8`) เรียงเหมือนไบต์อยู่แล้ว จึงเป็นเครื่องกันไว้เผื่อรูปแบบ id เปลี่ยนในอนาคต ไม่ใช่สิ่งที่ test ปัจจุบันจับได้
- `CHECK` (รูปแบบ id, ความยาวชื่อ, 6 กลุ่ม) ซ้ำกับ `Validate` ในโดเมน เป็นด่านที่สองเผื่อมีโค้ดอื่นเขียน SQL ตรง ข้อเสีย: เพิ่มกลุ่มใหม่ต้องมี migration ใหม่

runner (`migrate.go`) ทำงานใน transaction เดียว: ล็อกด้วย `pg_advisory_xact_lock` (runner สองตัวพร้อมกันจะรอกัน) → สร้าง `schema_migrations` ถ้ายังไม่มี → ไล่ไฟล์ตามชื่อ: ถ้า apply แล้วต้อง checksum ตรงเดิม ไม่เช่นนั้น error `changed after it was applied; add a new file instead` ถ้ายังไม่ apply ให้รันแล้วบันทึก DDL ของ Postgres อยู่ใน transaction ได้ ถ้าไฟล์ใดล้ม ทั้งหมดย้อนกลับ

ข้อจำกัด: ไม่มี CLI, และ `CREATE INDEX CONCURRENTLY` ใช้ไม่ได้ (รันใน transaction ไม่ได้) งานจริงที่ใหญ่ขึ้นมักใช้ goose หรือ golang-migrate แต่การเขียนเองครั้งหนึ่งสอน `embed`, transaction และ lock

## 5. ประเด็นที่ควรอ่านในโค้ด

1. **Pool หนึ่งตัวต่อ process** สร้างตอนเริ่มใน `newRepository` ปิดตอนจบด้วย `defer closeRepo()` เทียบ `NpgsqlDataSource` ที่เป็น singleton ไม่สร้างต่อ request
2. **`$n` เสมอ** ถ้าชื่อ exercise คือ `x'); DROP TABLE exercises; --` การต่อสตริงด้วย `Sprintf` จะรัน SQL นั้น ส่วน `$1` ส่งค่าแยกจากคำสั่ง ไม่มีทางถูกตีความเป็น SQL
3. **`ErrNoRows` → `ErrNotFound`** ใน `Get` ทำให้ `httpapi` ยังตอบ 404 โดยไม่รู้ว่าข้างล่างคือ SQL
4. **context ลงถึง query** query ที่ถูกยกเลิก**ระหว่างรันบน server** (`pg_sleep`) คืน error ที่ `errors.Is(err, context.Canceled)` ยังจริง (มี test) เส้นทาง 499 ของบทที่ 2 จึงทำงานต่อโดยไม่แก้
5. **error ไม่รั่ว DSN** error ของ pgx ตอน parse มี connection string (ปิดรหัสผ่านแล้ว) และตอนเชื่อมต่อมี user/host/database `Open` จึงคืน `ErrInvalidURL` / `ErrConnect` ที่เป็นข้อความคงที่ (ไม่ wrap error เดิม) ส่วนตอนรันถ้า DB ล่มหลังเริ่ม server `Save`/`Get`/`ListByGroup` จะได้ connect error ของ pgx ที่มี user/database/host และ `httpapi` log error ตามที่ได้รับ จึงมี `dbError` แปลงเป็น `ErrConnect` (เก็บ `context.Canceled`/`DeadlineExceeded` ไว้) test ใส่รหัสผ่าน/user/host/DB ปลอมแล้วตรวจว่าไม่โผล่ใน error ทั้งสองทาง และตอน review พบว่าถ้าปิดการแปลงนี้ข้อมูลรั่วจริง ข้อจำกัด: ถ้า DB ตายกลางคันบน connection ที่เปิดอยู่แล้ว error เครือข่ายของ pgx (เช่น `write tcp ...`) ยังผ่านไปตามเดิมและมี host:port แต่ไม่มี user, รหัสผ่านหรือชื่อ DB ส่วนกิ่งของ `dbError` ที่เก็บ context error ไว้ภายใน connect error มี test (`TestDBErrorKeepsContextCause`) และปิดกิ่งนั้นแล้ว test ล้มจริง
6. **contract test** `repotest.Run` เป็นชุดตรวจเดียวที่ Memory และ Postgres ต้องผ่าน เทียบกับ abstract test class ของ xUnit ที่แต่ละ implementation สืบทอด อยู่ใน package แยกเพราะ `repotest` import `workout` และ test ของ Memory ต้องเป็น `package workout_test` เพื่อเลี่ยง import cycle
7. **เลือก storage ตอนเริ่ม** `DATABASE_URL` ว่าง = Memory (`go run` ยังใช้ได้โดยไม่มี Docker) ไม่ว่าง = Postgres server **ไม่ migrate เอง**: schema เปลี่ยนด้วยคำสั่ง `go run ./cmd/migrate` ที่จงใจสั่ง

## 6. รันบนเครื่อง (Windows + Docker)

Docker Desktop ต้องเปิดอยู่ (ถ้าปิดจะได้ "failed to connect to the docker API")

```powershell
cd api
Copy-Item .env.example .env          # แล้วแก้รหัสผ่านใน .env
docker compose up -d
$env:DATABASE_URL = "postgres://pt:<รหัสผ่าน>@127.0.0.1:55432/personal_trainer?sslmode=disable"
go run ./cmd/migrate
go run ./cmd/server
```

รัน integration test (ฐานข้อมูลชื่อ `_test` เท่านั้น เพราะ test ลบข้อมูล):

```powershell
$env:TEST_DATABASE_URL = "postgres://pt:<รหัสผ่าน>@127.0.0.1:55432/personal_trainer_test?sslmode=disable"
go test -count=1 ./...
```

`sslmode=disable` ใช้ได้เพราะพอร์ตเปิดเฉพาะ loopback

## 7. Common Mistakes

- ต่อสตริง SQL ด้วย `fmt.Sprintf` แทน `$n`
- เปิด pool ใหม่ทุก request (ใช้ connection หมด)
- แก้ไฟล์ migration ที่ apply แล้ว: runner จะปฏิเสธ ต้องเพิ่มไฟล์ใหม่
- รัน test กับฐานข้อมูลที่ใช้พัฒนา: จึงมีด่าน `_test` ที่ FAIL ไม่ใช่ skip
- log DSN หรือ wrap error ของ pgx ตรง ๆ ลง log
- `ORDER BY` โดยไม่สนใจ collation
- init script ใน `compose/initdb` รันเฉพาะ volume ว่าง ถ้า `personal_trainer_test` ไม่มี ต้อง `docker compose down -v` ซึ่ง**ลบข้อมูลใน volume**
- ปล่อยชื่อโปรเจกต์ของ compose เป็นค่าเริ่มต้น (ชื่อโฟลเดอร์ `api`) แล้วชนกับ container/volume ของโปรเจกต์อื่นในเครื่อง ตอนทำบทนี้พบ volume `api_pgdata` ที่เป็น Postgres 16 เดิมอยู่ จึงตั้ง `name: personal-trainer` ใน `compose.yaml` และไม่แตะ volume เดิม

## 8. Exercise

เพิ่ม migration `0002_index_exercises_group.sql`: `CREATE INDEX exercises_group_id_idx ON exercises (muscle_group, id);` เป็น**ไฟล์ใหม่** เกณฑ์ผ่าน: (1) `Migrate` apply เฉพาะ `0002` และรันซ้ำไม่ทำอะไร (2) แก้ `0001` ชั่วคราวแล้ว runner ปฏิเสธ (3) ดู `EXPLAIN` ของ query รายการ (4) test ว่า `schema_migrations` มี 2 แถว

**เฉลย (ทำแล้วใน `api/`):** ไฟล์ `internal/postgres/migrations/0002_index_exercises_group.sql`, `TestMigrateTwiceIsANoOp` (ข้อ 1 และ 4: จำนวนแถวใน `schema_migrations` เท่าจำนวนไฟล์ ไม่ผูกกับเลข 2) และ `TestMigrateRefusesAChangedFile` (ข้อ 2 ตรวจข้อความ error ด้วย) `EXPLAIN` ที่รันจริงเลือก `Bitmap Index Scan on exercises_group_id_idx` แม้แถวน้อย ตัว planner ตัดสินจากสถิติของตาราง ข้อมูลน้อยมากอาจเลือก Seq Scan ซึ่งก็ถูกต้อง

## 9. Knowledge Check

1. `pgxpool.Pool` ต่างจาก EF `DbContext` อย่างไร และทำไมมี pool เดียวต่อ process
2. ทำไมใช้ `$1` ไม่ใช้ `Sprintf`? ยกตัวอย่าง injection ด้วยชื่อ exercise
3. ทำไม runner เก็บ checksum และถ้าต้องแก้ migration ที่ apply แล้วต้องทำอย่างไร
4. ทำไม `httpapi` ยังตอบ 404 และ 499 ได้โดยไม่แก้? ไล่เส้นทางของ `ErrNoRows` และ `context.Canceled`
5. ทำไมชื่อ DB ของ test ต้องลงท้าย `_test` และทำไมผิดแล้ว Fatal ไม่ใช่ Skip
6. ทำไม `id` ใช้ `COLLATE "C"`
7. ทำไมมี `CHECK` ใน DB ทั้งที่ `Validate` ตรวจกฎเดียวกันแล้ว

**เฉลย**
1. `Pool` เป็นแค่ชุด connection ที่ใช้ซ้ำ ไม่มี change tracking หรือ unit of work เหมือน `DbContext` สร้างครั้งเดียวเพราะการเปิด connection แพง และ pool ต่อ request ทำให้ connection หมดเร็ว
2. `$1` ส่งค่าแยกจากคำสั่ง SQL จึงไม่ถูกตีความเป็นคำสั่ง ส่วน `Sprintf` ทำให้ชื่อ `x'); DROP TABLE exercises; --` กลายเป็น SQL
3. กันไม่ให้ไฟล์เดียวกันให้ผลต่างกันในแต่ละเครื่อง (schema drift) ถ้าต้องแก้ ให้เพิ่มไฟล์ใหม่ (เช่น `ALTER TABLE`) ห้ามแก้ไฟล์เดิม
4. `Get` แปลง `pgx.ErrNoRows` เป็น error ที่ wrap `workout.ErrNotFound` ซึ่ง `httpapi` แมปเป็น 404 อยู่แล้ว ส่วน query ที่ถูกยกเลิกคืน error ที่ `errors.Is(err, context.Canceled)` จริง เส้นทาง 499 จึงทำงานเดิม
5. test ลบข้อมูล (`TRUNCATE`) ถ้าชี้ผิดไปที่ DB จริงจะข้อมูลหาย การ skip เงียบ ๆ ทำให้ตั้งค่าผิดโดยไม่มีใครรู้ จึงต้อง FAIL ให้เห็น
6. ให้ลำดับตรงกับการเทียบไบต์ของ Go (และกับ `MemoryRepository`) ถ้าใช้ locale collation ลำดับอาจต่างกันตามภาษาของ DB แต่กับ id รูปแบบปัจจุบัน (`e_` + hex ตัวเล็ก) ผลเท่ากันอยู่แล้ว จึงเป็นเครื่องกันไว้เผื่อรูปแบบเปลี่ยน
7. เป็นด่านที่สอง เผื่อโค้ดอื่นหรือคนเขียน SQL ตรงข้าม `Validate` ข้อเสียคือกฎซ้ำสองที่ แก้ต้องแก้ทั้งคู่

## 10. ข้อจำกัดที่ยังเหลือ

- ไม่ได้รัน `go test -race` (ต้องใช้ Docker image `golang`)
- ยังไม่มี `created_at`/`updated_at` (เพิ่มในบท sync)
- migration ยังไม่มีคำสั่ง rollback โดยตั้งใจ (forward-only)
- รหัสผ่านใน `.env` เป็นค่าสำหรับเครื่องนี้เท่านั้น ห้ามใช้ซ้ำกับที่อื่น
