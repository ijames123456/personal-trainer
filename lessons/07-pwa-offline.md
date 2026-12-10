---
id: 07-pwa-offline
phase: react-frontend
title: "PWA: manifest, service worker, IndexedDB"
tier: must
estimated_hours: 5
prerequisites: ["05-typescript-react-basics"]
outcome: "แอปเปิดได้ตอนไม่มี server, แสดง list ที่เก็บในเครื่อง, มี banner เมื่อมีเวอร์ชันใหม่ และมี manifest + icon สำหรับติดตั้ง"
tested_with: "Node v26.14.0 · vite 8.4.2 · vite-plugin-pwa 2.0.0 · workbox 7.4.1 · typescript 6.0.3 · vitest 5.1.2 · fake-indexeddb 6.2.9 · Microsoft Edge headless"
last_verified: 2026-12-10
---

# บทที่ 7 — PWA: เปิดได้แม้ไม่มีเน็ต

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `web/`: lint, typecheck, build | ✅ |
| `web/`: `npm test` 82 test ใน 13 ไฟล์ | ✅ |
| mutation: ลบเงื่อนไข `network` และลบ deny list ของ `/api` ทำให้ test ล้ม แล้วคืนค่า | ✅ |
| Edge headless + `npm run preview`: SW คุมหน้า, ปิด server ทั้งสองตัวแล้ว reload ได้ list และ Find by ID จากเครื่อง, ไม่มี `/api` ใน Cache Storage | ✅ |
| Edge headless: เปลี่ยน `dist/sw.js` แล้ว banner ขึ้น, กด Reload แล้วหาย | ✅ |
| ปุ่มติดตั้งของ Chrome/Edge ด้วยตา | ⏭️ ยังไม่ได้ดู |
| iPhone จริง | ⏭️ **ยังทดสอบไม่ได้** ต้องมี HTTPS (บท 13) |

## 1. Learning Objectives

1. บอกได้ว่าเว็บต้องมีอะไรจึงติดตั้งได้
2. อธิบายวงจรชีวิตของ service worker: install, waiting, activate
3. แยกของสองอย่าง: Cache Storage เก็บ**ไฟล์ของแอป**, IndexedDB เก็บ**ข้อมูล**
4. ใช้ IndexedDB พร้อม schema version
5. ออกแบบ network-first ที่ไม่ซ่อน error จริง

## 2. เทียบกับที่รู้จัก

