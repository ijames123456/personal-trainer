---
id: 08-onboarding-stepper
phase: react-frontend
title: "Onboarding stepper: useReducer, ฟอร์มหลายหน้า, draft ในเครื่อง"
tier: must
estimated_hours: 5
prerequisites: ["05-typescript-react-basics", "06-energy-formulas", "07-pwa-offline"]
outcome: "กรอกข้อมูล 3 หน้า ปิดแอปแล้วกลับมากรอกต่อได้ เห็น TDEE เป็นช่วงแม้ออฟไลน์ แก้และลบข้อมูลได้"
tested_with: "Node v26.14.0 · react 19.3.1 · typescript 6.0.3 · vite 8.4.2 · vitest 5.1.2 · fake-indexeddb 6.2.9 · Microsoft Edge headless"
last_verified: 2026-12-10
---

# บทที่ 8 — Onboarding stepper

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `web/`: lint, typecheck, build | ✅ |
| `web/`: `npm test` 152 test ใน 18 ไฟล์ | ✅ |
| mutation 6 จุด (ข้อ 6) ทำให้ test ล้ม แล้วคืนค่า | ✅ |
| Edge headless + `npm run preview`: draft อยู่หลัง reload, ปิด server แล้วยังกรอกต่อและเห็น TDEE, Delete แล้ว store ว่าง | ✅ |
| ดูภาพธีมสว่างและมืด กว้าง 390px | ✅ |
| ใช้คีย์บอร์ดล้วน, screen reader | ⏭️ ยังไม่ได้ลอง |
| iPhone จริง (แป้นตัวเลข, การลบข้อมูลของ iOS) | ⏭️ ยังทดสอบไม่ได้ ต้องมี HTTPS (บท 13) |

## 1. Learning Objectives

1. ใช้ `useReducer` เมื่อ state หลายตัวเปลี่ยนพร้อมกัน
2. แยก "ข้อความในฟอร์ม" ออกจาก "ค่าใน domain" แล้วแปลงด้วย parser
3. ยก state ขึ้น (lifting state up) ให้ component แม่เป็นเจ้าของ
4. คำนวณค่าตอน render แทนการเก็บ (derived state)
5. เขียน autosave แบบ debounce ด้วย `useEffect` และ cleanup
6. ดูแลข้อมูลสุขภาพบนเครื่อง: ไม่ส่ง ไม่ log ลบได้

## 2. เทียบกับที่รู้จัก

