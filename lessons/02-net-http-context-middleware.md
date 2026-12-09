---
id: 02-net-http-context-middleware
phase: go-backend
title: "REST ด้วย net/http: handler, JSON, error mapping, middleware, context, graceful shutdown"
tier: must
estimated_hours: 4
prerequisites: ["01-go-fundamentals-and-toolchain"]
outcome: "เซิร์ฟเวอร์ REST ของ Exercise (POST/GET /exercises, GET /exercises/{id}, GET /exercises?group=) ที่ไม่รั่วข้อความ error ภายใน มี middleware 3 ตัว ส่ง context ลงถึง repository และปิดเครื่องแบบสุภาพ; อธิบายได้ว่า context ของ Go ต่างจาก CancellationToken อย่างไร"
tested_with: "go1.27.4 windows/amd64 (go.mod ตั้ง go 1.25.0) · golangci-lint v2.15.0 ผ่าน · go test -race: ไม่ได้รัน (Docker daemon ปิด)"
last_verified: 2026-12-09
---

# บทที่ 2 — REST ด้วย `net/http`

ไม่ใช้ framework: ไลบรารีมาตรฐานของ Go ทำ routing (ตั้งแต่ Go 1.22), อ่าน/เขียน JSON, middleware และ server ที่ปิดแบบสุภาพได้ครบ บทนี้ต่อยอดโค้ดบทที่ 1 (`workout.Service`) ด้วยชั้น HTTP โดย **ไม่ใส่กฎธุรกิจในชั้น HTTP**

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `gofmt -l .` (ไม่แสดงไฟล์), `go vet ./...` | ✅ |
| `go test -count=1 ./...` (3 แพ็กเกจ: `cmd/server`, `httpapi`, `workout`) | ✅ |
| `golangci-lint` v2.15.0 (0 issues) | ✅ |
| ทดสอบว่า test จับได้จริง: เปลี่ยน log จาก `r.Pattern` เป็น `r.URL` และลบ `DisallowUnknownFields` ชั่วคราว → `TestLogsHideRequestData` และ `TestCreateExerciseRejects` ล้ม แล้วคืนโค้ดเดิม | ✅ |
| รัน binary จริงที่พอร์ต 18080 แล้วยิง `curl` (201, list, 405 + `Allow`) | ✅ |
| Ctrl+C จริงบนเทอร์มินัล | ⏭️ ไม่ได้ลอง (ทดสอบการปิดแบบสุภาพด้วยการยกเลิก context ใน `TestRunServesAndShutsDownCleanly` แทน) |
| พอร์ต 8080 (ค่าเริ่มต้น) ว่างหรือไม่ | ⏭️ ไม่ได้ตรวจ |
| `go test -race` | ⏭️ ไม่ได้รัน: Docker daemon ปิดอยู่ |

## 1. Learning Objectives

1. เขียน handler และจัดเส้นทางด้วย pattern แบบ `"GET /exercises/{id}"`
2. อ่าน JSON อย่างปลอดภัย: จำกัดขนาด, ปฏิเสธ field แปลกปลอม, ปฏิเสธข้อมูลต่อท้าย
3. แปลง error เป็น HTTP status ที่จุดเดียว โดยไม่ส่งข้อความภายในให้ client
4. เขียน middleware (`func(http.Handler) http.Handler`): request ID, log, กัน panic
5. ส่ง `context` จาก request ลงถึง repository และรู้ว่าการยกเลิกคืออะไร
6. ตั้ง timeout ของ `http.Server`, ปิดแบบสุภาพด้วย `signal.NotifyContext`, ทดสอบด้วย `httptest`

## 2. เทียบกับที่รู้จัก

| เรื่อง | ASP.NET Core | Flask / FastAPI | Express | **Go** |
|---|---|---|---|---|
| Routing | `MapGet("/x/{id}")` | `@app.get("/x/{id}")` | `app.get("/x/:id")` | `mux.HandleFunc("GET /x/{id}", h)` + `r.PathValue("id")` |
| Middleware | `app.Use` | `before_request` / ASGI | `app.use(fn)` | ฟังก์ชันที่ห่อ handler: `func(http.Handler) http.Handler` |
| ส่ง dependency | DI container | `Depends` | closure | field ของ struct (`handlers{svc, log}`) |
| อ่าน body เป็น object | `[FromBody]` | pydantic | `express.json()` | `json.Decoder` เขียนเอง |
| ยกเลิกงาน | `CancellationToken` | แทบไม่มี | `AbortSignal` | `r.Context()` |
| ปิดสุภาพ | `IHostApplicationLifetime` | uvicorn | `server.close()` | `srv.Shutdown(ctx)` |

