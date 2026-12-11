---
id: 12b-training-api
phase: go-backend
title: "เก็บการฝึกและโปรแกรมบน server แบบส่งซ้ำได้"
tier: must
estimated_hours: 5
prerequisites: ["03-postgres-pgx-migrations", "11-workout-log-program", "12a-auth-profile"]
outcome: "API รับ workout และโปรแกรมที่สร้างในเครื่อง ส่งซ้ำได้โดยไม่ซ้ำ และไม่มีใครเห็นหรือทับข้อมูลของคนอื่น"
tested_with: "go1.27.4 (go.mod 1.26.0) · pgx v5.13.0 · PostgreSQL 17"
last_verified: 2026-12-10
---

# บทที่ 12b — เก็บการฝึกและโปรแกรมบน server

บทนี้ทำฝั่ง server อย่างเดียว บท 12c จะทำให้ `web/` ส่งและดึงข้อมูล

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `api/`: `gofmt`, `go vet`, golangci-lint v2.15.0, `govulncheck`, `go mod tidy -diff`, `go test` | ✅ |
| integration test บน Postgres 17 (container ชั่วคราว) | ✅ |
| `go test -race` ใน Docker `golang:1.27` (ข้าม integration) | ✅ |
| mutation 12 จุด (ข้อ 6) ทำให้ test ล้ม แล้วคืนค่า | ✅ |
| Opus review 2 รอบ (PR #27): ไม่พบบั๊ก, แก้ risk และ nit แล้ว | ✅ |
| `curl` กับ server ที่รันจริง, เบราว์เซอร์ | ⏭️ ยังไม่ได้ทำ |

## 1. Learning Objectives

- รับ ID ที่ client สร้าง โดยไม่เปิดช่องให้เขียนทับข้อมูลของคนอื่น
- ออกแบบ API ที่ส่งซ้ำได้ (idempotent) เมื่อเน็ตหลุดกลางทาง
- แยกข้อมูลต่อผู้ใช้ด้วย primary key และ `WHERE`
- ใช้ `jsonb` เก็บเอกสารที่เขียนครั้งเดียว
- ลบแบบ tombstone

## 2. เทียบกับที่รู้จัก

| Go ในบทนี้ | เทียบกับ |
|---|---|
| `INSERT … ON CONFLICT DO NOTHING` แล้วดู `RowsAffected()` | `TryAdd` ของ `Dictionary` ใน C# แต่ database ทำให้เป็นขั้นเดียว |
| `reflect.DeepEqual` | record equality ของ C# ที่เทียบลึกถึง slice และ pointer |
| `func collect[T any](…)` | generic method `Query<T>` ของ Dapper |
| `errors.As(err, &res.Err)` | `catch (ValidationException e)` |
| `t.Context()` | `CancellationToken` ของ test |

## 3. โครงสร้าง

```text
api/internal/workout/log.go              type และ validation ของ workout/program
api/internal/workout/training.go         TrainingRepository, TrainingService
api/internal/workout/memory_training.go  repository ในหน่วยความจำ
api/internal/workout/repotest/training.go contract test ที่ใช้ทั้งสอง repository
api/internal/postgres/training.go        repository บน Postgres
api/internal/postgres/migrations/0005_create_workouts_programs.sql
api/internal/httpapi/training.go         DTO และ handler
```

| Method | Path | คำตอบ |
|---|---|---|
| `GET` | `/me/workouts/ids` | `{"ids":[…]}` |
| `GET` | `/me/workouts?id=…&id=…` | `{"items":[…]}` สูงสุด 20 |
| `POST` | `/me/workouts` | `{"results":[{id,status,fields?}]}` สูงสุด 20 |
| `GET` | `/me/programs` | `{"items":[…]}` รวม tombstone |
| `PUT` | `/me/programs/{id}` | สำเนาที่ชนะ |
| `POST` | `/exercises` | ต้อง login, รับ `id` ได้: 201 / 200 / 409 |

## 4. หัวใจของบท

### 4.1 ID จาก client กับ upsert

`Save` ของ Exercise เป็น upsert ปลอดภัยตราบที่ server สร้าง ID เอง พอ client เลือก ID ได้ คำขอเดียวก็เปลี่ยนชื่อท่าของทุกคนได้ เพราะตารางท่าใช้ร่วมกัน จึงเพิ่ม `Create` ที่เพิ่มได้อย่างเดียว:

```sql
INSERT INTO exercises (id, name, muscle_group) VALUES ($1, $2, $3)
ON CONFLICT (id) DO NOTHING
```

ถ้าไม่ได้เพิ่ม จะอ่านของเดิมมาเทียบ: เหมือนกันแปลว่าเป็นคำขอซ้ำ (200) ต่างกันแปลว่าชน (409)

### 4.2 ส่งซ้ำได้

โทรศัพท์ส่ง workout แล้วสัญญาณหาย ไม่รู้ว่า server ได้รับหรือยัง ทางแก้คือส่งใหม่ได้เสมอ workout จบแล้วแก้ไม่ได้ จึงเขียนครั้งเดียว:

| สถานะ | ความหมาย |
|---|---|
| `created` | บันทึกแล้ว |
| `exists` | มีอยู่แล้ว เนื้อหาเดียวกัน |
| `conflict` | ID นี้มีเนื้อหาอื่น server ไม่เปลี่ยน |
| `invalid` | ผิดกติกา บอกฟิลด์ ไม่บอกค่า |

ผลเป็นรายตัว แถวที่ผิดกติกาหนึ่งแถวจึงไม่กันแถวอื่น (ถ้า JSON ผิดชนิดหรือมีฟิลด์ไม่รู้จัก ทั้ง batch ได้ `invalid_json`)

การเทียบ "เนื้อหาเดียวกัน" ต้องให้ server เก็บตามที่ส่งมาทุกตัวอักษร `checkName` จึง**ปฏิเสธ**ชื่อที่มีช่องว่างหัวท้าย แทนการ trim ให้

### 4.3 `(user_id, id)`

primary key คือ `(user_id, id)` ผู้ใช้สองคนใช้ ID เดียวกันได้โดยไม่เกี่ยวกัน ถ้า key เป็น `id` อย่างเดียว การอัปโหลด ID ของคนอื่นจะได้ `conflict` ซึ่งบอกว่า ID นั้นมีอยู่

ไม่มี user ID ใน URL เลย เจ้าของมาจาก session เสมอ และ `GET` ID ที่ไม่มีจะถูกข้ามไป ไม่ตอบ 404

### 4.4 `jsonb` แทนตารางย่อย

entries และ sets ถูกอ่านและเขียนพร้อมกันทั้งก้อน ไม่มีใคร query ทีละเซ็ต จึงเก็บเป็น `jsonb` คอลัมน์เดียว pgx แปลง struct เป็น JSON ให้เอง ข้อแลกเปลี่ยน: database ตรวจกติกาข้างในไม่ได้ Go ต้องตรวจครบ และการเปลี่ยน `json` tag ทำให้ข้อมูลเก่าอ่านผิด

### 4.5 Tombstone

ลบโปรแกรมบนเครื่อง A แล้วลบแถวทิ้งจริง เครื่อง B ที่ยังมีโปรแกรมจะอัปโหลดกลับมา จึงเก็บแถวไว้เป็น `{"id","updated_at","deleted":true}` และให้แข่งด้วยเวลาเหมือนการแก้ทั่วไป

### 4.6 ใหม่กว่าชนะ

เงื่อนไขอยู่ในคำสั่งเขียนเอง (`WHERE programs.updated_at_ms < EXCLUDED.updated_at_ms`) เสมอกันคงของ server เวลาที่ล้ำหน้าเกิน 24 ชั่วโมงถูกปฏิเสธ

## 5. ลองรัน

```bash
cd api
go test -count=1 ./...
# ต้องมี Postgres และ database ที่ชื่อลงท้าย _test
TEST_DATABASE_URL="postgres://…/personal_trainer_test" go test -count=1 ./internal/postgres/...
```

## 6. Mutation ที่ลอง

| ทำให้พัง | test ที่จับ |
|---|---|
| `Create` เขียนทับ (memory, Postgres) | contract `create never overwrites` |
| ไม่เทียบเนื้อหาของ ID ซ้ำ (ท่า, workout) | `TestAddWithID`, `TestUpload` |
| tombstone เก็บชื่อและรายการไว้ | `TestSaveProgramStripsTombstone` |
| เสมอกันแล้วเขียนทับ (memory, Postgres) | contract `newer program wins` |
| อ่านข้อมูลของคนอื่นได้ (memory, Postgres) | contract `users are separate` |
| ไม่ตรวจเวลาล้ำหน้า | `TestWorkoutValidate` |
| ยอมให้ key ซ้ำ | `TestWorkoutValidate` |
| ลบบัญชีแล้วข้อมูลยังอยู่ (memory) | `TestDeleteAccountRemovesTraining` |

## 7. ข้อจำกัดที่ยังเหลือ

- `web/` ยังไม่ sync (บท 12c) การสร้างท่าตอนยังไม่ login จะเห็น "กรุณาเข้าสู่ระบบอีกครั้ง"
- ไม่มีโควตาพื้นที่ต่อผู้ใช้ และบัญชีใดก็เพิ่มท่าในตารางร่วมได้ (การสมัครปิดเป็นค่าเริ่มต้น)
- เครื่องที่นาฬิกาเร็ว (ไม่เกิน 24 ชั่วโมง) ชนะการชนของโปรแกรม
- ถ้านาฬิกาเครื่องเคยเร็วเกิน 24 ชั่วโมง workout ถัดมาจะได้เวลาต่อจากอันนั้น (`startWorkout` ใน `web/`) และถูกตอบ `invalid` จนกว่าเวลาจริงจะตามทัน บท 12c ต้องจัดการ
- โปรแกรมที่ลบแล้วถูกแก้ทีหลังในอีกเครื่องจะกลับมา
- กติกา validation อยู่สองที่ (`log.go` และ `web/src/workouts/validate.ts`) ต้องแก้คู่กัน
- ข้อมูลใน server ไม่ได้เข้ารหัสโดยแอป

## 8. Exercise

**โจทย์:** entry หรือ item ที่ `key` ซ้ำกันภายใน workout เดียว จะทำให้ React ฝั่ง web แสดงผลผิด ทำให้ server ปฏิเสธ พร้อมบอกว่าฟิลด์ไหน

**เฉลย** (Claude ทำตามคำขอผู้เรียน): `checkRef` ใน [log.go](../api/internal/workout/log.go) รับ `seen map[string]bool` ที่ใช้ร่วมกันทั้ง workout:

```go
if !hasID(key, keyPrefix) || seen[key] {
	return invalid(field+".key", "is not a valid, unused key")
}
seen[key] = true
```

map ใน Go ส่งเป็น reference อยู่แล้ว จึงไม่ต้องส่ง pointer และ key ที่ไม่มีใน map ให้ `false` ไม่ error

## 9. Knowledge Check

1. ทำไม upsert กับ ID ที่ client เลือกจึงอันตราย
2. ทำไม primary key เป็น `(user_id, id)`
3. อะไรทำให้ส่ง batch ซ้ำหลัง timeout ได้อย่างปลอดภัย
4. ทำไมการลบต้องมี tombstone
5. ทำไมไม่ trim ชื่อใน workout ให้ client

### เฉลย (ย่อ)

1. ใครก็เขียนทับแถวที่รู้ ID ได้
2. ID ของคนหนึ่งจะไม่ชน ทับ หรือเปิดเผยข้อมูลของอีกคน
3. ID มาจาก client และ server เพิ่มได้อย่างเดียว รอบสองจึงได้ `exists`
4. เครื่องที่ยังมีสำเนาจะส่งกลับมา เพราะแยก "ยังไม่เคยส่ง" กับ "ถูกลบแล้ว" ไม่ออก
5. ค่าที่เก็บจะต่างจากที่ส่ง ส่งซ้ำจะกลายเป็น `conflict`
