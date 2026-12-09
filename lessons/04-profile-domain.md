---
id: 04-profile-domain
phase: go-backend
title: "Profile domain: parse don't validate, iota enum, inject เวลา, errors.Join, ซ่อนข้อมูลสุขภาพ, fuzz test"
tier: must
estimated_hours: 3
prerequisites: ["03-postgres-pgx-migrations"]
outcome: "มี package internal/profile ที่สร้าง Profile ได้ทางเดียวคือ New ซึ่งตรวจทุกช่องและรายงานทุกช่องที่ผิดพร้อมกัน; ไม่มีข้อความ error, %v หรือ slog ที่พิมพ์ค่าสุขภาพ; อธิบายได้ว่าทำไม w<30||w>300 ปล่อย NaN ผ่าน และ iota enum ต่างจาก enum ของ C# อย่างไร"
tested_with: "go1.27.4 windows/amd64 (go.mod ตั้ง go 1.25.0) · stdlib เท่านั้น (go.mod ไม่เปลี่ยน) · golangci-lint v2.15.0 ผ่าน · go test -race: ไม่ได้รัน"
last_verified: 2026-12-10
---

# บทที่ 4 — Profile domain

บทนี้เพิ่ม `api/internal/profile`: น้ำหนัก ส่วนสูง ปีเกิด เพศสำหรับสูตร ระดับกิจกรรม เป้าหมาย พร้อม validation **ไม่มี** repository, migration หรือ HTTP โดยตั้งใจ (เหตุผลในหัวข้อ 3) สูตร BMR/TDEE อยู่บทที่ 6

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `gofmt -l .` (ไม่แสดงไฟล์), `go vet ./...` | ✅ |
| `go test -count=1 ./...` (ทุกแพ็กเกจ; integration ของ Postgres ถูก skip เพราะไม่ได้ตั้ง `TEST_DATABASE_URL`) | ✅ |
| `golangci-lint` v2.15.0 (0 issues; มี `//nolint:staticcheck` หนึ่งจุดใน `redact_test.go` พร้อมเหตุผล) | ✅ |
| fuzz: `go test -run xxx -fuzz=FuzzNew -fuzztime=15s ./internal/profile` (~2.7 ล้านรอบ ไม่พบ failure) | ✅ |
| ทดสอบว่า test จับได้จริง (3 จุดรอบแรก + 3 จุดรอบแก้รีวิว): ลบ `math.IsNaN` → `TestNewBounds`, `TestNewReportsEveryField`, `TestWithWeight` ล้ม; เปลี่ยน `v > hi` เป็น `v >= hi` → `TestNewBounds` ล้ม; เปลี่ยนชื่อ `LogValue` → `TestProfileIsRedacted` ล้ม (slog พิมพ์ `{}`); รอบแก้ตามรีวิว: ปิดกิ่ง `IsZero` ใน `WithWeight` → `TestWithWeightOnZeroProfile` ล้ม, ปิดกิ่ง `Unwrap() error` ใน `Fields` → `TestFieldsSeesThroughWrapping` ล้ม, ให้ `Format` พิมพ์น้ำหนัก → `TestProfileIsRedacted` ล้ม แล้วคืนโค้ดเดิมทุกครั้ง | ✅ |
| `go test -race` | ⏭️ ไม่ได้รัน (ต้องใช้ Docker image `golang`) |
| ข้อมูลที่ใช้ในทุก test เป็นค่าสังเคราะห์ (72.5 kg, 175 cm, เกิด 1990) | ✅ |

## 1. Learning Objectives

1. สร้างค่าที่ถูกต้องเสมอด้วย constructor + field ที่ไม่ export ("parse, don't validate") และบอกข้อจำกัดของ zero value
2. เขียน enum ด้วย `iota` ให้ 0 = "ยังไม่ตั้ง" และรู้ว่า `ActivityLevel(42)` ยัง compile ได้
3. ตรวจ `float64` ให้ถูก: NaN ผ่านการเทียบแบบ `<`/`>` ได้ (±Inf ไม่ผ่าน เพราะ `+Inf > 300` เป็นจริง)
4. ส่งเวลาเข้ามา (`now time.Time`) แทนเรียก `time.Now()` ในโดเมน
5. รวมหลาย error ด้วย `errors.Join` และอ่านกลับด้วยตัวเอง (`Fields`)
6. ซ่อนข้อมูลสุขภาพจากทุก verb ของ `fmt` และ slog ด้วย `Format`, `String`, `LogValue` และรู้ข้อจำกัด (field ที่ไม่ export ของ struct อื่น)
7. เขียน table-driven test และ fuzz test (`testing.F`)