## 3. โค้ดที่เพิ่ม

```
api/cmd/server/main.go                 wiring เท่านั้น: listener, http.Server + timeout, ปิดสุภาพ
api/internal/httpapi/server.go         NewHandler: routes + ลำดับ middleware
api/internal/httpapi/exercises.go      handler + DTO (exerciseRequest/Response แยกจาก domain)
api/internal/httpapi/json.go           decodeJSON, writeJSON
api/internal/httpapi/errors.go         respondError: จุดเดียวที่แปลง error → status
api/internal/httpapi/middleware.go     requestID, logRequests, recoverPanic
api/internal/httpapi/server_test.go    ตาราง test ผ่าน httptest
api/cmd/server/main_test.go            เริ่ม/หยุด server จริงบนพอร์ตสุ่ม
api/internal/workout/*                 เพิ่ม ctx เป็นพารามิเตอร์แรกของ Service และ Repository
```

## 4. API (ข้อตกลงที่อนุมัติ)

| Method + path | ผลสำเร็จ |
|---|---|
| `POST /exercises` body `{"name","group"}` | 201 + header `Location` + `{"id","name","group"}` |
| `GET /exercises/{id}` | 200 + exercise |
| `GET /exercises?group=legs` | 200 + `{"items":[...]}` (ว่าง = `[]` ไม่ใช่ `null`) |

Error ทุกแบบใช้ซอง `{"error":{"code","field"?,"message"}}`:

| เหตุ | status | code |
|---|---|---|
| ผิดกฎโดเมน (ชื่อว่าง, กลุ่มไม่รู้จัก, ID ผิดรูปแบบ, ไม่ส่ง `group`) | 400 | `validation` (+ `field`) |
| JSON เสีย / field แปลก / มีข้อมูลต่อท้าย / ชนิดผิด | 400 | `invalid_json` |
| ไม่พบ | 404 | `not_found` |
| body เกิน 16 KiB | 413 | `too_large` |
| `Content-Type` ไม่ใช่ `application/json` | 415 | `unsupported_media_type` |
| client ยกเลิกคำขอ (`context.Canceled` **และ** ctx ของ request หมดอายุแล้ว) | 499 | `canceled` (log debug ไม่ใช่ error); `Canceled` ที่ ctx ของ request ยังไม่หมดเป็น 500 |
| ที่เหลือ (เช่น repository ล้ม) | 500 | `internal` (ข้อความกลาง ๆ) |

เมธอดผิด (เช่น `DELETE /exercises`) mux ตอบ 405 + header `Allow` เอง **ตัวข้อความเป็น plain text ไม่ใช่ซองของเรา** (ตรวจแล้วด้วย `curl`) ยอมรับไว้ก่อน

## 5. ประเด็นที่ควรอ่านในโค้ด

**5.1 แปลง error ที่จุดเดียว** (`errors.go`) `workout` รู้จักแค่ `ValidationError` และ `ErrNotFound` ไม่รู้จัก HTTP; `httpapi` เป็นคนเลือก status ถ้า error ไม่รู้จักจะเป็น 500 และเขียนสาเหตุจริงลง log พร้อม request ID เท่านั้น (`TestInternalErrorDoesNotLeak` ใส่ secret ใน error แล้วตรวจว่าไม่โผล่ใน body)

**5.2 อ่าน JSON** (`json.go`) ห้ามเชื่อ client: `MaxBytesReader` กัน body ใหญ่กินแรม, `DisallowUnknownFields` ทำให้ client ส่ง `"id"` มาเลือก ID เองไม่ได้ (ตรงกับกฎ "server กำหนด ID"), `Decode` ครั้งที่สองต้องเจอ `io.EOF` ไม่งั้นมีข้อมูลต่อท้าย และข้อความ error ของ decoder ถูกทิ้งเพราะอาจอ้างข้อมูลของ client