| เรื่อง | ที่รู้จัก | ใน PWA |
|---|---|---|
| ดัก request | `DelegatingHandler` (C#), middleware (ASP.NET, Go) | service worker |
| ต่างกันตรง | อยู่ใน process เดียวกับแอป | SW อยู่คนละ thread, อยู่ต่อหลังปิดแท็บ, มีวงจรอัปเดตของตัวเอง |
| schema migration | EF migrations, SQL บทที่ 3 | `onupgradeneeded` + เลข version |
| async | `Task`, `await` | IndexedDB ใช้ event; ต้องห่อเป็น Promise เอง |

## 3. สามชิ้นของ PWA

| ชิ้น | ไฟล์ | หน้าที่ |
|---|---|---|
| Manifest | `web/src/pwa/manifest.ts` | ชื่อ, icon, `display: standalone` (เปิดแบบไม่มีแถบ browser) |
| Service worker | `web/src/sw.ts` | ตอบไฟล์ของแอปจาก cache |
| IndexedDB | `web/src/storage/db.ts` | เก็บ list ของ Exercise |

SW ทำงานเฉพาะ **secure context**: `https://` หรือ `localhost` ดังนั้นเปิด `http://192.168.x.x` จาก iPhone จะไม่มี SW

## 4. หัวใจของบท

### 4.1 Precache

`__WB_MANIFEST` ใน `sw.ts` ถูกแทนด้วยรายชื่อไฟล์ตอน build ไฟล์ที่มี hash ในชื่อ (`index-DHcsluAW.js`) ไม่ต้องมี revision เพราะเนื้อหาเปลี่ยน ชื่อก็เปลี่ยน `index.html` ชื่อเดิมเสมอ จึงต้องมี revision

`/api` **ไม่มี route ใน SW** จึงไป network ตรง และ `API_PATHS` กันไม่ให้การเปิดหน้า `/api/...` ได้ `index.html` กลับมา

### 4.2 อัปเดตแบบถาม

SW ใหม่ติดตั้งเสร็จแล้ว **รอ** จนกว่าแท็บเก่าจะปิดหมด เราแสดง banner พอกด Reload หน้าเว็บส่ง `SKIP_WAITING` แล้ว reload เราไม่ reload เอง เพราะฟอร์มที่กรอกค้างจะหาย

### 4.3 IndexedDB

- `open(name, version)`: ถ้า version ใหม่กว่าในเครื่อง จะเรียก `onupgradeneeded`
- ขั้น upgrade เป็น forward-only: `if (oldVersion < 1)`, `if (oldVersion < 2)` ห้ามแก้ขั้นเก่า เพิ่มขั้นใหม่
- transaction **commit เอง** เมื่อไม่มี request ค้าง ถ้า `await fetch()` กลางทาง จะได้ `TransactionInactiveError`
- `put` สำเร็จยังไม่แปลว่าบันทึกแล้ว ต้องรอ `oncomplete`
- ข้อมูลที่อ่านกลับมาถูกเขียนโดยแอปเวอร์ชันเก่าได้ จึงตรวจรูปแบบเหมือนคำตอบจาก server

### 4.4 Network first

`web/src/exercises/offline.ts`: เรียก API ก่อน สำเร็จก็เก็บสำเนา (ไม่ `await` ให้หน้าจอรอ disk) ใช้สำเนา **เฉพาะ** error `network` ถ้าเป็น `internal` หรือ `validation` ต้องแสดง error จริง ไม่ใช้ `navigator.onLine` เพราะ Wi-Fi ที่ไม่มีเน็ตก็บอกว่า online

Wi-Fi แบบนั้นทำให้ `fetch` ค้างได้นาน การอ่าน (GET) จึงมีเวลาจำกัด 8 วินาที หมดเวลาแล้วนับเป็น `network` ส่วน `POST` ไม่ใส่ เพราะ server อาจสร้างข้อมูลไปแล้ว

พื้นที่เก็บเสีย (เช่น private window) หน้าเว็บยังทำงาน สำเนาเป็นของแถม

### 4.5 iPhone

- ติดตั้ง: Safari → Share → Add to Home Screen (ไม่มี popup ชวนติดตั้ง)
- Safari กับแอปบนหน้าจอ **เก็บข้อมูลแยกกัน**
- Safari ลบข้อมูลของเว็บที่ไม่ได้ใช้ 7 วันได้ ตามประกาศของ WebKit (2020) แอปบนหน้าจอนับวันใช้งานของตัวเองแยกต่างหาก จึงเสี่ยงน้อยกว่า **ยังไม่ได้ตรวจกับ iOS ปัจจุบัน**
- IndexedDB **ไม่เข้ารหัสโดยแอป** ตอนนี้เก็บแค่ชื่อท่า ข้อมูลสุขภาพมาบท 8

## 5. ลองรัน

`npm run dev` **ไม่มี** service worker ต้องใช้ build:

```bash
cd api && go run ./cmd/server      # terminal 1
cd web && npm run build && npm run preview   # terminal 2: http://localhost:4173
```

เปิด DevTools → Application ดู Manifest, Service workers, Cache storage, IndexedDB แล้วลองปิด server ทั้งสองตัวและ reload

**ข้อควรระวัง:** ถ้าปิดแค่ API แต่ proxy ยังรัน จะได้คำตอบ error จาก proxy (`bad_response`) ไม่ใช่ `network` จึงไม่ใช้สำเนา ให้ใช้ช่อง Offline ใน DevTools หรือปิดทั้งคู่

## 6. Common Mistakes

1. คาดว่า `npm run dev` มี SW
2. cache คำตอบของ API ไว้ใน SW แล้วเจอข้อมูลเก่า
3. แก้ขั้น upgrade เก่าแทนการเพิ่ม version
4. `await` อย่างอื่นกลาง transaction
5. ใช้สำเนากับทุก error จนไม่รู้ว่า server พัง

## 7. ข้อจำกัดที่ยังเหลือ

- สร้าง Exercise ตอนออฟไลน์ไม่ได้ (บท 12: outbox + sync)
- ถ้า server ตอบ 5xx หรือ API ล่มแต่ proxy ยังตอบ (`bad_response`) จะไม่ใช้สำเนา
- เช็คเวอร์ชันใหม่ตอนโหลดหน้าเท่านั้น แอปที่ติดตั้งแล้วและถูกสลับกลับมาโดยไม่ reload จะยังไม่เห็น banner
- สำเนาของท่าที่ถูกลบบน server จะยังอยู่ใน store `exercises` (ตอนนี้ API ยังลบไม่ได้)
- สองแท็บคนละ version: การเปิด DB ที่ถูกบล็อกจะเป็น error (ไม่ใช้สำเนา) ไม่มีข้อความบอกให้ปิดแท็บเก่า
- `persist()` ถูกเรียกทุกครั้งที่โหลด ยังไม่ได้ตรวจว่า Firefox ถามผู้ใช้หรือไม่
- `npm audit` มี moderate 4 รายการจาก `glob`/`minimatch` ใน `workbox-build` (ใช้ตอน build เท่านั้น); CI ตั้งที่ระดับ high จึงยังผ่าน

## 8. Exercise

ทำโดย Claude ตามคำขอผู้เรียน: DB version 2 เพิ่ม store `exercises` (key = `id`) และให้ "Find by ID" ใช้สำเนาตอนออฟไลน์ พร้อม test ว่า upgrade จาก v1 ไม่ทำข้อมูลหาย

ให้ผู้เรียนลอง: เปิด DevTools → Application → IndexedDB ดูข้อมูล แล้วเพิ่มเวลาที่บันทึกลงในข้อความ "saved copy" ของ Find by ID (ต้องคิดว่าจะเก็บเวลาไว้ตรงไหน และต้องมี version 3 หรือไม่)

## 9. Knowledge Check

1. ทำไม SW ทำงานบน `localhost` แต่ไม่ทำงานบน `http://192.168.x.x`
2. ทำไมไม่เอาคำตอบของ `/api` ลง Cache Storage
3. `await fetch()` กลาง transaction ของ IndexedDB เกิดอะไร
4. ทำไมใช้ "ถามก่อนอัปเดต" แทนอัปเดตเอง
5. ข้อมูลที่เก็บใน Safari เห็นในแอปบนหน้าจอ iPhone ไหม
6. ทำไม `index.html` ต้องมี revision แต่ `index-<hash>.js` ไม่ต้อง
7. ทำไมดูที่ error `network` ไม่ใช่ `navigator.onLine`
8. SW ต่างจาก middleware ของ Go อย่างไร
9. เพิ่ม field ใหม่ใน record ที่มีอยู่ ต้องเพิ่ม DB version ไหม

### เฉลย (ย่อ)

1. ต้องเป็น secure context; `localhost` ได้รับยกเว้น
2. จะได้ข้อมูลเก่าโดยไม่รู้ตัว, บทหลังมีข้อมูลสุขภาพและ auth ที่ไม่ควรค้างใน cache
3. transaction commit ไปแล้ว คำสั่งถัดไปได้ `TransactionInactiveError`
4. reload กลางคันทำให้ฟอร์มที่กรอกหาย
5. ไม่เห็น พื้นที่แยกกัน
6. ชื่อมี hash เปลี่ยนตามเนื้อหาอยู่แล้ว
7. `onLine` บอกแค่ว่าต่อเครือข่าย ไม่ได้บอกว่าถึง server
8. รันใน browser คนละ thread กับหน้าเว็บ, อยู่ต่อหลังปิดแท็บ, ต้องผ่านวงจร install/activate
9. ไม่ต้อง version คุมโครงสร้าง store และ index ไม่ใช่ field; แต่โค้ดต้องรับ record เก่าที่ไม่มี field นั้น