## 2. เทียบกับที่รู้จัก

| เรื่อง | C# | Python | TypeScript | **Go** |
|---|---|---|---|---|
| ค่าที่สร้างแล้วถูกเสมอ | `record` + constructor / init-only | `@dataclass(frozen=True)` + `__post_init__` | branded type + ฟังก์ชัน parse (zod) | struct ที่ field ไม่ export + `New` |
| Enum | `enum` (cast `(Level)42` ได้) | `enum.Enum` | union ของ string literal | `type X int` + `iota` (`X(42)` ได้เหมือนกัน) |
| ส่งเวลาเข้า | `TimeProvider` (.NET 8) | `freezegun` / ส่ง `datetime` | ส่ง `Date` | พารามิเตอร์ `now time.Time` |
| รวมหลาย error | `AggregateException` | `ExceptionGroup` | zod issues | `errors.Join` |
| ซ่อนค่าตอนพิมพ์ | override `ToString()` | `__repr__` | `toJSON` (ซ่อนเฉพาะ `JSON.stringify`; `console.log` ยังเห็น field) | `Format()` (ทุก verb), `String()`, `LogValue()` |

## 3. ขอบเขต: ทำไมมีแค่ domain

1. โปรไฟล์อยู่ในเบราว์เซอร์ก่อน (offline-first); สำเนาบน server มีไว้ sync บทที่ 12 ถ้าทำตอนนี้ต้องเดาฟิลด์ sync (`updated_at`, กติกาชน)
2. ยังไม่มี auth: โปรไฟล์บน server ตอนนี้จะเป็นแถวเดียวไม่มีเจ้าของ ใครเข้า API ได้ก็อ่านข้อมูลสุขภาพได้
3. บท 1–3 สอน repository, contract test, pgx, HTTP ไปแล้ว ทำซ้ำไม่ได้ Go ใหม่
4. บทที่ 6 ต้องมีชนิด `Profile` ใน Go เพื่อตรวจสูตรที่ TS คำนวณ

ย้าย "เก็บโปรไฟล์บน server" ไปแถว 12 ใน ROADMAP

## 4. โค้ดที่เพิ่ม

```
api/internal/profile/
  profile.go        ค่าขอบเขต, Input, Profile, New, getter, AgeAt, IsZero, WithWeight
  enums.go          Sex, Goal (string), ActivityLevel (iota), ParseActivityLevel
  errors.go         ValidationError, Fields
  redact.go         Format, String, LogValue (ทั้ง Profile และ Input)
  *_test.go         table-driven, redaction, fuzz
```

ไม่มีแพ็กเกจอื่น import `profile` ตอนนี้ และ `go.mod` ไม่เปลี่ยน

## 5. กติกา (ขอบเขตรวมปลายทั้งสองข้าง; ผู้เรียนอนุมัติ 2026-12-10)

| ฟิลด์ (ชื่อใน error) | กติกา |
|---|---|
| `weight_kg` | จำกัดค่า (ไม่ใช่ NaN/±Inf), 30–300 |
| `height_cm` | จำกัดค่า, 120–230 |
| `birth_year` | `now.Year()-100` ถึง `now.Year()-18` (ปี 2026 = 1926–2008) ผู้เรียกเลือกเขตเวลาของ `now` |
| `sex` | `male` / `female` / `unspecified` (ตัวพิมพ์ต้องตรง; ค่าว่างผิด) |
| `activity_level` | `Sedentary`…`VeryActive` = 1–5; 0 และค่านอกช่วงผิด |
| `goal` | `lose` / `maintain` / `gain` |