**5.3 DTO แยกจาก domain** `exerciseRequest` ไม่มี field `ID` ต่อให้ client ส่งมาก็ไม่มีที่ให้ใส่ และเปลี่ยนชื่อ field ใน JSON ได้โดยไม่แตะ `workout`

**5.4 ลำดับ middleware** `requestID → logRequests → recoverPanic → routes` (นอกไปใน) recover อยู่ในสุดเพื่อให้ panic กลายเป็น 500 ก่อนถึง `logRequests` ซึ่งจะ log `status=500` ได้ ถ้าวาง recover ไว้นอกสุด log จะไม่เห็นคำขอที่ panic (`TestPanicBecomes500`) ส่วน `requestID` อยู่นอกสุดเพื่อให้ทั้ง log และ recover ใช้ ID ได้

**5.5 log `r.Pattern` ไม่ใช่ `r.URL`** pattern คือ `GET /exercises/{id}` ไม่มี ID จริงและ query string ตามกฎ "ห้าม log query string" (`TestLogsHideRequestData`) ข้อสังเกตที่ตรวจแล้ว: ถ้า mux ไม่ match (เช่น 405) `r.Pattern` ว่าง

**5.6 context** ทุกเมธอดของ `Service`/`Repository` รับ `ctx` ตัวแรก `MemoryRepository` ตรวจ `ctx.Err()` ก่อนทำงาน (`TestCancelledContextStopsWork`) บทที่ 3 ส่ง ctx เดียวกันให้ pgx ซึ่งจะยกเลิก query กลางทางได้ นี่คือ breaking change ของ interface บทที่ 1 ที่บทที่ 1 บอกไว้ล่วงหน้า

**5.7 ปิดสุภาพ** (`main.go`) `signal.NotifyContext` ยกเลิก ctx เมื่อกด Ctrl+C แล้ว `srv.Shutdown` หยุดรับคำขอใหม่และรอคำขอเดิมไม่เกิน 10 วินาที ไม่ตั้ง `BaseContext` เป็น ctx ตัวนี้โดยตั้งใจ ไม่งั้นคำขอที่กำลังทำงานจะถูกยกเลิกทันทีที่กด Ctrl+C ไม่เหลืออะไรให้รอ

## 6. Common Mistakes

- ใช้ `http.ListenAndServe` ตรง ๆ: ไม่มี timeout ลูกค้าช้าค้าง connection ได้ตลอด
- ลืม `return` หลังเขียน error: handler ทำงานต่อและเขียนทับ response
- ส่ง `err.Error()` ให้ client
- เรียก `w.WriteHeader` หลัง `w.Write` (status ถูกส่งไปแล้ว ตั้งใหม่ไม่ได้)
- log URL แล้ว ID/query รั่วลง log
- ลืมว่า `nil` slice เข้ารหัสเป็น `null` ไม่ใช่ `[]`

## 7. Exercise: `GET /exercises?group=`

เกณฑ์ผ่าน: คืน `{"items":[...]}` เฉพาะกลุ่มที่ขอ; กลุ่มว่าง/ไม่ส่ง/ไม่รู้จัก = 400 ที่ field `group`; ไม่มีข้อมูล = `[]` ไม่ใช่ `null`; มี test

**เฉลย** (Claude ใส่ตามคำขอประจำของผู้เรียน): `listExercises` ใน `api/internal/httpapi/exercises.go`, route ใน `server.go`, test `TestListExercises` ใน `server_test.go` รันแล้วผ่าน

```go
items := make([]exerciseResponse, 0, len(list)) // not nil: nil would encode as null
for _, e := range list {
	items = append(items, toResponse(e))
}
writeJSON(w, http.StatusOK, listResponse{Items: items})
```

## 8. Knowledge Check

