# PROJECT_STATE

> อัปเดตล่าสุด: 10 ธ.ค. 2026 · โดย: บทที่ 10

## Current
- บทที่ 10: เขียนแล้วใน branch `worktree-lesson-10-inbody-store` PR #20; Opus review รอบ 1 ไม่พบบั๊กร้ายแรง แก้แล้ว (`npm test` 205 ผ่าน)
- บทที่ 9: เขียนแล้วใน branch `worktree-lesson-09-inbody-csv` (PR #19; Opus review รอบ 1 แก้แล้ว: บรรทัดว่างท้ายไฟล์, หัวซ้ำหลายครั้ง, ถ้อยคำ; `npm test` 183 ผ่าน)
- บทที่ 8: เขียนแล้ว (PR #17; ผ่าน Opus review 3 รอบ; CI ผ่านครบ; merge ตามคำสั่งผู้เรียน)
- บทที่ 7: เขียนแล้ว (PR #16; ผ่าน Opus review 3 รอบ; CI ผ่านครบ; merge ตามคำสั่งผู้เรียน)
- Phase: Go backend (บทที่ 3 merge แล้วผ่าน PR #7; บทที่ 4 merge ผ่าน PR #10 แล้ว (ผ่าน Opus review 3 รอบ))
- บทที่ 6: เขียนแล้ว (PR #13; ผ่าน Opus review 2 รอบ; merge ตามคำสั่งผู้เรียน)
- สถานะ: บทที่ 1–5 เขียนแล้ว (Claude ทำ Exercise ตามคำขอผู้เรียน); มี `web/` (หน้า Exercise), ยังไม่มี `api/internal/coach`; CI Go (PR #8) และ `web-ci.yml` (ยังไม่เคยรันบน GitHub) — บทที่ 5: PR #11 (branch `worktree-lesson-05-react-basics`) เปิดแล้ว ผ่าน Opus review รอบ 1 แก้แล้ว รอรอบถัดไป/merge
- หมายเหตุ: งานแก้ไฟล์ทำใน worktree; branch/worktree ของ PR #7 ลบแล้ว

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
| 2026-12-10 | บทที่ 4: domain อย่างเดียว (`internal/profile`) ไม่มี DB/HTTP จนกว่าจะมี auth+sync (บทที่ 12); อายุ 18–100 นับเป็นปี; ฟิลด์ snake_case (`weight_kg`…); รายงานทุกช่องที่ผิด (`errors.Join`); รับ float ที่ finite ทุกค่า (UI ปัดเอง); `now` ส่งเข้ามา เขตเวลาให้ผู้เรียกเลือก; กฎ BMI < 18.5 ไว้บทที่ 6; test vector validation ร่วมรอบทที่ 6; ระดับกิจกรรม `sedentary/light/moderate/active/very_active`; Exercise = `WithWeight` | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนเลือก 4 ข้อ: ขอบเขต, อายุ, ชื่อฟิลด์, วิธีรายงาน error และอนุมัติแผน; ที่เหลือเป็นค่าแนะนำของ Opus ที่ผู้เรียนไม่ได้ปฏิเสธ) |
| 2026-12-10 | CI ของ Go: `go-ci.yml` (lint/test/vulncheck/integration; integration ใช้ service container `postgres:17`), `codeql.yml` (Go + actions), `dependabot.yml` (gomod, github-actions, docker); actions ปักด้วย SHA; เพิ่ม `toolchain go1.26.12` ใน `api/go.mod` | golangci-lint v2.15.0 และ govulncheck ต้องใช้ Go 1.26+ แต่ setup-go ใช้ `GOTOOLCHAIN=local`; ตัด `paths:` filter เพราะ required check ที่ถูกข้ามทำให้ PR ค้าง | อนุมัติ 2026-12-10 (แผนผ่าน Opus review) |
| 2026-12-10 | บทที่ 5: `web/` = Vite + React + TS strict; dev proxy `/api` → Go (ไม่เพิ่ม CORS ใน Go จนบท 12–13); type เขียนมือ ไม่ codegen; ผลลัพธ์ API เป็น discriminated union; `useState`/`useEffect` ล้วน; `typescript` ปัก 6.0.3 (typescript-eslint 8.75.0 รองรับ `<6.1.0`); เพิ่ม `web-ci.yml` แต่ยังไม่เป็น required check จนกว่าจะผ่านเขียวครั้งแรก; ขอบเขต = list + create, ค้นด้วย ID เป็น Exercise | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนอนุมัติตามค่าแนะนำทั้ง 4 ข้อ) |
| 2026-12-10 | UI ของ `web/` ใช้ Tailwind CSS v4 (`@tailwindcss/vite`, ปัก 4.3.5, token ใน `@theme`), มือถือก่อน, ธีมสว่าง/มืดตามระบบ; กติกาอยู่ใน `DESIGN.md` | ผู้เรียนสั่ง | อนุมัติ 2026-12-10 |
| 2026-12-10 | บทที่ 6: `web/src/energy` + package จริง `api/internal/energy`; vector ร่วมที่ `testdata/energy/`; เพิ่มน้ำหนัก +200/+275/+350; ช่วง TDEE = BMR ±10% × ตัวคูณ ±0.0875; พื้นใช้เฉพาะเป้าลด + คำเตือน 2 ตัว; vector validation เฉพาะตัวเลข + % ไขมัน | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนเลือกค่าแนะนำทั้ง 5 ข้อ) |
| 2026-12-10 | บทที่ 7: `vite-plugin-pwa` แบบ `injectManifest` + `sw.ts` เขียนเอง; IndexedDB ใช้ API ดิบ; เก็บเฉพาะ list ของ Exercise; อัปเดตแบบถามก่อน; ไม่ cache `/api`; icon สร้างด้วย script ในเครื่อง ไม่ใช้ assets-generator | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "อนุมัติ" ตามค่าแนะนำ; เรื่อง icon Claude เปลี่ยนเองตอนทำ) |
| 2026-12-10 | UI ของ `web/` สองภาษา ไทย/อังกฤษ: i18n เขียนเอง (ไม่เพิ่ม library), เริ่มตามภาษาเครื่อง + ปุ่มสลับ, API คงเป็นอังกฤษ (client แปลจาก `code`), วันที่ไทยเป็น พ.ศ., manifest คงอังกฤษ; เป็นงานฟีเจอร์ ไม่ใช่บทเรียน ทำก่อนบทที่ 8 | ผู้เรียนสั่ง | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "ทำเลย") |
| 2026-12-10 | บทที่ 8: "Not now" เลื่อน onboarding ได้; หน้า 2 = วันซ้อม/ประสบการณ์/อุปกรณ์ หน้า 3 = % ไขมัน + แท็กอาการบาดเจ็บ (ไม่มีหน่วย, ไม่มีข้อความอิสระ); autosave draft 400 ms; "Delete my data" ลบเฉพาะ draft + profile; ไม่มี router; IndexedDB v3 | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "ทำเลย" ตามค่าแนะนำทั้ง 4 ข้อ) |
| 2026-12-10 | บทที่ 9: อ่านและตรวจ CSV เท่านั้น (การ์ดตรวจไฟล์ ไม่บันทึก); `web/src/inbody`; 6 คอลัมน์; แถวผิดปฏิเสธทั้งไฟล์; เวลาไทยคงที่ +07:00; ไม่เพิ่ม dependency; หัวคอลัมน์จากบรรทัดแรกที่ผู้เรียนส่งให้ | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "ทำต่อเลย" ตามค่าแนะนำ) |
| 2026-12-10 | บทที่ 10: เก็บเฉพาะคอลัมน์ตัวเลข (ทิ้งข้อความ แทนที่ "เก็บทุกคอลัมน์"); เวลาตรงแต่ค่าต่าง = ไฟล์ใหม่แทนทั้งแถว; เวลาซ้ำค่าต่างในไฟล์เดียว = ห้ามบันทึก; สลับจอด้วย state ไม่มี router; IndexedDB v4 | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "อนุมัติให้ทำตามแผนนี้") |

