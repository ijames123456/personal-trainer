# PROJECT_STATE

> อัปเดตล่าสุด: 11 ธ.ค. 2026 · โดย: บทที่ 12c

## Current
- แก้ #31 (ทางเข้าบัญชีซ่อนอยู่หลังปุ่มธีม) ใน branch `worktree-fix-account-entry-31`: ปุ่ม ⚙ ชื่อ "ตั้งค่าและบัญชี", แถบสถานะบัญชีใต้ header; lint, typecheck, `npm test` 326 ผ่าน, build ผ่าน; PR #38; Opus review รอบ 1: พบบั๊ก 1 (แถบค้างเมื่อปิดแผงระหว่างออกจากระบบ) กับ risk/nit แก้แล้ว; รอบ 2: ไม่พบบั๊ก, risk 1 และ nit แก้แล้ว; checklist 11 กรณีใน Edge headless กับ API จริง (memory storage) ผ่าน; merge ตามคำสั่งผู้เรียน; ลองใน Edge headless โดย API จำลอง (ยังไม่ได้ลองกับ API จริง, iPhone, Safari)
- แก้ #29 (ตัวเลือกท่าไม่ครบ) และ #30 (ไม่มีบัญชีแล้วเพิ่มท่า) ใน branch `worktree-fix-exercise-picker-29-30`; PR #37; Opus review 1 รอบ: ไม่พบบั๊ก blocking, แก้ risk และ nit แล้ว; ทดสอบ 6 กรณีใน Edge headless ด้วยข้อมูลสังเคราะห์ผ่าน (ยังไม่ได้ลอง iPhone, Safari); merge ตามคำสั่งผู้เรียน; การ์ด #29–#36 มาจากการทดสอบแอปเมื่อ 11 ธ.ค. 2026; การบันทึกการฝึกโดยไม่มีบัญชียังไม่รองรับ (ท่าเริ่มต้นหรือท่าในเครื่องยังไม่ตัดสินใจ)
- บทที่ 12c: เขียนแล้วใน branch `worktree-lesson-12c-training-sync` ; PR #28; Opus review รอบ 1: พบบั๊ก 3 (ถอนความยินยอมแล้วยังอัปโหลด, รอบ busy ทิ้งรอบเพิ่ม, การ์ดบัญชีแสดงความยินยอมเก่า) กับ risk/nit แก้แล้ว; รอบ 2: ไม่พบบั๊ก, risk 2 และ nit แก้แล้ว (คงไว้: โปรแกรมที่เวอร์ชันนี้อ่านไม่ได้ไม่ถูกลบ); CI ผ่านครบ; merge ตามคำสั่งผู้เรียน
- บทที่ 12b: เขียนแล้วใน branch `worktree-lesson-12b-training-api`; PR #27; Opus review รอบ 1: ไม่พบบั๊ก, risk 3 และ nit 7 แก้แล้ว (เรื่องเวลาล้ำหน้าบันทึกเป็นข้อจำกัดให้ 12c); รอบ 2: ไม่พบบั๊ก, risk 1 และ nit แก้แล้ว; merge ตามคำสั่งผู้เรียน
- บทที่ 13: เขียนแล้วใน branch `worktree-lesson-13-deploy` ; PR #26; Opus review 1 รอบ: ไม่พบบั๊ก blocking, แก้ risk เรื่อง IPv6 และ nit แล้ว (คงไว้: Caddy รันเป็น root, backup เก็บ 7 วันตามที่อนุมัติ); CI ผ่านครบ; merge แล้ว; VPS จริงและ iPhone รอผู้เรียนทำ
- บทที่ 12a: เขียนแล้วใน branch `worktree-lesson-12a-auth-profile`; PR #24; Opus review รอบ 1 พบบั๊ก 1 (การ์ดบัญชีค้างหลังลบข้อมูล) กับ risk/nit: แก้แล้ว ยกเว้นการ scan map ของตัวจำกัด และ draft ที่พิมพ์ไม่ถึง 400 ms ก่อน sync; merge แล้ว (`191069a`)
- Redesign ของ `web/`: font Anuphan + Kanit, 3 ธีมสี (ember/volt/electric) พร้อมหน้าตั้งค่า อยู่ใน branch `worktree-web-redesign-themes` (PR #23; Opus review 2 รอบ: แก้บั๊ก accessibility 1 ข้อและ nit แล้ว; merge ตามคำสั่งผู้เรียน; `npm test` 209 ผ่าน, contrast 40 คู่ผ่าน; ยังไม่ได้ลอง iPhone, จอนำเข้า, ความลื่นของการ fade)
- บทที่ 11: PR #22 (branch `worktree-lesson-11-workout-log`); Opus review รอบ 1 พบบั๊ก 2 ข้อ (บันทึกโปรแกรมซ้ำ, ข้อความ busy ผิดจังหวะ), risk 3, nit 8: แก้แล้ว ยกเว้น nit เรื่อง focus หลังปิด editor (`npm test` 248 ผ่าน, lint, typecheck, build ผ่าน, mutation อีก 5 จุดถูกจับ); รอบ 2 (เฉพาะ diff ที่แก้): ไม่พบบั๊ก; แก้ risk เรื่อง focus บน Safari และตำแหน่งปุ่มยืนยัน, nit 1 ข้อ, แก้ข้อความในบท; merge แล้ว (`0371ca1`)
- บทที่ 10: merge แล้ว (PR #20; Opus review รอบ 1 แก้แล้ว)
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
| 2026-12-09 | สูตร BMR/TDEE/macro/เพดานแคลอรี่ตาม ROADMAP หัวข้อ 3 | ข้อเสนอของ Opus | รออนุมัติ (ยังไม่ได้ตรวจกับแหล่งอ้างอิง) |
| 2026-12-09 | Exercise: ID `e_`+128 บิต, ชื่อ ≤ 100 ตัวอักษร, กลุ่มกล้ามเนื้อ 6 กลุ่ม, `Save` เป็น upsert, กลุ่มไม่รู้จักตอน list = validation error | ต้องเลือกกติกาเพื่อเขียนบทที่ 1 | รออนุมัติ |
| 2026-12-10 | บทที่ 9: อ่านและตรวจ CSV เท่านั้น (การ์ดตรวจไฟล์ ไม่บันทึก); `web/src/inbody`; 6 คอลัมน์; แถวผิดปฏิเสธทั้งไฟล์; เวลาไทยคงที่ +07:00; ไม่เพิ่ม dependency; หัวคอลัมน์จากบรรทัดแรกที่ผู้เรียนส่งให้ | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "ทำต่อเลย" ตามค่าแนะนำ) |
| 2026-12-10 | บทที่ 10: เก็บเฉพาะคอลัมน์ตัวเลข (ทิ้งข้อความ แทนที่ "เก็บทุกคอลัมน์"); เวลาตรงแต่ค่าต่าง = ไฟล์ใหม่แทนทั้งแถว; เวลาซ้ำค่าต่างในไฟล์เดียว = ห้ามบันทึก; สลับจอด้วย state ไม่มี router; IndexedDB v4 | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนตอบ "อนุมัติให้ทำตามแผนนี้") |
| 2026-12-10 | ลดบริบทที่โหลด: คำสั่งย้ายไป `.claude/skills/` (`go-checks`, `web-checks`, `run-dev`), กฎ UI/Sonar ย้ายไป `web/CLAUDE.md`, เลิก `@CONTEXT.md`, ประวัติย้ายไป `PROJECT_STATE_ARCHIVE.md` | ประหยัดโควตา | อนุมัติ 2026-12-10 |
| 2026-12-10 | บทที่ 11: เฉพาะ `web/` (type ฝั่ง Go ไปบท 12); program เป็นแม่แบบแบน; ลบพร้อม "ลบข้อมูลของฉัน"; น้ำหนัก 0–500 ทีละ 0.25; ครั้ง 1–100, 30 ท่า, 20 เซ็ต, เป้า 1–10 เซ็ต; แก้ผิดได้แค่ลบเซ็ตสุดท้าย; เลือกท่าที่อยู่ในเครื่องเท่านั้น; บทเดียว; รับ `,` | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนอนุมัติค่าแนะนำทั้ง 9 ข้อ) |
| 2026-12-10 | หน้าตาใหม่: หัวแอปสีทึบ (ไม่มี gradient), font Anuphan + Kanit ผ่าน `@fontsource`, ธีมสี 3 แบบเลือกได้, สลับธีมแบบ fade | ผู้เรียนเลือก | อนุมัติ 2026-12-10 |
| 2026-12-10 | บทที่ 12 แยกเป็น 12a (บัญชี + โปรไฟล์บน server) และ 12b (sync); username + password (argon2id, เพิ่ม `golang.org/x/crypto`); สมัครได้เมื่อ `ALLOW_SIGNUP=1`; session cookie 30 วัน; web กับ API origin เดียวกัน; ส่งเฉพาะโปรไฟล์ 6 ฟิลด์หลังยินยอม; ลบในเครื่องกับลบบัญชีแยกกัน; ห้ามอัปโหลดข้อมูลของบัญชีอื่น | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนอนุมัติค่าแนะนำข้อ 1–8) |
| 2026-12-10 | บทที่ 13: VPS + Docker Compose + Caddy; domain เอง (หรือ DuckDNS); `TRUSTED_PROXIES` อ่านจากขวา, IPv6 /64; cookie `__Host-session`; HSTS 1 วันก่อนแล้ว 1 ปี; ไม่ migrate แล้วล้มทันที; `/healthz` เป็นแบบฝึกของผู้เรียน; build บน VPS, CI แค่ build; สิงคโปร์หรือยุโรป; ไม่มี access log; backup `age` ทุกคืน เก็บ 7 วัน; `ALLOW_SIGNUP=0`; iOS แค่ทดสอบ; บทเดียว | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนอนุมัติค่าแนะนำทั้ง 14 ข้อ) |
| 2026-12-10 | บทที่ 12b แบ่งเป็น 12b (server) และ 12c (web): ความยินยอมแยกสำหรับการฝึก; โปรแกรมใหม่กว่าชนะ + tombstone; workout จบแล้วเท่านั้นและเขียนครั้งเดียว; ไม่ sync/ดาวน์โหลดระหว่างฝึก; `jsonb` หนึ่งแถวต่อรายการ; ท่าใช้ร่วมกัน, `POST /exercises` ต้อง login และเพิ่มอย่างเดียว; ฟอร์มสร้าง ID ครั้งเดียว; ปุ่ม Sync + sync เงียบหลังบันทึก | แผน Opus | อนุมัติ 2026-12-10 (ผู้เรียนอนุมัติค่าแนะนำทั้ง 9 ข้อ) |
| 2026-12-11 | บทที่ 12c: ความยินยอมการฝึกแยกอิสระจากโปรไฟล์; workout ที่เวลาล้ำหน้าเกิน 24 ชม. ไม่แก้ แสดงว่ารออยู่; sync เงียบเฉพาะหลังจบ workout และหลังบันทึก/ลบโปรแกรม; ยอมรับช่องสลับบัญชีจากแท็บอื่นเป็นข้อจำกัด | แผน Opus | อนุมัติ 2026-12-11 (ผู้เรียนอนุมัติค่าแนะนำทั้ง 4 ข้อ) |