1. ทำไม `httpapi` เป็นคนแปลง error เป็น status แทนที่ `workout` จะคืน status code
2. `DisallowUnknownFields` กันอะไร และทำไมต้องตรวจข้อมูลต่อท้ายด้วย
3. กด Ctrl+C ระหว่างมีคำขอค้างอยู่ จะเกิดอะไรขึ้น และอะไรจำกัดเวลา
4. ทำไม log `r.Pattern` ไม่ log `r.URL`
5. ถ้าสลับให้ `recoverPanic` อยู่นอก `logRequests` จะเปลี่ยนอย่างไร
6. `r.Context()` ต่างจาก `CancellationToken` ของ C# อย่างไร และใครเป็นคนยกเลิก

### เฉลย

1. `workout` ต้องไม่รู้จัก HTTP (ตาราง layer ใน CONTEXT.md) ถ้าวันหนึ่งมี CLI หรือ gRPC ใช้ `Service` เดิม ก็แปลง error เป็นแบบของตัวเอง
2. กัน client ส่ง field ที่เราไม่ได้ตั้งใจรับ (เช่น `id`) และจับพิมพ์ผิด ส่วนข้อมูลต่อท้ายเช่น `{...}{...}` ถ้าไม่ตรวจ decoder อ่านแค่ค่าแรกแล้วเงียบ ทำให้ request ที่เสียดูเหมือนปกติ
3. `Shutdown` หยุดรับ connection ใหม่ แล้วรอคำขอที่ค้างจนเสร็จ ไม่เกิน `shutdownTimeout` (10 วินาที) ถ้าเกิน `Shutdown` คืน error (ctx ของมันหมดเวลา) หมายเหตุ: `WriteTimeout` ไม่ได้หยุด handler ที่ยังทำงาน มันแค่ทำให้การเขียน response หลังหมดเวลาล้มเหลว (ตรวจจาก `go doc`) ดังนั้น handler ที่ช้าต้องดู `ctx` เอง
4. pattern ไม่มีค่าที่ client ส่งมา (ID, query) จึงไม่เอาข้อมูลของผู้ใช้เข้า log และจัดกลุ่มสถิติต่อ route ได้
5. panic จะผ่าน `logRequests` ไปก่อนถูกจับ `logRequests` ไม่ได้ทำงานต่อ (บรรทัด log ไม่ถูกเขียน) คำขอที่พังจึงหายจาก access log
6. คล้ายกัน (ส่งต่อลงไปทุกชั้น, ตรวจ `ctx.Err()`/`ctx.Done()`) แต่ใน Go เป็นพารามิเตอร์แรกตามธรรมเนียมและเป็นค่าเดียวที่พกทั้งการยกเลิก, deadline และค่าตามคำขอ (request ID); ผู้ยกเลิกคือ net/http เมื่อ client ตัดการเชื่อมต่อ หรือโค้ดที่เรียก `cancel()`

## 9. ข้อจำกัดที่ยังเหลือ

- ข้อมูลอยู่ในหน่วยความจำ หายเมื่อปิด server (บทที่ 3 ใช้ PostgreSQL)
- ยังไม่มี auth, CORS, rate limit, `Delete`/`Update`, ลิสต์ทั้งหมดโดยไม่ระบุกลุ่ม
- 404/405 ของ mux เป็น plain text ไม่ใช่ซอง error ของเรา
- `recoverPanic` log ค่า panic: ปลอดภัยตราบที่ไม่มีใครเอาข้อมูลสุขภาพใส่ใน `panic(...)`
- client ยกเลิกกลางคัน (`context.Canceled` และ ctx ของ request หมดอายุ) ตอบ 499 (รหัสไม่เป็นทางการของ nginx) และ log ระดับ debug ไม่ใช่ error (`TestClientCancelIsNotAServerError`)
- panic หลัง handler เขียน header ไปแล้ว: client ได้ status เดิม แต่ log บันทึก 500
- `respondError` log `err` ตรง ๆ: repository ต้องไม่ใส่ DSN/query/ข้อมูลสุขภาพลงใน error
- `-race` ยังไม่ได้รัน; พอร์ต 8080 ยังไม่ได้ตรวจว่าว่าง

## อ่านต่อ

เอกสาร `net/http` และ `log/slog` ที่ pkg.go.dev (ผู้เขียนใช้ `go doc` ตรวจสิ่งที่ยืนยันได้ ไม่ได้เปิดหน้าเว็บใน session นี้)
