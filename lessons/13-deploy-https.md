---
id: 13-deploy-https
phase: go-backend
title: "Deploy ด้วย Docker และ HTTPS"
tier: must
estimated_hours: 6
prerequisites: ["03-postgres-pgx-migrations", "07-pwa-offline", "12a-auth-profile"]
outcome: "รันแอปทั้งชุดหลัง HTTPS origin เดียว สำรองและกู้ฐานข้อมูลได้ และรู้ว่าจะทดสอบ PWA บน iPhone อย่างไร"
tested_with: "Docker 29.10.1 · golang:1.26 · postgres:17 · node:24 · caddy:2 · age (go install ล่าสุด) · Edge headless"
last_verified: 2026-12-10
---

# บทที่ 13 — Deploy ด้วย Docker และ HTTPS

บทที่ 12b (sync) ยังไม่ได้ทำ บทนี้ไม่ต้องใช้มัน

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `api/`: `gofmt`, `go vet`, golangci-lint v2.15.0, `govulncheck`, `go test`, `-race` | ✅ |
| integration ของ `Pending` และ postgres บน Postgres 17 ชั่วคราว | ✅ |
| `web/`: lint, typecheck, build, `npm test` 269 ข้อ | ✅ |
| mutation 5 จุด (ข้อ 6) | ✅ |
| stack ในเครื่อง `DOMAIN=localhost`: header, 401, cookie `__Host-`, 429 แม้ปลอม `X-Forwarded-For`, DB ที่ไม่ migrate, backup และ restore (ข้อมูลสังเคราะห์) | ✅ |
| Edge headless: หน้าแรกแสดงผลผ่าน `https://localhost` (ข้ามการตรวจ certificate), cookie `__Host-` ใช้ได้บน `http://localhost` | ✅ |
| VPS จริง, domain, certificate จริง, HSTS, cron | ⏭️ ผู้เรียนทำ |
| iPhone จริง, Safari | ⏭️ ผู้เรียนทำ |
| `.github/workflows/docker.yml` บน GitHub | ⏭️ ยังไม่เคยรัน |

## 1. Learning Objectives

1. ทำ Go และเว็บเป็น container image
2. รวมเว็บกับ API เป็น origin เดียวด้วย reverse proxy
3. ใช้ HTTPS ที่ได้ certificate อัตโนมัติ
4. หา IP ของผู้ใช้หลัง proxy อย่างปลอดภัย
5. แยก migration เป็นขั้นหนึ่งของการ deploy
6. สำรองข้อมูล และพิสูจน์ว่ากู้ได้
7. ทดสอบ PWA บน iOS

## 2. เทียบกับที่รู้จัก

| เรื่อง | ที่รู้จัก | ในบทนี้ |
|---|---|---|
| proxy ที่เชื่อได้ | ASP.NET `ForwardedHeadersOptions.KnownNetworks` | `TRUSTED_PROXIES` |
| อัปเดต schema | EF `Database.Migrate()` ตอน start | service `migrate` รันครั้งเดียวแล้วจบ |
| หน้าบ้านของแอป | IIS หน้า Kestrel, nginx หน้า gunicorn | Caddy หน้า Go |
| ค่าตามเครื่อง | `appsettings.Production.json` | `deploy/.env` |

## 3. โครงสร้าง

| ที่ | หน้าที่ |
|---|---|
| `api/Dockerfile` | build `server` และ `migrate` แล้วใส่ image ที่ไม่มี shell |
| `web/Dockerfile` | build PWA แล้วเสิร์ฟด้วย Caddy |
| `deploy/compose.yaml` | `db`, `migrate`, `api`, `caddy` |
| `deploy/Caddyfile` | HTTPS, `/api`, cache header |
| `deploy/backup.sh`, `deploy/restore-check.sh` | สำรองแบบเข้ารหัส และซ้อมกู้ |
| `api/internal/httpapi/clientip.go` | อ่าน IP จาก `X-Forwarded-For` |
| `api/internal/postgres/migrate.go` | `Pending` นับ migration ที่ยังไม่ได้ทำ |
| `web/src/storage/StorageStatus.tsx` | บอกว่าเบราว์เซอร์จะเก็บข้อมูลไว้ไหม |

## 4. หัวใจของบท

### 4.1 Origin เดียว