ข้อความ error บอกแค่ช่วงที่รับ **ไม่ echo ค่าที่ส่งมา** เพราะเป็นข้อมูลสุขภาพ เก็บเมตริกอย่างเดียว เก็บปีเกิด ไม่เก็บวันเกิดเต็ม

## 6. ประเด็นที่ควรอ่านในโค้ด

1. **Parse, don't validate** `Exercise` มี field ที่ export และเมธอด `Validate()` ใครจะสร้าง `Exercise{}` ที่ผิดก็ได้ `Profile` ซ่อน field ไว้ จึงได้ `Profile` ได้จาก `New` (หรือ `WithWeight`) เท่านั้น
2. **Zero value** Go ห้ามไม่ได้ว่าใครเขียน `profile.Profile{}` จึงมี `IsZero()` ให้ตรวจ และ `New` คืน `Profile{}` ตอน error
3. **`iota`** ค่าแรกเป็น `_` ทำให้ 0 = ยังไม่ตั้งและไม่ผ่าน `valid()` `ActivityLevel(42)` ยัง compile ได้เหมือน `(Level)42` ใน C# ด่านเดียวคือการตรวจช่วง
4. **NaN** ทุกการเทียบกับ NaN เป็นเท็จ `v < 30 || v > 300` เลยเป็นเท็จ และ NaN ผ่าน `checkRange` จึงต้องมี `math.IsNaN` ก่อน (`math.IsInf` ในโค้ดเป็นการบอกเจตนา: ±Inf ถูก `<`/`>` จับได้อยู่แล้ว)
5. **`errors.Join`** `New` รวม error ของทั้ง 6 ช่องตามลำดับคงที่ `errors.As` เจอแค่ตัวแรก (`weight_kg`) จึงมี `Fields(err)` เดิน `Unwrap() []error` เอง
6. **ส่ง `now`** ทดสอบข้ามปีได้โดยไม่รอปีใหม่ ใน test เดียวกัน instant เดียวเป็นปี 2026 ใน UTC แต่เป็น 2027 ใน UTC+7 ใช้ `time.FixedZone` ไม่ใช้ `LoadLocation` เพราะบน Windows ต้องพึ่ง tzdata
7. **ซ่อนข้อมูล** `String()` อย่างเดียวไม่พอ: `%d`, `%f`, `%e` ไม่เรียก `String` และพิมพ์ตัวเลขออกมา (`go vet` จับได้เฉพาะ format string ที่เป็นค่าคงที่) จึงทำ `Format(fmt.State, rune)` ซึ่ง `fmt` เรียกก่อนเกือบทุก verb (ยกเว้น `%T`, `%p` และ `%w` ของ `fmt.Errorf`) ส่วน slog ถ้าไม่มี `LogValue` ผลขึ้นกับ handler: `JSONHandler` พิมพ์ struct ที่ไม่มี field export เป็น `{}` (ไม่รั่วแต่ไม่เหลือข้อความ redacted) ส่วน `TextHandler` ใช้ `%+v` ซึ่งเรียก `Format` (หรือ `String` ถ้าไม่มี `Format`) test ตรวจว่ามีข้อความ redacted ด้วย `json.Marshal(p)` ได้ `{}` เพราะไม่มี field export `Input` ถูกซ่อนแบบเดียวกัน เพราะเป็นตัวที่ผู้เรียกมักเผลอ log ก่อน `New` `log/slog` เป็น stdlib ไม่ข้ามขอบเขต layer
   **ข้อจำกัด:** `fmt` เรียกเมธอดบนค่าใน field ที่**ไม่ export** ของ struct อื่นไม่ได้ `fmt.Sprintf("%+v", struct{ p Profile }{p})` จึงพิมพ์ค่าจริง (`TestRedactionLimitUnexportedField` บันทึกข้อจำกัดนี้ไว้) อีกสองข้อ: `%p` และ `%w` กับ `Profile` ยังพิมพ์ค่า, และ slog เรียก (resolve) `LogValue` เฉพาะค่าชั้นบนสุด `JSONHandler` จึงพิมพ์ค่าของ `Input` ที่อยู่ใน slice/map/struct (`json.Marshal(Input)` รั่วเหมือนกัน เพราะ field export) (`TestRedactionLimitsOfFmtAndSlog` บันทึก `%p` และ `Input` ที่ซ้อนไว้) `go vet` ปฏิเสธ `%w` ที่ format string เป็นค่าคงที่กับ `Profile`/`Input` อยู่แล้ว แต่ไม่เตือน `%p` เพราะชนิดนี้มี `Format` จึงเป็นจุดรั่วที่ไม่มีด่านกัน `Format` ไม่สนใจ width/flag (`%20v` ไม่เติมช่องว่าง) `Input` พิมพ์ `input{redacted}` เพื่อแยกจาก `Profile` กฎ: ห้าม format หรือ log struct, slice หรือ map ที่ถือ `Profile`/`Input` และห้ามส่งให้ `%p`/`%w`
