---
id: 01-go-fundamentals-and-toolchain
phase: go-backend
title: "Go สำหรับคนที่รู้ C#, Python, JavaScript: package, interface, error, test"
tier: must
estimated_hours: 3.5
prerequisites: []
outcome: "แพ็กเกจ workout ที่มี Exercise, Repository interface, MemoryRepository, Service และ test ผ่าน; อธิบายได้ว่า interface ของ Go ต่างจาก C# อย่างไร; เลือกคำสั่ง check/test/lint ของโปรเจกต์"
tested_with: "go1.27.4 windows/amd64 (go.mod ตั้ง go 1.25.0) · golangci-lint v2.15.0 ผ่าน · go test -race: ไม่ได้รัน"
last_verified: 2026-12-09
---

# บทที่ 1 — Go สำหรับคนที่รู้ C#, Python, JavaScript

บทนี้ไม่สอน `for` หรือ `if` แต่เน้นสิ่งที่ **Go คิดต่าง** และโค้ดทุกบรรทัดคือจุดเริ่มต้นของ Capstone (แอป personal trainer) ไม่ใช่โค้ดฝึกที่ทิ้ง

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `gofmt -l .` (ไม่แสดงไฟล์) | ✅ |
| `go vet ./...` | ✅ |
| `go test -count=1 ./...` (แพ็กเกจ `workout`, หลังแก้ผล review) | ✅ |
| ลบ `sort.Slice` ชั่วคราวแล้ว `TestListByGroup` ล้มจริง (ตรวจว่า test จับได้) แล้วคืนโค้ดเดิม | ✅ |
| `golangci-lint` v2.15.0 (0 issues) | ✅ |
| `go test -race` (เครื่องนี้ไม่มี gcc ต้องใช้ Docker) | ⏭️ ไม่ได้รัน |
| CI บน GitHub Actions | ⏭️ ยังไม่มี repo บน GitHub |

## 1. Learning Objectives

1. สร้าง Go module และจัด package ได้ รวมถึงอธิบายว่าชื่อขึ้นต้นตัวพิมพ์ใหญ่หมายถึงอะไร
2. เขียน struct และ method; เลือก value receiver หรือ pointer receiver ได้
3. **อธิบายว่า interface ของ Go ต่างจาก C# อย่างไร** และประกาศ interface ฝั่งผู้ใช้
4. คืน error 3 แบบ (sentinel, wrapped, custom type) และตรวจด้วย `errors.Is` / `errors.As`
5. เขียน table-driven test
6. เลือกคำสั่ง check/test/lint ของโปรเจกต์ (หัวข้อ 8)

## 2. Go คิดต่างตรงไหน

| เรื่อง | C# | Python | JavaScript/TS | **Go** |
|---|---|---|---|---|
| หน่วยของโค้ด | assembly / namespace | module / package | module (ไฟล์) | **package = 1 โฟลเดอร์** |
| Manifest | .csproj | pyproject.toml | package.json | **go.mod** |
| Class | `class` | `class` | `class` | **ไม่มี** ใช้ struct + method |
| Inheritance | มี | มี | มี | **ไม่มี** ใช้ composition |
| Interface | `class Foo : IBar` ต้องประกาศ | duck typing / ABC | TS เป็น structural เหมือน Go (`implements` ไม่บังคับ) | **เป็นไปตามอัตโนมัติ** ถ้ามี method ครบ (เหมือน TS แต่ใช้กับ method ของ type ที่ประกาศเอง) |
| Error | `throw` / `try` | `raise` / `try` | `throw` / `try` | **error เป็นค่าที่ return** |
| Public / private | `public` / `private` | `_ชื่อ` (ธรรมเนียม) | `export` / `#private` | **ตัวอักษรแรก:** `Exercise` = ออกนอก package ได้, `exercise` = ใช้ในแพ็กเกจ |
| DI | DI container | ไม่ค่อยใช้ | ไม่ค่อยใช้ | **ส่ง dependency ผ่าน constructor เอง** |
| Test | xUnit | pytest | Jest/Vitest | **`go test`** มีในตัว ไฟล์ `_test.go` |

สามแถวที่สำคัญที่สุด: **Interface, Error, Public/Private**

## 3. โค้ดที่จะสร้าง

