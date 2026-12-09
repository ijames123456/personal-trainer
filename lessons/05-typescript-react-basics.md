---
id: 05-typescript-react-basics
phase: react-frontend
title: "TypeScript + React เบื้องต้น: union type, type guard, hooks, controlled input, Vite proxy, test ด้วย Vitest"
tier: must
estimated_hours: 4
prerequisites: ["02-net-http-context-middleware"]
outcome: "มี web/ ที่รันได้: หน้า Exercise เรียก Go API ได้ (list ตามกลุ่ม, สร้าง, ค้นด้วย ID) โดย type ครบ ไม่เชื่อ JSON แบบ as T แสดง error ใต้ช่องที่ผิด; อธิบายได้ว่า useEffect cleanup ทำอะไร, ทำไม '💪'.length เป็น 2 และทำไมใช้ proxy แทน CORS"
tested_with: "Node v26.14.0 · npm 12.2.3 · vite 8.4.2 · react 19.3.1 · typescript 6.0.3 · vitest 5.1.2 · eslint 10.16.0 + typescript-eslint 8.75.0 · Go server ไม่เปลี่ยน"
last_verified: 2026-12-10
---

# บทที่ 5 — TypeScript + React เบื้องต้น

บทนี้สร้าง `web/` และหน้า Exercise หน้าแรก ไม่มี PWA, IndexedDB, router หรือ state library (ไว้บทหลังๆ) ไม่แก้โค้ด Go

## สถานะการทดสอบ

| ส่วน | สถานะ |
|---|---|
| `npm run lint` (ESLint `strictTypeChecked`), `npm run typecheck`, `npm run build` | ✅ 0 ปัญหา |
| `npm test` (Vitest + Testing Library): 30 test ใน 5 ไฟล์ | ✅ ผ่านหมด |
| ทดสอบว่า test จับได้จริง: เปลี่ยน `Array.from(text).length` เป็น `text.length` → 2 test ล้ม; ปิดกิ่งแมป error ตามฟิลด์ใน `ExerciseForm` → test "server validation error" ล้ม; (หลังรีวิวรอบ 1) ลบ `isAbortError` ใน `readJSON` → test "rethrows an abort…" ล้ม; ลบเช็ค `controller.signal.aborted` ใน `ExercisesPage` → test "out of order" ล้ม; คืนโค้ดเดิมทุกครั้ง | ✅ |
| smoke test: Go server พอร์ต 18080 + `npm run dev` พอร์ต 15173 + `curl` ผ่าน proxy (POST → 201, list, group ผิด → 400 envelope) | ✅ |
| เปิดหน้าเว็บในเบราว์เซอร์จริงและกดฟอร์มเอง | ⏭️ ไม่ได้ทำ (ทดสอบผ่าน jsdom + curl เท่านั้น) |
| CI `web-ci.yml` | ⏭️ ยังไม่เคยรันบน GitHub |
| ข้อมูลทดสอบเป็นค่าสังเคราะห์ทั้งหมด | ✅ |

## 1. Learning Objectives

1. สร้าง type จากรายการเดียว (`as const` → union) แทน `enum` และใช้ type guard (`x is T`)
2. รู้ว่า generic ของ TS หายไปตอนรัน จึงตรวจ JSON ที่เป็น `unknown` เอง ไม่ใช้ `as T`
3. ใช้ discriminated union เป็นผลลัพธ์ (`ok: true | false`) แทน exception
4. เขียน component, props, `useState`, `useEffect` (พร้อม cleanup), controlled input
5. เข้าใจ dev proxy ของ Vite ว่าทำไมไม่ต้องมี CORS ตอนนี้
6. นับตัวอักษรให้ตรงกับ Go (code point ไม่ใช่ UTF-16 unit)
7. เขียน test ของ component ด้วย Testing Library โดย stub `fetch`

## 2. เทียบกับที่รู้จัก