8. **ไม่ echo ค่า** `TestErrorsDoNotEchoInput` ส่ง 999.25 แล้วตรวจว่าไม่อยู่ใน `err.Error()`

## 7. Test และ fuzz

Table-driven: ทุกกติกามีแถวที่ขอบหรือค่าผิดอย่างน้อยหนึ่งแถว (29.9 / 30 / 300 / 300.1, NaN, ±Inf, ปีต่ำสุด−1, activity 1 และ 5, goal ผิดตัวพิมพ์ …) เหมือนบทที่ 1 `FuzzNew` ส่ง seed 3 ตัวใน `go test` ปกติ และสุ่มต่อเมื่อสั่ง:

```powershell
cd api
go test -run xxx -fuzz=FuzzNew -fuzztime=30s ./internal/profile
```

ถ้า fuzz เจอ input ที่ล้ม Go บันทึกไว้ใน `internal/profile/testdata/fuzz/FuzzNew/` และ `go test` ปกติจะรันซ้ำให้เอง invariant ที่ตรวจ: ไม่ panic, ถูกปฏิเสธต้องมีอย่างน้อย 1 ฟิลด์, ถูกรับต้องอยู่ในขอบเขตและ finite

## 8. Common Mistakes

- เรียก `time.Now()` ในโดเมน (ทดสอบยาก, ข้ามปีผิด)
- เช็ก `w < min || w > max` อย่างเดียว (NaN ผ่าน)
- `fmt.Printf("%+v", p)` หรือ log โปรไฟล์ตรง ๆ ในชั้นที่ไม่มี `String`
- ปล่อยให้ enum ค่า 0 เป็นค่าที่ถูก (เช่น `Sex("")` ถูกตีเป็น "ไม่ระบุ")
- เก็บวันเกิดเต็มทั้งที่สูตรใช้อายุ
- ใส่ค่าที่ถูกปฏิเสธลงในข้อความ error

## 9. Exercise

เพิ่ม `func (p Profile) WithWeight(kg float64) (Profile, error)` เกณฑ์ผ่าน: (1) คืนสำเนา ตัวเดิมไม่เปลี่ยน (2) ใช้กติกาน้ำหนักเดียวกับ `New` (3) ถ้าผิดคืนโปรไฟล์เดิมพร้อม `*ValidationError` สำหรับ `weight_kg` (4) มี test

**เฉลย (ทำแล้วใน `api/`):** `WithWeight` ใน `profile.go` เรียก `checkWeight` ตัวเดียวกับ `New` แล้วแก้ `p.weightKg` ซึ่งเป็นสำเนาเพราะ receiver เป็น value; `TestWithWeight` ตรวจสำเนา/ตัวเดิม และ 29.9, 300.1, NaN, ±Inf; `WithWeight` กับ `Profile{}` คืน `ErrZeroProfile` (เพิ่มตามรีวิว: ไม่เช่นนั้น `Profile{}` กลายเป็นค่าครึ่งๆ กลางๆ ที่ดูเหมือนถูกต้อง; `TestWithWeightOnZeroProfile`)

## 10. Knowledge Check