## Verified Versions
| รายการ | เวอร์ชัน | ตรวจเมื่อ | แหล่ง |
|---|---|---|---|
| Go (ที่ใช้ทดสอบ) | go1.27.4 windows/amd64; `go.mod` = 1.25.0 | 2026-12-09 | `go version` บนเครื่องผู้เรียน |
| pgx | v5.13.0 (ตัวล่าสุดใน `go list -m -versions`); `go` ใน `go.mod` ยัง 1.25.0 | 2026-12-09 | `go get` + `go mod tidy` |
| PostgreSQL | 17.6 (image `postgres:17`) | 2026-12-09 | log ของ container |
| Node | v26.14.0 (ไม่ได้ใช้ในบทที่ 1) | 2026-12-09 | `node -v` |
| Docker | 29.10.1 | 2026-12-09 | `docker -v` |
| npm | 12.2.3 | 2026-12-10 | `npm -v` |
| React / Vite / TypeScript / Vitest / ESLint / typescript-eslint | 19.3.1 / 8.4.2 / 6.0.3 (npm latest = 7.0.2 แต่ typescript-eslint 8.75.0 รองรับ `<6.1.0`) / 5.1.2 / 10.16.0 / 8.75.0 | 2026-12-10 | `npm view`, `npm install` ผ่านและ `package-lock.json` |
| Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`) | 4.3.5 | 2026-12-10 | `npm view` + `package-lock.json` |
| `vite-plugin-pwa` / `workbox-*` / `fake-indexeddb` | 2.0.0 / 7.4.1 / 6.2.9 | 2026-12-10 | `npm install` + `package-lock.json` |
| SDK ของ LLM (Go) | **ยังไม่ตรวจ** | — | ตรวจตอนเริ่มบทที่ใช้ |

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
- 2026-12-10: PR #7 (บทที่ 3) ผ่าน Opus review 3 รอบ (0 บั๊กร้ายแรงทุกรอบ) แล้ว merge โดยผู้เรียนสั่ง; แก้ตามรีวิว: error ของ repository รั่ว user/database/host เมื่อ DB ล่มหลังเริ่ม (เพิ่ม `dbError`; ปิดการแปลงแล้ว test ล้มจริง), test cancel ให้ยกเลิกระหว่าง query จริง (`pg_sleep`), test changed-file ตรวจข้อความ, ลบ test นับ 2 แถวที่ผูกเลข, `TestDBErrorKeepsContextCause` ครอบคลุมกิ่ง context ของ `dbError`, ปรับคำอธิบาย `COLLATE "C"` และข้ออ้างเรื่อง error ในบท; ผล ณ commit สุดท้าย `fde95d8`: `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, golangci-lint v2.15.0 = 0 issues, `go test -count=1 ./...` ผ่านพร้อม `TEST_DATABASE_URL`; ลบ branch และ worktree แล้ว
- 2026-12-10: บทที่ 4 เขียนแล้ว: `api/internal/profile` (`profile.go`, `enums.go`, `errors.go`, `redact.go`, test, fuzz), `lessons/04-profile-domain.md`; Exercise `WithWeight` ทำโดย Claude ตามคำขอผู้เรียน (memory finish-lesson-and-teach)
- รันแล้ว 2026-12-10 (บทที่ 4): `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, golangci-lint v2.15.0 = 0 issues, `go test -count=1 ./...` ผ่านทุกแพ็กเกจ (integration Postgres ถูก skip), fuzz 15 วินาที ~2.7 ล้านรอบไม่พบ failure, mutation 3 จุด (ลบ `IsNaN`, `>` เป็น `>=`, เปลี่ยนชื่อ `LogValue`) ทำให้ test ล้มจริง
- 2026-12-10: เปิด branch protection บน `master` (ต้องผ่าน PR, 0 approval, ห้าม force-push/ลบ branch, `enforce_admins` ปิด) และตั้ง required status checks: `lint`, `test`, `vulncheck`, `integration` (ไม่รวม CodeQL; ตรวจจากผลตอบกลับของ API); เขียน CI ใน branch `worktree-ci-go` (PR #8): ที่ head `fde52ef` check ผ่านหมดบน GitHub (lint, test, vulncheck, integration 38s, codeql); Opus review PR #8 พบ 0 บั๊กร้ายแรง แก้แล้ว: integration ล้มเฉพาะข้อความ `TEST_DATABASE_URL not set` (ไม่ใช่ SKIP ทุกแบบ), CodeQL เพิ่มภาษา `actions`, Dependabot เพิ่ม `docker`, แก้ถ้อยคำใน go.mod/README/CLAUDE.md; ไม่ได้ทำ: pin digest ของ `postgres:17` (ใช้ Dependabot docker แทน); ผล CI หลังแก้ดูที่ PR
- 2026-12-10: บทที่ 5 เขียนแล้ว: `web/` (Vite + React + TS: `src/exercises/`, `src/api/client.ts`, test), `.github/workflows/web-ci.yml`, `lessons/05-typescript-react-basics.md`, แก้ CLAUDE.md/README/ROADMAP; Exercise "Find by ID" (`ExerciseLookup`) ทำโดย Claude ตามคำขอผู้เรียน (memory finish-lesson-and-teach)
- รันแล้ว 2026-12-10 (บทที่ 5): ใน `web/` `npm run lint` 0 ปัญหา, `npm run typecheck` ผ่าน, `npm test` 22 test ผ่าน, `npm run build` ผ่าน; mutation 2 จุด (`.length` แทน `Array.from`, ปิดกิ่งแมป error ตามฟิลด์) ทำให้ test ล้มจริง; smoke test Go พอร์ต 18080 + Vite พอร์ต 15173 + `curl` ผ่าน proxy; ไม่ได้ทำ: เปิดเบราว์เซอร์จริง, `web-ci.yml` บน GitHub, Go ไม่ได้รันซ้ำ (ไม่ได้แก้)
- 2026-12-10: Opus review PR #11 รอบ 1 พบ 1 บั๊ก (abort ระหว่างอ่าน body กลายเป็น `bad_response` ปลอมจนแสดง error บนกลุ่มใหม่) + 9 ความเสี่ยง + nit; แก้แล้ว: `readJSON` rethrow `AbortError`, `ExercisesPage` ติดป้ายกลุ่มให้ state และทิ้งคำตอบที่ถูก abort, ช่อง Find by ID ปิดปุ่มระหว่างรอ, `goTrim` ตัดแบบ Go (U+0085/U+FEFF), `@returns`, `aria-describedby` ของ group, `tsconfig.test.json`, test เพิ่ม (race ของหน้า, abort ระหว่างอ่าน body, `waitFor`, เช็ค fetch ถูกเรียก); หลังแก้: `npm run lint` 0 ปัญหา, `typecheck`/`build` ผ่าน, `npm test` 27 test ผ่าน, mutation 2 จุดใหม่ทำให้ test ล้มจริง; ยังไม่ทำ: `NOSONAR` ที่ proxy (ยังไม่รู้ว่า Sonar เตือนจริง)
- 2026-12-10: Opus review PR #11 รอบ 2: ไม่พบบั๊กร้ายแรง fix รอบ 1 ถูกต้องครบ (เทียบช่องว่างทุก code point ของ JS กับ Go ตรงกันยกเว้น U+0085/U+FEFF); แก้ตามนั้น: `goTrim` เป็นลูป index (regex เดิมช้าแบบ quadratic), `isAbortError` เช็คชื่อแทน `instanceof` (test พิสูจน์ว่า `instanceof Error` พลาดข้าม realm), `readOnly` ช่อง Find by ID ระหว่างรอ, แก้ comment/บทที่พูดเกิน, test เพิ่ม 3 (`goTrim` ว่าง/ช่องว่างยาว/surrogate); หลังแก้: `lint` 0 ปัญหา, `typecheck`/`build` ผ่าน, `npm test` 30 test ผ่าน; ไม่ได้ลอง mutation ว่า test ช่องว่างยาวจับ regex เดิมได้จริง
- 2026-12-10: ใส่ Tailwind CSS ให้หน้า Exercise และเขียน `DESIGN.md` (branch `worktree-tailwind`); รันแล้ว: lint, typecheck, test 30 ผ่าน, build, `npm audit` 0, ดูภาพ Edge headless ธีมมืด; ยังไม่ดูธีมสว่าง
- 2026-12-10: PR #14 (Tailwind + `DESIGN.md`) ผ่าน Opus review 2 รอบ (รอบ 1: 5 ข้อเล็กน้อย แก้แล้ว; รอบ 2: ไม่พบ) แก้ conflict กับบทที่ 6 แล้ว CI ผ่านครบ ผู้เรียนสั่ง merge และลบ worktree/branch
- 2026-12-10: บทที่ 6 เขียนแล้ว (Exercise `leanMassMismatch` ทำโดย Claude ตามคำขอผู้เรียน); `web/`: lint, typecheck, build ผ่าน, `npm test` 58 test ผ่าน; `api/`: gofmt, vet, golangci-lint v2.15.0, test, `mod tidy -diff` ผ่าน (integration ถูก skip); mutation 3 จุดทำให้ test ล้มจริง; ไม่ได้ทำตอนนั้น: `-race`, CI (ผ่านทีหลังบน PR #13); ยังไม่ได้ตรวจสูตรกับแหล่งอ้างอิง
- 2026-12-10: PR #13 CI ผ่านครบ (lint, test พร้อม `-race`, vulncheck, integration, web, CodeQL) ผู้เรียนสั่ง merge และลบ worktree/branch
- 2026-12-10: Opus review PR #13 รอบ 1: ไม่พบบั๊กในตัวเลข; แก้ข้ออ้างผิดในบท (ช่วง TDEE, เหตุผลกฎ 1%), ตาราง CONTEXT, ปีเกิดทศนิยมใน TS, เพิ่ม vector 2 กรณี (พื้นสูงกว่า TDEE, unspecified ลด); ไม่แก้: path ของ vector ใน TS ยังอิง `process.cwd()` (ต้องรันจาก `web/` ตาม CLAUDE.md)
- 2026-12-10: บทที่ 7 เขียนแล้ว (Exercise: DB v2 + Find by ID ออฟไลน์ ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 77 test ผ่าน; mutation 2 จุดทำให้ test ล้มจริง; Edge headless + preview: ปิด server แล้วยังเปิดได้, banner อัปเดตทำงาน; ไม่ได้ทำ: iPhone จริง, ดูปุ่มติดตั้งด้วยตา, CI; `npm audit` moderate 4 (ใน `workbox-build`)
- 2026-12-10: Opus review PR #16 รอบ 1: 1 บั๊ก (ข้อความในบทเรื่อง proxy ล่ม) + 4 ความเสี่ยง + 7 nit; แก้แล้ว: timeout 8 วินาทีของการอ่าน, `blocked`/`versionchange` ของ IndexedDB, test หน้าจอของข้อความออฟไลน์, precache ไม่ซ้ำ, nit; ไม่แก้: เช็คเวอร์ชันตอนกลับเข้าแอป (นอกขอบเขตแผน, บันทึกในบท), JSDoc ของ arrow ใน object (โค้ดเดิมก็ไม่ใส่); หลังแก้ `npm test` 82 ผ่าน
- 2026-12-10: Opus review PR #16 รอบ 2: ไม่พบบั๊ก, 1 ความเสี่ยง + 3 nit แก้แล้ว (ปิด connection ที่เปิดสำเร็จหลังถูกบล็อก, test ข้อความออฟไลน์, fake timers, ถ้อยคำ "Server not reachable")
- 2026-12-10: ข้อความ error ตอน API ล่ม (status 5xx ไม่มี envelope) อ่านเข้าใจขึ้นใน `web/src/api/client.ts` (branch `worktree-api-down-message`); รันแล้ว: lint, typecheck, test 63 ผ่าน, build
- 2026-12-10: PR #15 (ข้อความตอน API ล่ม) ผ่าน Opus review 3 รอบ (ไม่พบบั๊ก แก้เฉพาะ test) ผู้เรียนสั่ง merge และลบ worktree/branch
- 2026-12-10: UI สองภาษา ไทย/อังกฤษ ใน `web/src/i18n/` (branch `worktree-i18n-th-en`); รันแล้ว: lint, typecheck, `npm test` 92 ผ่าน, build, Opus review PR #18 2 รอบ (ไม่พบบั๊ก แก้ข้อเล็กน้อยครบ), CI ของ PR ผ่านครบที่ e00a281, ภาพ Edge headless ทั้ง `th-TH` และ `en-US` (ธีมมืด); ยังไม่ทำ: ธีมสว่าง, กดปุ่มสลับในเบราว์เซอร์จริง (มี test ใน jsdom), iPhone จริง
- 2026-12-10: บทที่ 8 เขียนแล้ว (Exercise "Minutes per session" ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 134 test ผ่าน; mutation 6 จุดทำให้ test ล้มจริง; Edge headless + preview: draft อยู่หลัง reload, ใช้ได้หลังปิด server, Delete แล้ว store ว่าง, ดูธีมสว่าง/มืด; ไม่ได้ทำ: iPhone จริง, คีย์บอร์ดล้วน, CI; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go
- 2026-12-10: PR #17 Opus review รอบ 1: 1 บั๊ก (ลบไม่สำเร็จจากหน้า onboarding แล้วค่าที่กรอกหาย) + เรื่องเล็ก 13 ข้อ แก้แล้ว; `npm test` 142 ผ่าน, lint, typecheck, build ผ่าน
- 2026-12-10: PR #17 Opus review รอบ 2: ไม่พบบั๊ก, 3 nit (แก้ 2; อีกข้อยอมรับตามข้อจำกัด 400 ms); CI ผ่านครบที่ `63b4881`
- 2026-12-10: PR #17 หลัง PR #18 เข้า master: แก้ conflict และแปล onboarding/profile เป็นไทย/อังกฤษ (ผู้เรียนเลือก); `npm test` 151 ผ่าน, lint, typecheck, build ผ่าน; Opus review รอบ 3: ไม่พบบั๊ก แก้ถ้อยคำไทย, ข้อความเมื่อกรอกปี พ.ศ., test ภาษา (`npm test` 152 ผ่าน)
- 2026-12-10: บทที่ 9 เขียนแล้ว (Exercise เตือนเวลาวัดซ้ำ ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 182 ผ่าน, mutation 6 จุดทำให้ test ล้มจริง; ตัวอ่านผ่านกับไฟล์จริงใน Vitest ในเครื่อง (ผู้เรียนสั่ง ไม่พิมพ์ค่า); ไม่ได้ทำ: เบราว์เซอร์จริง, iPhone, CI; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go
- 2026-12-10: บทที่ 10 เขียนแล้ว (Exercise: ผลวัดล่าสุด 10 ครั้ง ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 203 ผ่าน, mutation 8 จุดทำให้ test ล้มจริง; Edge headless + preview ด้วย CSV สังเคราะห์: บันทึก, นำเข้าซ้ำ, reload, ลบ, ไทย/อังกฤษ; ไม่ได้ทำ: ไฟล์จริง, iPhone, CI; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go

## In Progress
- บทที่ 1–5: ผู้เรียนอ่านบทและตอบ Knowledge Check
- บทที่ 4: PR #10 merge แล้ว; Opus review รอบ 1 พบ 13 ข้อ, รอบ 2 พบ 8 ข้อ (`%p`/`%w` ทะลุ `Format`, `Input` ซ้อนใน JSON log, ข้อความในบท; แก้แล้วเป็นการบันทึกข้อจำกัด + test), รอบ 3 ไม่พบบั๊ก มี nit 4 ข้อ (แก้แล้ว) merge โดยผู้เรียนสั่ง; ผล ณ commit สุดท้ายก่อน merge: `gofmt -l .` ว่าง, `go vet ./...` ผ่าน, golangci-lint v2.15.0 = 0 issues, `go test -count=1 ./...` ผ่าน (integration Postgres ถูก skip), ไม่ได้รัน `-race`
- ยังไม่ได้รัน: `go test -race` (ต้องใช้ Docker + `host.docker.internal`), Ctrl+C จริงบนเทอร์มินัล, พอร์ต 8080 ว่างหรือไม่, CI
- ข้อจำกัดที่ยอมรับ (บันทึกในบทที่ 3): ถ้า DB ตายกลางคันบน connection ที่เปิดอยู่แล้ว error เครือข่ายของ pgx ยังมี `host:port` ไปถึง log (ไม่มี user, รหัสผ่าน, ชื่อ DB)
- เครื่องนี้มี Docker volume `api_pgdata` (Postgres 16, ไม่ใช่ของโปรเจกต์นี้) ห้ามลบ; `api/compose.yaml` ตั้งชื่อโปรเจกต์ `personal-trainer` เพื่อไม่ชน
- container `personal-trainer-db-1` ยังรันอยู่ (volume `personal-trainer_pgdata` เก็บรหัสผ่านเดิม); `api/.env` ที่ gitignored หายไปพร้อม worktree ถ้าจะรันใหม่ให้คัดลอก `api/.env.example` เป็น `api/.env` แล้วใช้รหัสผ่านเดิม หรือ `docker compose down -v` ซึ่งลบข้อมูลใน volume

## Next
- 2026-12-10: CI ของ `web/` เพิ่มตามที่ผู้เรียนสั่ง ("ทั้งหมด" ของ 4 ข้อที่เสนอ): แยก `web-ci.yml` เป็น job `web lint`/`web typecheck`/`web test`/`web build` + `web audit` (ไม่ required) และ job `web` ที่รวมผลสี่ตัวแรก (ยังเป็น required check ตัวเดียว จึงไม่ต้องแก้ branch protection; ชื่อ job เลี่ยง `lint`/`test` ที่ชนกับ Go); CodeQL เพิ่ม `javascript-typescript`; Dependabot เพิ่ม `npm` สำหรับ `/web` (ข้าม TypeScript major/minor เพราะ typescript-eslint); ยังไม่เคยรันบน GitHub ณ ตอนเขียนบรรทัดนี้
- PR #11: CI ผ่านครบที่ `10e6595` (รวม `web` และ CodeQL) และตั้ง `web` เป็น required check บน `master` แล้ว (2026-12-10, ตรวจจากผลตอบกลับของ API: lint, test, vulncheck, integration, web); merge แล้วเป็น `91ab754` (2026-12-10, ผู้เรียนสั่ง) ลบ worktree และ branch ทั้งในเครื่องกับ GitHub แล้ว
- 2026-12-10: เพิ่ม `scripts/dev.sh` เปิด API + web พร้อมกันตามที่ผู้เรียนขอ (ทดสอบด้วย `ADDR=127.0.0.1:18080`: API ตอบ, proxy `/api` ผ่าน, ส่ง SIGTERM แล้วทั้งสองโปรเซสและโฟลเดอร์ชั่วคราวหายหมด; ยังไม่ได้ลอง Ctrl+C ในเทอร์มินัลจริง เพราะ job เบื้องหลังเพิกเฉย SIGINT) Opus review รอบ 1 แก้แล้ว: `ADDR` แบบ wildcard (`0.0.0.0:18081` ทดสอบ proxy ผ่าน), `ADDR` ไม่มี `:` ออก exit 2, `--strictPort` (พอร์ต 5173 ชน → ออก status 1 พร้อมข้อความและปิด API), trap ตั้งก่อน `mktemp`, เอกสารและสคริปต์ไม่อ้าง Ctrl+C แล้ว; `esbuild.exe` ไม่มีเลยตอนรัน (Vite 8 ไม่ใช้) รอบ 2 แก้แล้ว: handler INT/TERM ต้อง `exit` (เดิม cleanup แล้วสคริปต์รันต่อและพิมพ์ข้อความ "process exited" เท็จ) และตรวจพอร์ตเป็นตัวเลข 1–65535 (ทดสอบ `localhost:`, `x:0`, `x:70000`, `x:80a` → exit 2); ทดสอบ SIGTERM บนไฟล์ที่ push รอบนี้ทั้งตอนรันอยู่ (log ไม่มีข้อความเท็จ, `server.exe`/`node`/โฟลเดอร์ชั่วคราวหมด) และตอน `go build` ยังไม่เสร็จ (ใช้ `go` ปลอมที่หน่วง 4 วินาที: สคริปต์ออก ไม่เปิดเซิร์ฟเวอร์ ไม่มีของค้าง)
- เสนอ (ยังไม่ตัดสิน): ให้ 5xx ที่ไม่มี envelope (API ล่มหลัง proxy) ใช้สำเนาในเครื่องด้วย
- บทที่ 11: Workout log + Program

## Open Questions
- server ควรล้มทันทีถ้า DB ยังไม่ได้ migrate หรือไม่ (ตอนนี้เริ่มได้ แล้วทุก request ได้ 500) ผู้เรียนยังไม่ตัดสิน
- Auth ข้ามโดเมนระหว่าง `web/` กับ `api/` ที่ deploy (cookie หรือแบบอื่น)
- Deploy `api/` ที่ไหน
- HTTPS สำหรับทดสอบ PWA บน iPhone จริง (deploy หรือ tunnel)
- iOS ลบข้อมูล IndexedDB เมื่อไม่ได้ใช้นานหรือไม่ และจะรับมืออย่างไร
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
| `DESIGN.md` | กติกาหน้าตาและ component ของ `web/` |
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
| `lessons/04-profile-domain.md` | บทที่ 4 |
| `api/internal/profile/` | โดเมน Profile (`profile.go`, `enums.go`, `errors.go`, `redact.go`, test, fuzz) |
| `lessons/05-typescript-react-basics.md` | บทที่ 5 |
| `lessons/06-energy-formulas.md` | บทที่ 6 |
| `lessons/07-pwa-offline.md` | บทที่ 7 |
| `web/src/sw.ts`, `web/src/pwa/`, `web/src/storage/`, `web/public/` | service worker, manifest, IndexedDB, icon |
| `web/src/i18n/` | ข้อความ UI ไทย/อังกฤษ, `LanguageProvider`, ปุ่มสลับภาษา |
| `web/src/energy/`, `api/internal/energy/` | สูตร energy (TS / Go) |
| `lessons/08-onboarding-stepper.md` | บทที่ 8 |
| `web/src/profile/` | onboarding, profile ในเครื่อง |
| `lessons/09-inbody-csv.md` | บทที่ 9 |
| `web/src/inbody/` | อ่าน ตรวจ เก็บ และนำเข้า CSV InBody |
| `lessons/10-inbody-store-import.md` | บทที่ 10 |
| `web/src/Screens.tsx` | สลับจอหลักกับจอนำเข้า |
| `testdata/energy/vectors.json` | test vector ร่วม |
| `web/` | React + TS (`src/exercises/`, `src/api/client.ts`, `vite.config.ts` มี proxy) |
| `.github/workflows/web-ci.yml` | CI ของ `web/` |
| `InBody-*.csv` | ข้อมูลส่วนตัวของผู้เรียน อยู่ใน `.gitignore` ห้าม commit |