cookie เป็น `SameSite=Lax` และการกัน CSRF เทียบ `Origin` กับ `Host` Caddy จึงรับทุกอย่างที่ชื่อเดียว แล้ว `handle_path /api/*` ตัด `/api` ออกก่อนส่งให้ Go เหมือน proxy ของ Vite

มีแต่ Caddy ที่เปิดพอร์ตออกข้างนอก ส่วน `db` อยู่ใน network แบบ `internal` ที่ออกอินเทอร์เน็ตไม่ได้

### 4.2 `X-Forwarded-For`

หลัง proxy `RemoteAddr` เป็นของ Caddy ถ้าใช้ตรง ๆ ผู้ใช้ทุกคนจะใช้โควตา login ร่วมกัน proxy จึงต่อ IP ที่มันเห็นไว้ **ท้าย** header ส่วนด้านซ้ายคือข้อความที่ client เขียนอะไรก็ได้

กติกา: เชื่อ header เฉพาะเมื่อผู้ต่อเข้ามาอยู่ใน `TRUSTED_PROXIES` แล้วอ่านจากขวา ข้าม proxy ของเรา ตัวแรกที่เหลือคือผู้ใช้ IPv6 นับทั้ง /64 เพราะเครื่องเดียวมักได้ทั้งช่วง

`slices.Backward` คืน iterator ที่เดินจากท้าย คล้าย `reversed()` ใน Python

### 4.3 Cookie `__Host-` และ HSTS

ชื่อที่ขึ้นต้น `__Host-` เบราว์เซอร์รับเฉพาะเมื่อมี `Secure`, `Path=/` และไม่มี `Domain` subdomain อื่นจึงวาง cookie ปลอมทับไม่ได้ เมื่อ `COOKIE_SECURE=0` จะใช้ชื่อ `session` การเปลี่ยนชื่อทำให้คนที่ login อยู่ต้อง login ใหม่

HSTS สั่งให้เบราว์เซอร์ใช้ HTTPS เท่านั้นตามเวลาที่กำหนด และเรียกคืนก่อนเวลาไม่ได้ จึงเริ่มที่ 1 วัน บน `localhost` ตั้งเป็น 0 ไม่ให้กระทบ dev server

### 4.4 ล้มตั้งแต่ตอนเริ่ม

เดิม server เริ่มได้แม้ DB ว่าง แล้วทุก request ได้ 500 ตอนนี้ `requireMigrated` ถาม `Pending` ก่อน และไม่ยอมเริ่ม `Pending` ใช้ transaction แบบ read-only server จึงยังไม่แก้ schema เอง

### 4.5 Cache ของ service worker

ไฟล์ใน `/assets/` มี hash ในชื่อ เก็บได้หนึ่งปี ส่วน `index.html`, `sw.js` และ manifest ชื่อเดิมตลอด ต้องเป็น `no-cache` (ถามใหม่ทุกครั้ง ไม่ใช่ห้ามเก็บ) ไม่อย่างนั้นมือถือจะค้างที่เวอร์ชันเก่า ไฟล์ใน `/assets/` ที่ไม่มีต้องตอบ 404 ห้ามตอบ `index.html`

### 4.6 ความเป็นส่วนตัวบน server

- server เก็บแค่โปรไฟล์ 6 ฟิลด์ ชื่อผู้ใช้ และ hash
- ไม่มี access log และตัดข้อมูล request ออกจาก log ของ Caddy (ข้อความ error บางชนิด เช่น TLS handshake อาจยังมี IP ยังไม่ได้ตรวจ)
- backup เข้ารหัสด้วย `age` กุญแจลับไม่อยู่บน server
- ผู้ให้บริการ VPS ยังอ่าน disk ได้ ถ้าเปิดให้คนอื่นใช้ ให้ศึกษาหน้าที่ตาม PDPA ก่อน

### 4.7 iOS

แอปที่ Add to Home Screen มี cookie และ storage **แยกจาก Safari** ต้อง login ในแอปอีกครั้ง และข้อมูลที่บันทึกใน Safari ไม่ตามไป iOS อาจลบข้อมูลของเว็บที่ไม่ได้ใช้นาน หน้าตั้งค่าจึงบอกคำตอบของ `navigator.storage.persisted()` (ยังไม่ได้ทดสอบบนเครื่องจริงว่า iOS ตอบอะไร)

## 5. ลองรัน

### 5.1 ในเครื่อง