1. ทำไมบทนี้ใช้ `New` + field ที่ไม่ export แต่ `Exercise` ใช้ `Validate`?
2. ทำไม `w < 30 || w > 300` ปล่อย NaN ผ่าน และแก้อย่างไร?
3. ทำไม `ActivityLevel` เริ่มที่ 1? `ActivityLevel(42)` compile ได้ไหม?
4. ทำไมต้องส่ง `now` เข้ามา? ตอนปีใหม่ UTC กับ Bangkok ต่างกันอย่างไร?
5. `errors.Join` ต่างจากคืน error แรกอย่างไร และ `errors.As` ได้อะไร?
6. ถ้าไม่มี `Format`/`String` แล้ว `%+v` พิมพ์อะไร? ทำไม `String` อย่างเดียวไม่พอ? `json.Marshal(p)` รั่วไหม? และ `Profile` ใน field ที่ไม่ export ของ struct อื่น หรือ `%p`/`%w` ล่ะ?
7. ทำไมบทนี้ไม่มี HTTP หรือ DB?
8. ควรให้โดเมนทำ `MarshalText` ไหม?

**เฉลย**
1. `New` ทำให้ `Profile` ที่มีอยู่ในโปรแกรมผ่านกฎแล้วเสมอ ไม่ต้องจำไปเรียก `Validate` ข้อเสียคือ Go ห้ามสร้าง zero value ไม่ได้ ต้องมี `IsZero`
2. ทุกการเทียบกับ NaN เป็นเท็จ เลยไม่เข้าเงื่อนไขปฏิเสธ แก้ด้วย `math.IsNaN`/`math.IsInf` ก่อนเทียบช่วง
3. เพื่อให้ 0 (ค่าเริ่มต้นของ int) หมายถึง "ยังไม่ตั้ง" และไม่ผ่านการตรวจ compile ได้ เพราะ enum ของ Go คือ int ธรรมดา เหมือน cast ใน C#
4. ให้ test ควบคุมเวลาได้ และไม่ผูกกับนาฬิกาเครื่อง ช่วงปีใหม่ instant เดียวอาจเป็น 2026 ใน UTC แต่ 2027 ใน UTC+7 ช่วงปีเกิดที่รับจึงต่างกัน 1 ปี
5. `Join` รายงานทุกช่องในครั้งเดียว เหมาะกับฟอร์ม `errors.As` คืนตัวแรกที่ตรงชนิด ถ้าอยากได้ทุกช่องต้องเดิน tree เอง (`Fields`)
6. พิมพ์ field ที่ไม่ export ทั้งหมด (ค่าสุขภาพรั่ว) `String` อย่างเดียวไม่พอเพราะ `%d`/`%f`/`%e` ไม่เรียก `String` จึงต้องมี `Format` ส่วน `json.Marshal` ได้ `{}` เพราะไม่มี field export จึงไม่รั่ว แต่อย่าพึ่งเรื่องนี้เป็นกลไกป้องกัน และ `Profile` ใน field ที่ไม่ export ของ struct อื่นยังรั่ว เพราะ `fmt` เรียกเมธอดของ field นั้นไม่ได้ `%p`/`%w` ก็ไม่เรียก `Format` จึงห้าม format/log struct ที่ถือ `Profile` และห้ามส่ง `Profile` ให้ `%p`/`%w`
7. โปรไฟล์อยู่ในเบราว์เซอร์ก่อน และยังไม่มี auth ถ้าเก็บบน server ตอนนี้ไม่มีเจ้าของข้อมูล และจะไม่ได้เรียนอะไรใหม่ของ Go
8. ไม่ควร เพราะ `httpapi` เป็นเจ้าของรูปแบบ JSON (ตาม CONTEXT.md) ถ้าโดเมนกำหนดเองจะผูกโดเมนกับรูปแบบข้อมูลที่ส่งออก

## 11. ข้อจำกัดที่ยังเหลือ

- อายุนับเป็นปีเท่านั้น คลาดได้ 1 ปีก่อนวันเกิด
- ซอง error ของ HTTP มี `field` เดียว หลายช่องต้องเปลี่ยนซองในบทที่ 12
- ยังไม่มีที่เก็บบน server จนกว่าจะถึงบทที่ 12
- กติกาซ้ำใน TS ภายหลัง; ไฟล์ test vector ร่วมสำหรับ validation ยังเป็นแค่ความคิด (รอบทที่ 6)
- ไม่ได้รัน `go test -race`