```
api/go.mod                              module personaltrainer/api
api/internal/workout/exercise.go        Exercise, MuscleGroup, ValidationError, Validate
api/internal/workout/repository.go      Repository (interface)
api/internal/workout/memory.go          MemoryRepository
api/internal/workout/service.go         Service (use cases)
api/internal/workout/service_test.go    table-driven test
```

```mermaid
flowchart LR
  H[HTTP handler - บทที่ 2] --> S[workout.Service]
  S -->|ใช้ผ่าน interface| R{{workout.Repository}}
  M[MemoryRepository - บทนี้] -.เป็นไปตาม.-> R
  P[Postgres - บทที่ 3] -.เป็นไปตาม.-> R
```

- `internal/` : Go ห้ามแพ็กเกจนอก `api/` import โค้ดข้างใน ช่วยกัน dependency ผิดทิศ
- `workout` ไม่รู้จัก HTTP หรือฐานข้อมูล (ตามตาราง layer ใน CONTEXT.md)

## 4. Interface ฝั่งผู้ใช้ (ต่างจาก C# ตรงนี้)

ใน C# คุณประกาศ `interface IRepo` แล้วให้คลาส `: IRepo` ใน Go ไม่มีคำว่า implements: **type ไหนมี method ครบก็เป็นไปตาม interface เอง** จึงประกาศ interface ไว้ที่ **ฝั่งผู้ใช้** (`Service` ในแพ็กเกจ `workout`) ไม่ใช่ฝั่งผู้ implement

```go
// repository.go: ประกาศข้าง Service ที่ใช้มัน
type Repository interface {
	Save(e Exercise) error
	Get(id string) (Exercise, error)
	ListByGroup(g MuscleGroup) ([]Exercise, error)
}

// memory.go: บรรทัดนี้ให้ compiler ตรวจว่า *MemoryRepository เป็นไปตาม Repository
var _ Repository = (*MemoryRepository)(nil)
```

ผลดี: เพิ่ม Postgres ในบทที่ 3 โดยไม่แก้ `Service`, และ test ใช้ repository ปลอมได้ ข้อเสีย: ถ้าลืมเมธอด error จะไปโผล่ตรงที่ใช้ ไม่ใช่ที่ type (บรรทัด `var _` ด้านบนกันเรื่องนี้)

## 5. Error 3 แบบ

| แบบ | ตัวอย่างในโค้ด | ตรวจด้วย |
|---|---|---|
| sentinel | `ErrNotFound` | `errors.Is(err, ErrNotFound)` |
| wrapped | `fmt.Errorf("get %q: %w", id, ErrNotFound)` ห่อเพื่อเพิ่มบริบท | `errors.Is` เห็นผ่านการห่อ |
| custom type | `*ValidationError` มีฟิลด์ `Field` | `errors.As(err, &ve)` |

`%w` ต่างจาก `%v`: `%w` เก็บ error เดิมไว้ให้ `errors.Is` เจอ ส่วน `%v` เหลือแค่ข้อความ

ข้อควรจำ: ข้อความ error ภายในไม่ส่งให้ client (กฎใน CLAUDE.md) จะเห็นจริงในบทที่ 2

## 6. จุดอื่นที่ควรสังเกตในโค้ด

- **rune ไม่ใช่ไบต์ และไม่ใช่ "ตัวอักษรที่ตาเห็น":** `utf8.RuneCountInString` นับ rune (Unicode code point) `ก` x100 ผ่าน แต่ `กี่` (ก + สระ + วรรณยุกต์) นับเป็น 3 ชื่อที่ตาเห็น 34 ตัวจึงยาว 102 rune และถูกปฏิเสธ (test `thai marks count as runes`) จะนับตามตาเห็นต้องนับ grapheme cluster ซึ่งยังไม่ทำ
- **map เป็น Set:** `knownGroups` เป็น `map[MuscleGroup]struct{}` ใช้ตรวจสมาชิกเท่านั้น
- **ID ฝั่งเซิร์ฟเวอร์:** `newID` ใช้ `crypto/rand` 128 บิต ผู้เรียก `Add` เลือก ID เองไม่ได้ ตั้งแต่ Go 1.24 `rand.Read` ไม่คืน error (ถ้า OS ให้เลขสุ่มไม่ได้ โปรแกรมหยุดเอง) จึงไม่มี error return และ `Get` ตรวจรูปแบบ ID (`validID`) ก่อนถึง repository
- **mutex:** `MemoryRepository` ถูกเรียกจากหลาย goroutine พร้อมกันเมื่อมี server จึงต้องล็อก (`RWMutex`: อ่านพร้อมกันได้)
- **คืน slice ใหม่:** `ListByGroup` สร้าง slice ใหม่ผู้เรียกจึงแก้รายการที่เก็บไม่ได้ ใช้ได้เพราะ `Exercise` ตอนนี้ไม่มีฟิลด์ slice/map/pointer ถ้าเพิ่ม (เช่น tags) การก๊อปแบบตื้นจะแชร์ข้อมูลเดิม ต้อง clone ฟิลด์นั้น
- **กฎ "ห้าม nest":** ฟังก์ชันแยกเล็ก ๆ (`validateGroup`, `newID`, `assertField`) แทนการซ้อนเงื่อนไข

