---
id: 12a-auth-profile
phase: go-backend
title: "Login, session และ Profile บน server"
tier: must
estimated_hours: 6
prerequisites: ["02-net-http-context-middleware", "03-postgres-pgx-migrations", "04-profile-domain", "11-workout-log-program"]
outcome: "สมัครและเข้าสู่ระบบได้ และสำรองโปรไฟล์ไว้ในบัญชีโดยที่ผู้ใช้ยินยอมก่อน"
tested_with: "go1.27.4 (go.mod 1.26.0) · golang.org/x/crypto v0.61.0 · PostgreSQL 17 · Node v26.14.0 · react 19.3.1 · vitest 5.1.2"
last_verified: 2026-12-10
---

# บทที่ 12a — Login, session และ Profile บน server

บทที่ 12 เดิมใหญ่เกินไป จึงแยกเป็นสองบท บทนี้ทำบัญชีและโปรไฟล์ ส่วน 12b จะทำ sync ของการฝึกกับโปรแกรม

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `api/`: `gofmt`, `go vet`, golangci-lint v2.15.0, `govulncheck`, `go test` | ✅ |
| integration test บน Postgres 17 (container ชั่วคราว) | ✅ |
| `go test -race` ใน Docker `golang:1.26` (ข้าม integration) | ✅ |
| `web/`: lint, typecheck, build, `npm test` 266 ข้อ | ✅ |
| mutation 9 จุด (ข้อ 6) ทำให้ test ล้ม แล้วคืนค่า | ✅ |
| Edge headless + `npm run preview` + API: สมัคร, ยินยอม, sync, ออกจากระบบ, ลบในเครื่อง, เข้าใหม่แล้วดึงกลับ, ลบบัญชี, จอ 360px (ข้อมูลสังเคราะห์) | ✅ |
| Opus review รอบ 1 (PR #24) แก้แล้ว | ✅ |
| iPhone จริง, Safari | ⏭️ ยังไม่ได้ลอง |

## 1. Learning Objectives

1. เก็บรหัสผ่านและ session อย่างปลอดภัย
2. ใช้ middleware กั้น route ที่ต้อง login
3. กัน CSRF
4. ส่ง error หลายฟิลด์จาก `errors.Join`
5. ให้ข้อมูลมีเจ้าของ และแก้ข้อมูลชนกันแบบ last writer wins

## 2. เทียบกับที่รู้จัก

| เรื่อง | ที่รู้จัก | ในบทนี้ |
|---|---|---|
| cookie login | ASP.NET Identity, Django session | `internal/auth` + `requireUser` |
| จำกัดงานพร้อมกัน | `SemaphoreSlim` | buffered channel ใน `Hasher` |
| กัน CSRF | antiforgery token | `http.CrossOriginProtection` |
| หลาย error | `ModelState` | `errors.Join` + `fields[]` |
| upsert มีเงื่อนไข | `MERGE ... WHEN MATCHED AND` | `ON CONFLICT DO UPDATE ... WHERE` |

## 3. โครงสร้าง

| ที่ | หน้าที่ |
|---|---|
| `api/internal/auth/` | user, password, token, session, จำกัดจำนวนครั้ง, repository + contract test |
| `api/internal/profile/` | เพิ่ม `Service`, `Repository`, `Restore` |
| `api/internal/postgres/` | `users.go`, `profiles.go`, migration `0003`, `0004` |
| `api/internal/httpapi/` | `auth.go`, `profile.go`, CSRF, `fields[]` |
| `web/src/auth/` | หน้าบัญชีและการเรียก endpoint |
| `web/src/sync/` | ส่งและรับโปรไฟล์, บันทึกว่าเครื่องนี้เป็นของบัญชีใด |

## 4. หัวใจของบท

### 4.1 รหัสผ่านกับ token ใช้ hash คนละแบบ

รหัสผ่านคนคิดเอง เดาได้ จึงต้องใช้ hash ที่ช้าและกินหน่วยความจำ (argon2id, 19 MiB) พร้อม salt ส่วน session token สุ่ม 256 บิต เดาไม่ได้ จึงใช้ SHA-256 พอ ฐานข้อมูลเก็บแต่ hash ทั้งสองอย่าง

ชื่อผู้ใช้ที่ไม่มีอยู่ก็ยัง hash หนึ่งครั้ง และตอบ `bad_credentials` เหมือนรหัสผิด เพื่อไม่ให้รู้ว่ามีชื่อไหนบ้าง (การสมัครยังบอกว่าชื่อซ้ำ ยอมรับเพราะปิดรับสมัครเป็นค่าเริ่มต้น)

### 4.2 Cookie ไม่ใช่ token ใน JavaScript

cookie เป็น `HttpOnly` สคริปต์อ่านไม่ได้ `SameSite=Lax` ไม่ติดไปกับ POST/PUT จากเว็บอื่น (ยังติดไปกับ GET ที่เปิดหน้าใหม่ จึงต้องให้การเปลี่ยนข้อมูลเป็น POST/PUT เท่านั้น) และ server ลบ session ได้ทันที (JWT ทำแบบนี้เองไม่ได้) ข้อแลกเปลี่ยน: web กับ API ต้องอยู่ origin เดียวกัน

### 4.3 CSRF

`CrossOriginProtection` ดู `Sec-Fetch-Site` หรือเทียบ `Origin` กับ `Host` ใน dev จึงตั้ง `changeOrigin: false` ที่ proxy ของ Vite เพื่อรักษา `Host` เดิม

### 4.4 ส่ง user เป็น argument

`requireUser` รับ handler ชนิด `func(w, r, auth.User)` แทนการใส่ user ใน context handler ชนิดนี้จึงลงทะเบียนโดยไม่ผ่าน `requireUser` ไม่ได้ (แต่ถ้าเขียน handler ใหม่เป็น `func(w, r)` ธรรมดา compiler ไม่เตือน)

### 4.5 เจ้าของข้อมูล

endpoint คือ `/me/profile` ไม่มี ID ใน URL ผู้ใช้จึงขอของคนอื่นไม่ได้ ตาราง `profiles` ใช้ `user_id` เป็น primary key และ `ON DELETE CASCADE`

### 4.6 หลายฟิลด์

`errors.As` คืนตัวแรกตัวเดียว `fieldErrors` จึงเดินต้นไม้ของ `Unwrap() []error` เอง ซองเดิมยังมี `field` เป็นตัวแรก client เก่าไม่พัง

### 4.7 Last writer wins

`PUT` ตอบ 200 พร้อมตัวที่ชนะเสมอ การตรวจ "ใหม่กว่าไหม" อยู่ใน `WHERE` ของ upsert จึงเป็นขั้นเดียวกับการเขียน ฝั่งเครื่อง `adoptProfile` ก็อ่านและเขียนใน transaction เดียว และไม่ทับฟอร์มที่กรอกค้าง

### 4.8 ยินยอมก่อนส่ง

เครื่องส่งโปรไฟล์ไปเมื่อผู้ใช้กดตกลง และหลังจากนั้นส่งทุกครั้งที่บันทึกโปรไฟล์ เครื่องจำ ID บัญชีไว้ บัญชีอื่น login บนเครื่องเดียวกันจะอัปโหลดไม่ได้ ฟิลด์ที่ส่งเขียนไว้ทีละตัวใน `sync/profileApi.ts`

## 5. ลองรัน

```bash
scripts/dev.sh    # เปิดรับสมัครให้อัตโนมัติ
```

เปิด `http://localhost:5173` กดรูปเฟือง แล้วสร้างบัญชี ถ้าใช้ PostgreSQL ให้รัน `go run ./cmd/migrate` ก่อน ถ้าเบราว์เซอร์ไม่รับ cookie `Secure` บน localhost ให้ตั้ง `COOKIE_SECURE=0` (เฉพาะ dev)

## 6. Mutation ที่ลอง

| ทำให้พัง | ผล |
|---|---|
| ของเก่ากว่าทับของใหม่ได้ (memory) | ล้ม |
| ถอด CSRF | ล้ม |
| เก็บ token ดิบ | ล้ม |
| ไม่ดูวันหมดอายุ | ล้ม |
| รหัสผิดก็ผ่าน | ล้ม |
| ส่ง % ไขมันไปด้วย | ล้ม |
| ทับฟอร์มที่กรอกค้าง | ล้ม |
| บัญชีอื่นอัปโหลดได้ | ล้ม |
| ลบข้อมูลแล้วยังจำเจ้าของ | ล้ม |

### สิ่งที่ review พบ

หลัง "ลบข้อมูลของฉัน" การ์ดบัญชียังจำสถานะเก่า กด Sync ก่อนออกจากระบบเสร็จจะดึงโปรไฟล์กลับลงเครื่อง ตอนนี้ `sync` ตรวจเจ้าของเครื่องใหม่ทุกครั้ง และการ์ดถูกสร้างใหม่หลังออกจากระบบ บทเรียน: state บนจออาจเก่ากว่าข้อมูลในเครื่อง ให้ตรวจเงื่อนไขตอนจะทำ ไม่ใช่ตอนวาดจอ

## 7. ข้อจำกัดที่ยังเหลือ

- ไม่มีการรีเซ็ตหรือเปลี่ยนรหัสผ่าน
- จำกัดการ login 5 ครั้งต่อ IP+ชื่อ และ 20 ครั้งต่อ IP ต่อนาที แต่ไม่จำกัดต่อชื่อจากหลาย IP (ถ้าจำกัด คนอื่นจะล็อกเจ้าของบัญชีได้)
- ตัวจำกัดจำนวนครั้งอยู่ในหน่วยความจำ และนับตาม IP ของ connection หลัง reverse proxy ต้องแก้ในบท 13
- เวลาของเครื่องเป็นตัวตัดสิน เครื่องที่นาฬิกาเร็ว (ไม่เกิน 1 วัน) จะชนะ และการแก้อีกเครื่องหายโดยไม่แจ้ง
- ออกจากระบบตอน offline ไม่สำเร็จ cookie ยังอยู่จนหมดอายุ
- โปรไฟล์บน server ไม่ถูกเข้ารหัสโดยแอป
- `POST /exercises` ยังไม่ต้อง login (ไว้ใน 12b)

## 8. Exercise

**ออกจากระบบทุกเครื่อง** (Claude ทำให้ตามคำขอผู้เรียน): ดู `Service.LogoutAll`, `POST /auth/logout-all`, ปุ่มในหน้าบัญชี และ `TestLogoutAllEndsEverySession`

**ลองเอง:** เปลี่ยนรหัสผ่าน `POST /me/password` รับรหัสเดิมกับรหัสใหม่ แล้วยกเลิก session อื่นทั้งหมด

## 9. Knowledge Check

1. ทำไมเก็บ SHA-256 ของ token ไม่ใช่ token
2. ทำไม SHA-256 พอสำหรับ token แต่ไม่พอสำหรับรหัสผ่าน
3. ทำไมรหัสผิดตอนลบบัญชีตอบ 403 ไม่ใช่ 401
4. ถ้าตรวจ "ใหม่กว่าไหม" ด้วย SELECT แล้วค่อย UPDATE จะพังอย่างไร
5. ทำไม `toWire` เขียนฟิลด์ทีละตัวแทนการ spread

### เฉลย (ย่อ)

1. ถ้าฐานข้อมูลรั่ว ค่าที่ได้ใช้ login ไม่ได้
2. token สุ่มยาวจนเดาไม่ได้ รหัสผ่านเดาได้ จึงต้องทำให้การเดาแพง
3. session ยังใช้ได้ 401 จะทำให้ client คิดว่าหลุดจากระบบ
4. สองคำขออ่านค่าเดิมพร้อมกัน แล้วของเก่ากว่าเขียนทีหลังทับได้
5. type เพิ่มฟิลด์ได้ (เช่น `bodyFatPercent`) spread จะส่งข้อมูลที่ผู้ใช้ไม่ได้ยินยอม