```bash
cp deploy/.env.example deploy/.env      # แล้วแก้ POSTGRES_PASSWORD, ตั้ง ALLOW_SIGNUP=1 ชั่วคราว
docker compose -f deploy/compose.yaml up -d --build
# เปิด https://localhost (เบราว์เซอร์จะเตือน certificate เพราะ Caddy ออกเอง)
docker compose -f deploy/compose.yaml down     # ใส่ -v เมื่อต้องการลบข้อมูลทดลองด้วย
```

พอร์ต 80/443 ไม่ว่างให้ตั้ง `HTTP_PORT` และ `HTTPS_PORT` ใน `.env`

### 5.2 บน VPS

ตรวจราคาที่หน้าเว็บผู้ให้บริการก่อน (ตัวเลขประมาณ US$4–7/เดือนในแผนมาจากความจำ ยังไม่ได้ตรวจ)

1. สร้างเครื่อง Ubuntu (เลือกสิงคโปร์ถ้ามี) โดยใส่ SSH public key แล้วปิดการ login ด้วยรหัสผ่าน
2. เปิด firewall: `ufw allow 22,80,443/tcp`, `ufw allow 443/udp`, `ufw enable` **พอร์ตที่ Docker publish จะข้าม ufw** จึงห้ามเพิ่ม `ports:` ให้ `db` หรือ `api`
3. `apt install unattended-upgrades age` และติดตั้ง Docker ตามเอกสารทางการ
4. ชี้ DNS A record ของ domain (หรือ DuckDNS) มาที่เครื่อง **อย่าเพิ่ม AAAA record** เพราะ network ใน compose มีแต่ IPv4 ผู้ใช้ IPv6 ทุกคนจะดูเหมือนมาจาก IP เดียว และใช้โควตา login ร่วมกัน
5. `git clone` repo (repo ส่วนตัวใช้ deploy key แบบอ่านอย่างเดียว)
6. สร้าง `deploy/.env`: `DOMAIN`, `POSTGRES_PASSWORD` จาก `openssl rand -hex 32`, `HSTS_MAX_AGE=86400` แล้ว `chmod 600 deploy/.env` ตั้งรหัสให้ถูกตั้งแต่ครั้งแรก เพราะ Postgres ใช้ค่านี้ตอนสร้าง volume เท่านั้น
7. `docker compose -f deploy/compose.yaml up -d --build`
8. ตั้ง `ALLOW_SIGNUP=1`, รัน `up -d`, สมัครบัญชีของตัวเอง, ตั้งกลับเป็น 0, รัน `up -d` อีกครั้ง
9. ที่คอมพิวเตอร์ของคุณ `age-keygen -o pt-backup.key` เอา **public key** ใส่ `BACKUP_RECIPIENT` ส่วนไฟล์กุญแจเก็บในที่ปลอดภัย ห้ามนำขึ้น server
10. `crontab -e`: `0 20 * * * bash /home/<user>/<repo>/deploy/backup.sh` แล้วคัดลอกไฟล์ออกมาด้วย `scp` สัปดาห์ละครั้ง (server เก็บแค่ 7 วัน ถ้าช้ากว่านั้นไฟล์ที่ยังไม่คัดลอกจะถูกลบ)
11. ผ่านไปหนึ่งสัปดาห์โดยไม่มีปัญหา เปลี่ยน `HSTS_MAX_AGE` เป็น 31536000

อัปเดตแอป: `git pull` แล้ว `docker compose -f deploy/compose.yaml up -d --build` ถ้าแก้ Caddyfile ให้ `restart caddy` ด้วย

### 5.3 ซ้อมกู้

รันบนเครื่องที่มีกุญแจ โดยเปิด stack ในเครื่องไว้:

```bash
bash deploy/restore-check.sh pt-<เวลา>.dump.age pt-backup.key
```

### 5.4 บน iPhone

1. เปิดเว็บใน Safari แล้ว Add to Home Screen
2. login ในแอปที่ติดตั้ง
3. เปิด airplane mode แล้วเปิดแอป บันทึกเซ็ตหนึ่งเซ็ต
4. deploy เวอร์ชันใหม่ แล้วดูว่ามีแถบ Reload
5. เปิดหน้าตั้งค่า อ่านบรรทัด "ข้อมูลในเครื่อง"
6. ทิ้งไว้เกิน 7 วันโดยไม่เปิด แล้วตรวจว่าข้อมูลยังอยู่