| เรื่อง | C# | Python | JS/TS เดิม | **บทนี้** |
|---|---|---|---|---|
| Type เทียบกันแบบไหน | nominal (ชื่อ class) | duck typing / Protocol | structural | structural; เหมือน interface ของ Go (บทที่ 1) |
| ชุดค่าคงที่ | `enum` | `enum.Enum` | `enum` (มี runtime code) | `as const` + `typeof X[number]` เป็น union ของ string |
| ตรวจชนิดตอนรัน | `is` / pattern matching | `isinstance` | `typeof` | type guard `value is MuscleGroup` |
| Generic | reified (`Task<T>` รู้ T ตอนรัน) | — | erased | erased: `as T` ไม่ได้พิสูจน์อะไร |
| ผลลัพธ์ที่อาจพลาด | `Result<T>` / exception | exception | exception | `{ok:true,data}\|{ok:false,error}` (คล้าย `(T, error)` ของ Go) |
| Component | Razor component / XAML control | — | function | ฟังก์ชันรับ props คืน JSX |
| State | field + `INotifyPropertyChanged` | — | — | `useState`: ตั้งค่าใหม่ ไม่แก้ค่าเดิม |
| Async | `Task`/`await` | `asyncio` | `Promise` | `Promise`; thread เดียว ไม่มี `ConfigureAwait` |

## 3. โครง `web/`

| ไฟล์ | หน้าที่ |
|---|---|
| `package.json` | สคริปต์ + เวอร์ชันปักตรงตัว (ไม่มี `^`) เหมือนที่ปัก golangci-lint |
| `vite.config.ts` | React plugin, proxy `/api` → Go, ค่า test (jsdom) |
| `eslint.config.js`, `tsconfig*.json` | lint แบบ type-aware, `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` |
| `src/exercises/types.ts` | `MUSCLE_GROUPS`, `MuscleGroup`, `Exercise`, `ApiResult<T>` |
| `src/exercises/validate.ts` | กฎชื่อ/กลุ่มฝั่ง client (สะท้อน Go), `countRunes`, `goTrim`, `isExerciseId` |
| `tsconfig.test.json` | แยก type ของ test (`vitest/globals`) ออกจากโค้ดแอป |
| `src/api/client.ts` | `request<T>()` ไม่ throw (ยกเว้น `AbortError`), อ่าน error envelope |
| `src/exercises/api.ts` | `createExercise`, `listExercises`, `getExercise`, `parseExercise` |
| `src/exercises/*.tsx` | `ExercisesPage`, `ExerciseForm`, `ExerciseList`, `ExerciseLookup` |
| `.github/workflows/web-ci.yml` | lint + typecheck + test + build |

## 4. หัวใจของบท

### 4.1 Union แทน enum และ type guard

```ts
export const MUSCLE_GROUPS = ["chest", "back", "legs", "shoulders", "arms", "core"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
```