| เรื่อง | ที่รู้จัก | ในบทนี้ |
|---|---|---|
| `useReducer` | Redux reducer, `switch` บน message | state + action ได้ state ใหม่ |
| parser | `TryParse` (C#), `profile.New` (Go) | `parseDecimal`, `toProfile` |
| debounce | `CancellationTokenSource` + `Task.Delay` | `setTimeout` + `clearTimeout` ใน cleanup |
| ref | field ที่ถือ control (WinForms) | `useRef` ใช้สั่ง `focus()` |

## 3. โครงสร้าง

| ไฟล์ใน `web/src/profile/` | หน้าที่ |
|---|---|
| `types.ts` | `Draft`, `DraftValues`, `SavedProfile` |
| `parse.ts` | ข้อความเป็นค่า, ข้อความ error |
| `reducer.ts` | การเปลี่ยน state ทั้งหมด |
| `store.ts` | IndexedDB store `profile` (DB version 3) |
| `ProfileGate.tsx` | เลือกหน้าจอ, เป็นเจ้าของ profile |
| `OnboardingStepper.tsx` | ฟอร์ม 3 หน้า, autosave |
| `BodyPage.tsx`, `TrainingPage.tsx`, `ExtrasPage.tsx`, `fields.tsx` | หน้าและ control แบบไม่มี state |
| `ProfileSummary.tsx`, `DeleteData.tsx` | ผลประมาณ และการลบ |

ยังไม่มี router: มีแค่สองหน้าจอ ใช้ union `Mode` ใน `ProfileGate` พอ

## 4. หัวใจของบท

### 4.1 useReducer

หน้า, ค่าในฟอร์ม และ error เปลี่ยนพร้อมกัน ถ้าใช้ `useState` หลายตัวจะลืมอัปเดตบางตัวได้ reducer รวมกฎไว้ที่เดียว และ test ได้โดยไม่ต้อง render

reducer ต้อง **pure**: ห้ามอ่านนาฬิกา ห้ามเขียน DB เพราะ StrictMode เรียกสองครั้งตอน dev ปีปัจจุบันจึงส่งเข้ามาใน state

`switch (action.type)` ครบทุกกรณีแล้ว TypeScript รู้ว่าฟังก์ชันคืนค่าเสมอ เพิ่ม action ใหม่แล้วลืม case จะ typecheck ไม่ผ่าน

### 4.2 ฟอร์มเก็บ string

`Number("")` ได้ `0` และ `Number("1e2")` ได้ `100` จึงตรวจรูปแบบด้วย regex ก่อน ผลเป็น `missing`, `invalid` หรือ `ok` การเก็บ string ยังทำให้ `"70."` ที่พิมพ์ค้างรอดการ reload

ขอบเขตตัวเลขไม่เขียนซ้ำ: ถาม `validateEnergyInput` ของบทที่ 6 ช่องที่ว่างใส่ `NaN` ซึ่งไม่ผ่านทุกช่วง

### 4.3 ใครเป็นเจ้าของ state

- `ProfileGate`: หน้าจอไหน, profile ที่บันทึกแล้ว
- `OnboardingStepper`: สิ่งที่กำลังกรอก แจ้งกลับด้วย `onFinish`, `onCancel`, `onNotNow`
- หน้าย่อย: ไม่มี state รับ `values` และส่ง `onEdit`

Gate อ่าน IndexedDB **ก่อน** mount stepper ไม่อย่างนั้นฟอร์มว่างจะเขียนทับ draft เก่า

### 4.4 Autosave

```ts
useEffect(() => {
  if (!dirty) return undefined;
  const timer = setTimeout(save, 400);
  return () => clearTimeout(timer);
}, [dirty, step, values, onSaveDraft]);
```

พิมพ์ต่อ cleanup ยกเลิก timer เก่า จึงเขียนครั้งเดียวเมื่อหยุดพิมพ์ cleanup ยังทำงานตอน unmount: ก่อนบันทึก profile หรือลบ Gate เปลี่ยนเป็น `loading` ก่อน timer ที่ค้างจึงไม่เขียน draft กลับมา

cleanup ยกเลิกได้แค่ timer ที่ยังไม่ทำงาน การเขียนที่เริ่มไปแล้วยังจบได้ แต่ไม่ทับงานทีหลัง เพราะ IndexedDB รัน transaction แบบ `readwrite` บน store เดียวกันตามลำดับที่สร้าง

`onSaveDraft` ต้องเป็นฟังก์ชันตัวเดิมทุก render (`useCallback`) ไม่อย่างนั้น effect เริ่มใหม่ทุกครั้ง

ปุ่ม "Not now" ยกเลิก timer ด้วย จึงส่ง draft ให้ Gate บันทึกเอง

### 4.5 Derived state

เก็บแค่ข้อมูลที่กรอก ส่วน TDEE คำนวณด้วย `estimateEnergy` ตอน render เก็บข้อมูลน้อยลง และแก้สูตรแล้วมีผลกับ profile เก่าทันที profile ที่หลุดช่วง (อายุเกิน 100) จะขึ้น "Please update"

### 4.6 สองภาษา

ใช้ `web/src/i18n` ที่มีอยู่ ข้อความทุกคำอยู่ใน `messages.ts` state เก็บ **message key** (เช่น `{ key: "field.between", params: { min, max } }`) แล้วแปลตอน render กดสลับภาษากลางฟอร์ม ข้อความ error จึงเปลี่ยนตาม และค่าที่กรอกไม่หาย ป้ายของตัวเลือกใช้ template key เช่น `` t(`goal.${value}`) `` เพิ่มค่าใหม่แล้วลืมข้อความ typecheck จะไม่ผ่าน

### 4.7 ข้อมูลสุขภาพ

- ESLint `no-console` ทั้งแอป; ใน `src/profile/` ห้าม import `api/` และห้ามใช้ `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`
- error ไม่มีค่าที่พิมพ์
- `autoComplete="off"` ไม่ให้ browser จำประวัติฟอร์ม
- IndexedDB **ไม่เข้ารหัส** หน้าจอบอกผู้ใช้ตรง ๆ
- "Delete my data" ลบ draft และ profile ใน browser นี้เท่านั้น ลบไม่ถึง backup ของระบบ, browser อื่น หรือสำเนาของแอปบนหน้าจอ iPhone (แยกจาก Safari)

## 5. ลองรัน

```bash
cd web && npm run build && npm run preview   # http://localhost:4173
```

กรอกหน้า 1 กด Next เลือกอะไรสักอย่างในหน้า 2 แล้ว reload จากนั้นดู DevTools → Application → IndexedDB → `profile` (ใช้ข้อมูลสมมติ)

## 6. Mutation ที่ลอง

1. `next` ไม่ validate
2. `saveProfile` ไม่ลบ draft
3. ขั้น upgrade เป็น `oldVersion < 2`
4. ไม่ `clearTimeout`
5. `skip` ไม่ล้างค่า
6. `parseDecimal` ใช้ `Number()` อย่างเดียว

ทุกข้อทำให้ test ล้ม

## 7. ข้อจำกัดที่ยังเหลือ

- ค่าสูตรยังไม่ได้ตรวจกับแหล่งอ้างอิง (บทที่ 6)
- แท็บเก่าที่ยังรันโค้ด version 2 หลังฐานข้อมูล upgrade แล้ว จะเปิดไม่ได้ (`VersionError`) list ออฟไลน์ของแท็บนั้นใช้ไม่ได้จนกว่าจะ reload
- ปิดแอปภายใน 400 ms หลังพิมพ์ ตัวอักษรล่าสุดอาจหาย
- สองแท็บกรอกพร้อมกัน อันที่เขียนทีหลังชนะ
- หลังกด "Not now" แล้ว reload จะเปิด onboarding อีกครั้ง ถ้ามี draft
- ยังไม่มีสลับหน่วย, InBody (บท 9–10), sync (บท 12)

## 8. Exercise

ทำโดย Claude ตามคำขอผู้เรียน: เพิ่ม "Minutes per session" ในหน้า 2 ต้องแก้ type, reducer (skip), parse, การอ่าน record และหน้าจอ โดย draft และ profile เก่าที่ไม่มี field นี้ยังโหลดได้ (test ใน `store.test.ts`)

ให้ผู้เรียนลอง: แสดง TDEE สดใต้ฟอร์มหน้า 1 เมื่อกรอกครบ โดย **ไม่เพิ่ม** `useState` (ใบ้: `toProfile` + `estimateEnergy` ตอน render)

## 9. Knowledge Check

1. เมื่อไรควรใช้ `useReducer` แทน `useState`
2. ทำไม reducer ห้ามเรียก `Date.now()`
3. ทำไม draft เก็บ string ไม่เก็บ number
4. ทำไม Gate ต้องอ่าน draft ก่อน mount stepper
5. ทำไมไม่เก็บ TDEE ลง IndexedDB
6. cleanup ของ autosave กันปัญหาอะไร
7. ทำไม `saveProfile` ใช้ transaction เดียว
8. ทำไมเพิ่ม version 3 แทนการแก้ขั้น upgrade เก่า
9. "Delete my data" ลบอะไรไม่ได้
10. `exactOptionalPropertyTypes` เปิดอยู่ ทำไมใช้ `...(x === "" ? {} : { x })`

### เฉลย (ย่อ)

1. state หลายตัวเปลี่ยนตามกัน หรือมีกฎการเปลี่ยนที่อยาก test แยก
2. ต้อง pure; input เดิมต้องได้ผลเดิม และ StrictMode เรียกสองครั้ง
3. เก็บสิ่งที่พิมพ์ค้างได้ และไม่เจอ `Number("") === 0`
4. ฟอร์มว่างจะ autosave ทับของเก่า และ `useReducer` อ่านค่าเริ่มต้นครั้งเดียว
5. คำนวณใหม่ได้เสมอ เก็บข้อมูลสุขภาพน้อยลง และไม่ค้างค่าจากสูตรเก่า
6. กันการเขียนทุกตัวอักษร และกัน timer ที่ค้างเขียน draft กลับหลังบันทึกหรือลบ (การเขียนที่เริ่มแล้วปลอดภัยเพราะลำดับ transaction)
7. ไม่ให้เกิดสถานะครึ่งทาง: มี profile และ draft ค้างพร้อมกัน
8. เครื่องที่เป็น version 2 แล้วจะไม่รันขั้นเก่าอีก
9. backup ของระบบ, browser หรือแอปบนหน้าจออื่น และรายการ Exercise (ตั้งใจเก็บไว้)
10. `{ x: undefined }` ใส่ใน field แบบ `x?: number` ไม่ได้