แถวที่อนุมัติแล้วก่อนหน้านี้อยู่ใน [PROJECT_STATE_ARCHIVE.md](PROJECT_STATE_ARCHIVE.md)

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
รายการเก่าอยู่ใน [PROJECT_STATE_ARCHIVE.md](PROJECT_STATE_ARCHIVE.md); เพิ่มรายการใหม่ที่นี่ แล้วย้ายรายการเก่าไปที่นั่น
- 2026-12-10: PR #17 Opus review รอบ 2: ไม่พบบั๊ก, 3 nit (แก้ 2; อีกข้อยอมรับตามข้อจำกัด 400 ms); CI ผ่านครบที่ `63b4881`
- 2026-12-10: PR #17 หลัง PR #18 เข้า master: แก้ conflict และแปล onboarding/profile เป็นไทย/อังกฤษ (ผู้เรียนเลือก); `npm test` 151 ผ่าน, lint, typecheck, build ผ่าน; Opus review รอบ 3: ไม่พบบั๊ก แก้ถ้อยคำไทย, ข้อความเมื่อกรอกปี พ.ศ., test ภาษา (`npm test` 152 ผ่าน)
- 2026-12-10: บทที่ 9 เขียนแล้ว (Exercise เตือนเวลาวัดซ้ำ ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 182 ผ่าน, mutation 6 จุดทำให้ test ล้มจริง; ตัวอ่านผ่านกับไฟล์จริงใน Vitest ในเครื่อง (ผู้เรียนสั่ง ไม่พิมพ์ค่า); ไม่ได้ทำ: เบราว์เซอร์จริง, iPhone, CI; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go
- 2026-12-10: บทที่ 10 เขียนแล้ว (Exercise: ผลวัดล่าสุด 10 ครั้ง ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 203 ผ่าน, mutation 8 จุดทำให้ test ล้มจริง; Edge headless + preview ด้วย CSV สังเคราะห์: บันทึก, นำเข้าซ้ำ, reload, ลบ, ไทย/อังกฤษ; ไม่ได้ทำ: ไฟล์จริง, iPhone, CI; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go
- 2026-12-10: บทที่ 11 เขียนแล้ว (Exercise "ครั้งก่อน" ทำโดย Claude ตามคำขอผู้เรียน); ใน `web/`: lint, typecheck, build ผ่าน, `npm test` 244 ผ่าน, mutation 9 จุดทำให้ test ล้มจริง; Edge headless + preview ด้วยข้อมูลสังเคราะห์: โปรแกรม, บันทึกเซ็ต, reload ตอน offline, จบ, ไทย, 360px, ลบข้อมูล; `npm audit --audit-level=high` พบแค่ระดับ moderate (ไม่ได้เพิ่ม dependency); ไม่ได้ทำ: iPhone, CI, Opus review; ไม่ได้แก้ Go จึงไม่ได้รัน test ของ Go
- 2026-12-10: บทที่ 12a เขียนแล้ว (Exercise ออกจากระบบทุกเครื่อง ทำโดย Claude ตามคำขอผู้เรียน); Go: gofmt, vet, golangci-lint, govulncheck, test, integration (Postgres 17 container ชั่วคราว), `-race` (ข้าม integration) ผ่าน; web: lint, typecheck, build, `npm test` 265 ผ่าน; mutation 9 จุดถูกจับ; Edge headless + preview ผ่านด้วยข้อมูลสังเคราะห์; `npm audit` พบแค่ moderate; `go` ใน `go.mod` ขึ้นเป็น 1.26.0 (x/crypto ต้องการ); ไม่ได้ทำ: iPhone, Safari; หลังเปิด PR #24: Opus review 2 รอบ (รอบ 2 พบแค่ nit), CI และ CodeQL ผ่านครบที่ 9ceeddc

- 2026-12-10: บทที่ 13 เขียนแล้ว (Exercise สถานะ storage + backup/restore ทำโดย Claude ตามคำขอผู้เรียน); Go: gofmt, vet, golangci-lint, govulncheck, test, `-race`, integration ผ่าน; web: lint, typecheck, build, `npm test` 269 ผ่าน; mutation 5 จุดถูกจับ; stack ในเครื่องผ่าน HTTPS ด้วยข้อมูลสังเคราะห์ (header, cookie, 429, DB ไม่ migrate, backup/restore); ไม่ได้ทำ: VPS, certificate จริง, iPhone, Safari (CI ผ่านหลังเปิด PR)
- 2026-12-10: บทที่ 12b เขียนแล้ว (Exercise ห้าม key ซ้ำ ทำโดย Claude ตามคำขอผู้เรียน); `api/`: gofmt, vet, golangci-lint, govulncheck, `go mod tidy -diff`, test, integration (Postgres 17 container ชั่วคราว), `-race` (ข้าม integration) ผ่าน; mutation 12 จุดถูกจับ; ไม่ได้ทำ: curl กับ server จริง, CI, Opus review; ไม่ได้แก้ `web/`
- 2026-12-11: บทที่ 12c เขียนแล้ว (Exercise ถอนความยินยอมการฝึก ทำโดย Claude ตามคำขอผู้เรียน); `web/`: lint, typecheck, build ผ่าน, `npm test` 307 ผ่าน (หลังแก้ review), mutation 11 จุดถูกจับ (ก่อนแก้ review); ไม่ได้ทำ: เบราว์เซอร์จริง, iPhone; ไม่ได้แก้ `api/`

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
- บทที่ 12c: ผู้เรียนอ่านบท ลองสองเบราว์เซอร์ตามข้อ 5 และตัดสินใจเรื่อง commit/PR
- บทที่ 13 (ผู้เรียนทำ): เช่า VPS, domain, ทำตามข้อ 5.2 และทดสอบ iPhone ตามข้อ 5.4 ของบท

## Open Questions
- ผู้ให้บริการ VPS และชื่อ domain ที่จะใช้จริง (ราคายังไม่ได้ตรวจ)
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
| `PROJECT_STATE_ARCHIVE.md` | งานที่เสร็จและการตัดสินใจเก่า |
| `web/CLAUDE.md` | กฎ UI และ SonarQube ของ `web/` |
| `.claude/skills/` | คำสั่ง check และวิธีรันแอป |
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
| `web/src/theme/`, `web/src/AppHeader.tsx` | ธีมสีและแถบหัวแอป |
| `web/src/i18n/` | ข้อความ UI ไทย/อังกฤษ, `LanguageProvider`, ปุ่มสลับภาษา |
| `web/src/energy/`, `api/internal/energy/` | สูตร energy (TS / Go) |
| `lessons/08-onboarding-stepper.md` | บทที่ 8 |
| `web/src/profile/` | onboarding, profile ในเครื่อง |
| `lessons/09-inbody-csv.md` | บทที่ 9 |
| `web/src/inbody/` | อ่าน ตรวจ เก็บ และนำเข้า CSV InBody |
| `lessons/10-inbody-store-import.md` | บทที่ 10 |
| `lessons/11-workout-log-program.md` | บทที่ 11 |
| `lessons/12a-auth-profile.md` | บทที่ 12a |
| `lessons/12b-training-api.md` | บทที่ 12b |
| `api/internal/auth/` | บัญชี รหัสผ่าน session |
| `lessons/13-deploy-https.md` | บทที่ 13 |
| `deploy/`, `api/Dockerfile`, `web/Dockerfile` | compose, Caddyfile, backup |
| `web/src/auth/`, `web/src/sync/` | หน้าบัญชี และ sync โปรไฟล์กับการฝึก |
| `lessons/12c-training-sync.md` | บทที่ 12c |
| `web/src/workouts/` | บันทึกการฝึกและโปรแกรม |
| `web/src/Screens.tsx` | สลับจอ (หลัก, ฝึก, โปรแกรม, นำเข้า) |
| `testdata/energy/vectors.json` | test vector ร่วม |
| `web/` | React + TS (`src/exercises/`, `src/api/client.ts`, `vite.config.ts` มี proxy) |
| `.github/workflows/web-ci.yml` | CI ของ `web/` |
| `InBody-*.csv` | ข้อมูลส่วนตัวของผู้เรียน อยู่ใน `.gitignore` ห้าม commit |