## 7. Table-driven test

```go
tests := []struct{ name, input string; group MuscleGroup; wantField string }{ ... }
for _, tt := range tests {
	t.Run(tt.name, func(t *testing.T) { ... })
}
```

เพิ่มกรณีทดสอบ = เพิ่มหนึ่งบรรทัดในตาราง (เทียบ `[Theory]`/`InlineData` ของ xUnit หรือ `parametrize` ของ pytest) กรณีขอบ: เท่ากับขีดจำกัด (100) และเกิน 1 (101)

## 8. เลือกคำสั่ง check/test/lint (ตัดสินใจในบทนี้)

ผู้เรียนอนุมัติชุดนี้เมื่อ 2026-12-09 และอัปเดต CLAUDE.md แล้ว:

| ขั้น | คำสั่ง (ใน `api/`) | สถานะ |
|---|---|---|
| format | `gofmt -l .` (ต้องไม่แสดงไฟล์) | รันแล้ว ✅ |
| vet | `go vet ./...` | รันแล้ว ✅ |
| test | `go test -count=1 ./...` | รันแล้ว ✅ |
| lint | `go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 run ./...` (ปักเวอร์ชันเหมือนต้นแบบ) | รันแล้ว ✅ (0 issues) |
| race | `go test -race` ใน Docker image `golang` เพราะไม่มี gcc | **ไม่ได้รัน** |

ข้อจำกัดเครื่องนี้ที่ตรวจแล้ว: Windows, ไม่มี `gcc`, มี Docker 29.10.1, Go 1.27.4 พอร์ตและเครื่องมืออื่นยังไม่ตรวจ 

## 9. Common Mistakes