รายการเดียวให้ทั้งค่าตอนรัน (วนสร้าง `<option>`) และ type ตอน compile ถ้าเพิ่มกลุ่มที่เดียว ทุกที่ตามมาเอง `isMuscleGroup(value): value is MuscleGroup` บอกคอมไพเลอร์ว่าถ้าคืน `true` แล้ว `value` คือ `MuscleGroup` (เทียบ `if (x is Foo f)` ของ C#) การเช็คสมาชิกใช้ `Set` ตามกฎ SonarQube

### 4.2 ทำไมไม่ใช้ `as T` กับ JSON

C# `JsonSerializer.Deserialize<Exercise>` ตรวจรูปร่างตอนรัน แต่ `res.json() as Exercise` ของ TS **ไม่ตรวจอะไรเลย** type หายตอนรัน ถ้า server ส่งผิดรูป โค้ดจะพังไกลจุดที่ผิด เราจึงรับเป็น `unknown` แล้ว `parseExercise` ตรวจทีละฟิลด์ (`typeof id !== "string"`) ถ้าผิดรูปคืน `bad_response` มี test ครอบ (`id` เป็นตัวเลข)

### 4.3 ผลลัพธ์เป็น union ไม่ใช่ exception

```ts
type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
```

หลังเช็ค `if (result.ok)` TypeScript รู้เองว่ามี `data` หรือ `error` (narrowing) `request` จึงไม่ throw (ยกเว้น `AbortError`): ล้มเครือข่าย → `network`, body ไม่ใช่ envelope → `bad_response` ข้อยกเว้นเดียวคือ `AbortError` ที่ปล่อยให้ผู้เรียก (หัวข้อ 4.5) ทั้งตอนรอ response และตอนอ่าน body (`readJSON` ต้อง rethrow เอง ไม่งั้น abort กลางการอ่าน body จะกลายเป็น `bad_response` ปลอม ซึ่งรีวิวรอบ 1 จับได้)

### 4.4 Controlled input และ form

`<input value={name} onChange=…>`: state ของ React เป็นแหล่งความจริงเดียว ต่างจาก two-way binding ของ WPF/Angular ข้อมูลไหลทางเดียว ลง (state → input) และขึ้นด้วย event

`ExerciseForm` ตรวจฝั่ง client ก่อน แสดง**ทุกช่องที่ผิดพร้อมกัน** (server รายงานแค่ช่องแรก) ถ้าผิดจะไม่ส่ง request ถ้า server ตอบ `validation` พร้อม `field` เราวาง error ใต้ช่องนั้น; error อื่นขึ้นข้อความรวมของฟอร์ม ทำไมยังตรวจสองที่: client ประหยัดรอบเครือข่าย แต่ server เป็นผู้ตัดสิน (ใครก็ยิง API ตรงได้)

### 4.5 `useEffect` และ cleanup

```ts
useEffect(() => {
  const controller = new AbortController();
  listExercises(group, controller.signal).then(/* setItems */).catch(/* aborted */);
  return () => { controller.abort(); };
}, [group, reload]);
```

effect ใช้ซิงก์กับโลกนอก React (เครือข่าย) Cleanup ทำงานก่อน effect รอบถัดไป: ถ้าผู้ใช้สลับกลุ่มเร็ว คำตอบช้าของกลุ่มเก่าจะไม่เขียนทับรายการหรือ error ของกลุ่มใหม่ (มี 3 ชั้น: abort, เช็ค `controller.signal.aborted` ก่อนตั้ง state, และ state `loaded` ติดป้ายกลุ่ม หน้าจอแสดงเฉพาะเมื่อป้ายตรงกลุ่มที่เลือก จึงไม่เห็นรายการกลุ่มเก่าค้างตอนโหลดกลุ่มใหม่ แต่ถ้ากลับไปกลุ่มที่เคยโหลด หรือ reload หลังสร้าง ยังเห็นรายการเดิมของกลุ่มนั้นจนกว่าคำตอบใหม่มา ซึ่งตั้งใจ) มี test `ExercisesPage.test.tsx` ที่ fetch ปลอมไม่สนใจ abort เพื่อพิสูจน์ชั้นที่สอง `StrictMode` รัน effect สองรอบใน dev โดยตั้งใจเพื่อโชว์ว่าลืม cleanup หรือไม่ นั่นไม่ใช่บั๊กที่ต้องแก้ด้วย ref

### 4.6 Proxy แทน CORS

เบราว์เซอร์เรียก `/api/exercises` (origin เดียวกับหน้าเว็บ) Vite ส่งต่อไป `127.0.0.1:8080/exercises` จึงไม่มี preflight และ Go ไม่ต้องแก้ ตอน deploy (บท 13) ที่ `web/` กับ `api/` คนละ origin จะต้องตัดสินเรื่อง CORS/cookie ร่วมกับ auth (บท 12) ตั้ง `VITE_API_BASE` ได้ถ้าจะชี้ตรง

### 4.7 นับตัวอักษร: UTF-16 กับ rune

`"💪".length` เป็น **2** เพราะ JS นับ UTF-16 unit แต่ Go `utf8.RuneCountInString` นับ code point (ได้ 1) ถ้าใช้ `.length` ตรวจขีดจำกัด 100 ผู้ใช้ที่ใส่อีโมจิจะถูก client ปฏิเสธก่อนถึง 100 ตัว เราใช้ `Array.from(text).length` (เดินทีละ code point เหมือน `range` ของ string ใน Go) และ `/\p{Cc}/u` ให้ตรงกับ `unicode.IsControl` ไม่ใช้ `Intl.Segmenter` เพราะมันนับ grapheme ซึ่งไม่ตรงกับ server

## 5. Test

- Vitest คล้าย xUnit/`go test` แต่รันบน jsdom (DOM จำลอง)
- Testing Library ค้นหาด้วย role/label (`getByLabelText("Name")`) ตามที่ผู้ใช้เห็น ไม่ใช่ id ภายใน
- ใช้ `user-event` (พิมพ์ทีละตัวอักษรเหมือนคนจริง) ไม่ใช่ `fireEvent`
- `vi.stubGlobal("fetch", …)` แทนเครือข่าย; `afterEach` ล้าง DOM และ stub ใน `src/test/setup.ts`
- URL ใน test ใช้ path สัมพัทธ์ `/api/...` ส่วน `http://127.0.0.1:8080` ใน `vite.config.ts` เป็นเป้าหมาย proxy ในเครื่อง (Go server ไม่มี TLS) ยังไม่ได้เปิดดูว่า SonarQube จะเตือนกฎ `https://` ที่นั่นหรือไม่

## 6. Common Mistakes

1. แก้ state ตรงๆ (`items.push(x)`) แทนตั้งค่าใหม่ → React ไม่ re-render
2. ลืม dependency ใน `useEffect` (ESLint `react-hooks` เตือน)
3. `as Exercise` กับ JSON → ผิดรูปแล้วพังไกลจุดเกิดเหตุ
4. ใช้ `.length` นับตัวอักษร → ไม่ตรงกับ Go
5. ใช้ index เป็น `key` ของ list
6. เรียก `http://127.0.0.1:8080` ตรงจากเบราว์เซอร์ → ติด CORS
7. ใช้ `FormEvent` (deprecated) แทน `SubmitEvent<HTMLFormElement>` ของ React
8. รัน `npm test` จากโฟลเดอร์อื่นด้วย `--prefix` → Vitest ล้ม (`reading 'config'`): ให้ `cd web` ก่อน
9. `curl http://127.0.0.1:5173` ไม่ติด เพราะ Vite ฟังที่ `localhost` (อาจเป็น IPv6): ใช้ `localhost`

## 7. ข้อจำกัดที่ยังเหลือ

- ยังไม่มีข้อมูลออฟไลน์ (บท 7), ยังไม่ใช่ PWA, ไม่มี CORS (บท 12–13)
- server ส่ง error แค่ฟิลด์เดียว; ถ้าอยากให้ครบต้องแก้ซอง (บท 12)
- `trim()` ของ JS กับ `strings.TrimSpace` ของ Go ต่างกันที่ U+0085 (Go ตัด, JS ไม่ตัด) และ U+FEFF (JS ตัด, Go ไม่ตัด) จึงใช้ `goTrim` ใน `validate.ts` ที่ตัดแบบ Go (ลูป index ไม่ใช้ regex เพราะ regex ท้ายสตริงช้าแบบ quadratic เมื่อมีช่องว่างยาว); รีวิวรอบ 2 เทียบทุก code point (U+0000–U+10FFFF, Node 24 / Unicode 17) พบต่างแค่สองจุดนี้ แต่ `\s` ของ JS ตามเวอร์ชัน Unicode ของ engine ถ้ามีช่องว่างใหม่ในอนาคตอาจต่างได้
- ช่อง Find by ID ปิดปุ่มและล็อกช่องพิมพ์ (`readOnly`) ระหว่างรอ (กัน race) ส่วนฟอร์มสร้างปิดปุ่มระหว่างส่ง
- `isAbortError` เช็คชื่อ `AbortError` ไม่ใช้ `instanceof` เพราะ error อาจมาจาก realm อื่น (fetch ของ Node ใต้ jsdom); test พิสูจน์แล้วว่า `instanceof Error` ใช้ไม่ได้ใน test นี้
- ไม่ได้ลองเปิดเบราว์เซอร์จริง (ดูตารางสถานะ)
- `typescript` ปักที่ 6.0.3 เพราะ typescript-eslint 8.75.0 รองรับ `<6.1.0`; npm มี TS 7.0.2 แล้ว ต้องรอ typescript-eslint

## 8. Exercise

ทำโดย Claude ตามคำขอผู้เรียน: ช่อง "Find by ID" (`ExerciseLookup`) เรียก `GET /exercises/{id}`: ตรวจรูปแบบ `e_` + hex 32 ตัวก่อนส่ง, แยกข้อความ `not_found` กับ `validation`, มี test 5 ข้อ (ข้อ validation ตรวจด้วยว่า fetch ถูกเรียกจริง เพราะข้อความตรงกับกรณีตรวจในเครื่อง)

ให้ผู้เรียนลอง: เพิ่มตัวนับ "12/100" สดใต้ช่อง Name ที่นับ code point ถูก พร้อม test ด้วยอีโมจิและ "กี่" (= 3)

## 9. Knowledge Check

1. ทำไม `"💪".length` เป็น 2 และถ้า client ใช้ `.length` ตรวจขีด 100 จะเกิดอะไร
2. ทำไม `res.json() as Exercise` ไม่ปลอดภัย ทั้งที่ C# `Deserialize<Exercise>` ปลอดภัยกว่า
3. cleanup ของ `useEffect` ทำอะไรในหน้านี้ และถ้าไม่มี `AbortController` แล้วผู้ใช้สลับกลุ่มเร็วๆ จะเกิดอะไร
4. ทำไม effect รันสองรอบใน dev และทำไมไม่ควรแก้ด้วย ref
5. ทำไม proxy ไม่ต้องใช้ CORS และเมื่อ deploy คนละ origin อะไรจะเปลี่ยน
6. ทำไม `MuscleGroup` เป็น union ไม่ใช่ `enum` ของ TS เทียบกับ `type MuscleGroup string` + const ของ Go
7. server รายงานแค่ฟิลด์แรกที่ผิด แต่ client แสดงทุกฟิลด์ ทำไมยังเก็บทั้งสองที่

### เฉลย (ย่อ)

1. JS นับ UTF-16 unit; อีโมจิ 1 ตัวนับ 2 → ผู้ใช้ถูกปฏิเสธที่ ~50 ตัวทั้งที่ server รับได้ 100
2. type ถูกลบตอนรัน `as` เป็นแค่คำสั่งให้คอมไพเลอร์เชื่อ; C# ตรวจรูปร่างตอน deserialize
3. ยกเลิก request ของกลุ่มเก่าเมื่อ `group` เปลี่ยน; ไม่มีมัน คำตอบช้าของกลุ่มเก่าอาจมาทีหลังและเขียนทับรายการกลุ่มใหม่ (race)
4. StrictMode ตั้งใจให้ mount→unmount→mount เพื่อเปิดเผย effect ที่ไม่มี cleanup; ใช้ ref ปิดอาการจะซ่อนบั๊กจริง
5. เรียก origin เดียวกันจึงไม่มี cross-origin request/preflight; deploy คนละ origin ต้องให้ Go ตอบ `Access-Control-*` (หรือใช้ reverse proxy เดียวกัน) และตัดสินเรื่อง cookie
6. union ไม่สร้างโค้ดตอนรัน และมาจากรายการเดียว; `enum` ของ TS สร้าง object ตอนรันและมีพฤติกรรมแปลก; Go ใช้ string + const และ `validateGroup` ตรวจตอนรัน
7. client ประหยัดรอบเครือข่ายและบอกครบทุกช่อง; server เป็นผู้ตัดสิน เพราะเรียก API ตรงได้