จดผลแต่ละข้อใน `PROJECT_STATE.md` (ใช้ข้อมูลสังเคราะห์)

## 6. Mutation ที่ลอง

| แก้ให้ผิด | ผล |
|---|---|
| อ่าน `X-Forwarded-For` จากซ้าย | test ล้ม |
| เชื่อ header จากใครก็ได้ | test ล้ม |
| IPv6 ไม่รวม /64 | test ล้ม |
| cookie ไม่ `Secure` | test ล้ม |
| `Pending` ไม่นับไฟล์ที่ขาด | test ล้ม |

ไม่มี test อัตโนมัติสำหรับ cache header ใน Caddyfile และการที่ server ไม่ยอมเริ่ม ทั้งสองตรวจด้วยมือบน stack ในเครื่อง

### สิ่งที่เจอระหว่างทำ

`web/.dockerignore` ตอนแรกเขียน `**/[Ii][Nn][Bb][Oo][Dd][Yy]*` เพื่อกันไฟล์ส่งออกจาก InBody แต่มันกันโฟลเดอร์ `src/inbody` ด้วย build ใน Docker จึงล้ม ตอนนี้จำกัดด้วยนามสกุล `.csv` และ `.xls*` แบบเดียวกับ `.gitignore`

## 7. ข้อจำกัดที่ยังเหลือ

- เครื่องเดียว ล่มคือล่มทั้งแอป (ข้อมูลในมือถือยังใช้ได้)
- ตัวจำกัดจำนวนครั้งอยู่ในหน่วยความจำ รีเซ็ตทุกครั้งที่ deploy
- backup ออกนอกเครื่องด้วยมือ
- image tag (`caddy:2`, `golang:1.26`) ไม่ได้ pin ด้วย digest
- บันทึกการฝึกยังไม่ขึ้น server จนกว่าจะทำ 12b

## 8. Exercise

**ทำแล้ว (โดย Claude ตามคำขอผู้เรียน):**

1. บอกสถานะ persistent storage ในหน้าตั้งค่า (`readPersistence`, `StorageStatus`)
2. `backup.sh` และ `restore-check.sh` พร้อมซ้อมกู้บน stack ในเครื่อง

**ให้ลองเอง:** เพิ่ม `GET /healthz` ที่ตอบ 204 โดยไม่แตะฐานข้อมูล เขียน test แล้วเรียก `https://localhost/api/healthz` จากนั้น `docker compose -f deploy/compose.yaml stop db` แล้วเรียกอีกครั้ง คิดว่าผลบอกอะไรและไม่บอกอะไร

## 9. Knowledge Check

1. ทำไมอ่าน `X-Forwarded-For` จากขวา ไม่ใช่ตัวซ้ายสุด
2. ทำไมไม่ publish พอร์ตของ `api`
3. ทำไม `sw.js` ห้าม cache นาน
4. ทำไม login ใน Safari แล้วแอปบนหน้าจอหลักยังไม่ได้ login
5. ทำไมแยก `migrate` ออกจากการ start server
6. ทำไม backup ที่ไม่เคยลองกู้จึงยังไม่นับว่าเป็น backup
7. ถ้าใช้ Cloudflare Tunnel แทน Caddy บน VPS ใครเห็นข้อมูลเพิ่มขึ้น

### เฉลย (ย่อ)

1. proxy ต่อค่าที่เห็นไว้ท้าย ด้านซ้าย client เขียนเองได้ ถ้าเชื่อจะหลบตัวจำกัดได้
2. ถ้าต่อ `api` ตรงได้ จะไม่มี HTTPS และข้ามกติกาของ Caddy
3. เบราว์เซอร์รู้ว่ามีเวอร์ชันใหม่จาก `sw.js` ที่เปลี่ยน
4. iOS แยก cookie และ storage ของแอปที่ติดตั้งออกจาก Safari
5. คุมได้ว่าเปลี่ยน schema เมื่อไร ล้มแล้ว server ใหม่ไม่เริ่ม และ server ไม่ต้องแก้ schema เอง
6. ไฟล์อาจเสีย ว่าง หรือกุญแจหาย จะรู้ก็ต่อเมื่อลองกู้
7. Cloudflare ถอด TLS ที่ฝั่งตัวเอง จึงเห็น request และข้อมูลสุขภาพเป็นข้อความ