- ประกาศ interface ฝั่งผู้ implement แล้วได้ interface ใหญ่เกิน (แบบ C#)
- `%v` แทน `%w` ทำให้ `errors.Is` หา sentinel ไม่เจอ
- เปรียบเทียบ error ด้วย `err == ErrNotFound` ทั้งที่ error ถูกห่อไว้
- นับความยาวด้วย `len(string)` (ไบต์) แทนจำนวนตัวอักษร
- ใช้ map โดยไม่ล็อกเมื่อมีหลาย goroutine
- คืน slice/map ภายในออกไปตรง ๆ

## 10. Exercise: `ListByGroup`

เกณฑ์ผ่าน:

- เพิ่มเมธอด `ListByGroup` ใน interface, `MemoryRepository` และ `Service`
- คืนเฉพาะ exercise ของกลุ่มที่ขอ เรียงตาม ID
- กลุ่มที่ไม่รู้จักเป็น `*ValidationError` ไม่ใช่ลิสต์ว่าง
- มี test: 2 รายการของ `legs`, `back` ว่าง, กลุ่ม `neck` ผิด

**เฉลย** (Claude ใส่ตามคำขอประจำของผู้เรียน): `Service.ListByGroup` ใน `api/internal/workout/service.go`, `MemoryRepository.ListByGroup` ใน `memory.go`, test `TestListByGroup` ใน `service_test.go` รันแล้วผ่านด้วย `go test -count=1 ./...`

```go
func (s *Service) ListByGroup(g MuscleGroup) ([]Exercise, error) {
	if err := validateGroup(g); err != nil {
		return nil, err
	}
	return s.repo.ListByGroup(g)
}
```

ตรวจกลุ่มก่อนถาม repository: พิมพ์ผิดต้องเห็นเป็น error ไม่ใช่ "ไม่มีข้อมูล"

## 11. Knowledge Check

1. interface ของ Go ต่างจาก C# อย่างไร
2. ทำไมประกาศ `Repository` ในแพ็กเกจ `workout` ไม่ใช่แพ็กเกจของ `MemoryRepository`
3. `%w` ต่างจาก `%v` อย่างไร และ `errors.Is` ต่างจาก `==` อย่างไร
4. ทำไมนับชื่อด้วย `utf8.RuneCountInString` และมันนับ "ตัวอักษร" จริงหรือไม่
5. ทำไม `MemoryRepository` ต้องมี mutex
6. `ListByGroup` กับกลุ่ม `neck` ควรคืนอะไร ทำไม
7. บรรทัด `var _ Repository = (*MemoryRepository)(nil)` ทำอะไร
8. ทำไม `Add` ไม่รับ ID จากผู้เรียก

### เฉลย

1. ใน C# type ต้องประกาศ `: IRepo` ใน Go type ที่มี method ครบก็เป็นไปตาม interface โดยอัตโนมัติ (ตรวจตอน compile) จึงประกาศ interface ฝั่งผู้ใช้ได้
2. `Service` เป็นผู้ต้องการ จึงกำหนดว่าต้องการเมธอดอะไร implementation ใหม่ (Postgres) ใช้ได้โดยไม่แก้ `workout` และ test สลับ repository ปลอมได้
3. `%w` เก็บ error เดิมไว้ในห่อ `errors.Is` เดินผ่านห่อไปเทียบกับ sentinel ได้ ส่วน `%v` เหลือแต่ข้อความ; `==` เทียบ error ตัวนอกสุดเท่านั้น เจอเฉพาะเมื่อไม่ถูกห่อ
4. นับเป็น rune ไม่ใช่ไบต์ ตัวอักษรไทยหนึ่งตัวใช้ 3 ไบต์ ถ้าใช้ `len` จะปฏิเสธชื่อที่ยังสั้นกว่าขีดจำกัด แต่ rune ก็ไม่เท่ากับตัวอักษรที่ตาเห็น: สระและวรรณยุกต์เป็น rune แยก (`กี่` = 3) จึงเป็นข้อจำกัดที่ยอมรับตอนนี้
5. server เรียกจากหลาย goroutine พร้อมกัน map ใน Go ไม่ปลอดภัยเมื่อมีการเขียนพร้อมกับการอ่านหรือการเขียนอีกตัว runtime อาจหยุดโปรแกรมด้วย `fatal error: concurrent map writes` ซึ่ง `recover` จับไม่ได้ `RWMutex` ให้อ่านพร้อมกันได้ แต่เขียนทีละคน
6. `*ValidationError` เพราะพิมพ์ผิดเป็นความผิดของผู้เรียก ลิสต์ว่างจะทำให้คิดว่ายังไม่มีท่าในกลุ่มนั้น
7. ให้ compiler ตรวจว่า `*MemoryRepository` ครบเมธอดของ `Repository` ถ้าไม่ครบจะ compile ไม่ผ่านที่ไฟล์นี้ ไม่ใช่ไปพังที่ผู้ใช้
8. ถ้าผู้เรียกเลือก ID เองจะเขียนทับรายการอื่นได้ (`Save` เป็น upsert) หรือเดา ID ได้ เซิร์ฟเวอร์ออก ID สุ่ม 128 บิตเอง

## 12. ข้อจำกัดที่ยังเหลือ

- ยังไม่มี `context.Context` ใน interface: บทที่ 2–3 จะเพิ่ม และเป็นการเปลี่ยน interface (breaking change) ที่ตั้งใจให้เห็น
- ยังไม่มี HTTP, ฐานข้อมูล, `Delete`/`Update`
- `-race` ยังไม่ได้รัน
- กติกา Exercise (ชื่อ ≤ 100, 6 กลุ่ม) เป็นข้อเสนอ ยังรออนุมัติใน PROJECT_STATE

## อ่านต่อ

A Tour of Go และ Effective Go บน go.dev (ผู้เขียนไม่ได้เปิดหน้าเว็บใน session นี้)
