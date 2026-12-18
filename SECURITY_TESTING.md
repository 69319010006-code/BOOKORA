# 🧪 BOOKORA — Security Testing Guide

เอกสารนี้อธิบายวิธีรัน **Security Test Suite** ของ BOOKORA และรายการทดสอบที่ครอบคลุม

> ⚠️ ทดสอบเฉพาะในเครื่อง Local / Test Environment ของตนเองเท่านั้น ห้ามรันกับระบบจริงหรือระบบของผู้อื่น

---

## 1. วิธีรัน

### สิ่งที่ต้อง準備
1. MySQL / MariaDB ทำงานอยู่
2. รัน `npm run init-db` แล้ว (มีฐานข้อมูล `bookora_db` + ข้อมูลตัวอย่าง)
3. ตั้งค่า `backend/.env` ให้เรียบร้อย (ต้องมี `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET`)

### คำสั่งรัน
```bash
cd backend
npm run test:security
```

- สคริปต์จะ spawn Test Server แยกที่พอร์ต **5600** (`PORT=5600`) โดยใช้โค้ดชุดเดียวกับเซิร์ฟเวอร์จริง
- ไม่รบกวนเซิร์ฟเวอร์หลักที่พอร์ต 5000 และไม่ลบข้อมูลตัวอย่าง
- ใช้ `X-Forwarded-For` ในการจำลองหลาย IP (เปิด `TRUST_PROXY=1` เฉพาะ Test Server)
- ค่า Rate Limit ถูกปรับให้เล็กลงเพื่อทดสอบได้เร็ว:
  `LOGIN_RATE_LIMIT=12`, `REGISTER_RATE_LIMIT=3`, `SEARCH_RATE_LIMIT=8`, `API_RATE_LIMIT=1000`, `LOGIN_MAX_ATTEMPTS=5`, `LOGIN_LOCK_MINUTES=15`
- เมื่อจบการทดสอบ ระบบจะล้างข้อมูลทดสอบ (`sectest_*` users, หนังสือ ISBN `97899900000*`, การแจ้งเตือนทดสอบ) และปิด Test Server อัตโนมัติ
- ผลลัพธ์: แสดง `PASS` / `FAIL` รายข้อ พร้อมสรุปจำนวน และ exit code = 1 ถ้ามีข้อใดล้มเหลว
- เปลี่ยนพอร์ตได้ผ่าน `SECURITY_TEST_PORT=5700 npm run test:security`

### ไฟล์ที่เกี่ยวข้อง
- `backend/tests/security.test.js` — ชุดทดสอบหลัก (ใช้ `fetch`, `FormData`, `Blob` ของ Node.js ไม่ต้องติดตั้ง Test Framework เพิ่ม)
- `backend/middleware/security.js`, `backend/middleware/validate.js`, `backend/middleware/rateLimit.js` — โค้ดที่ถูกทดสอบ

---

## 2. รายการทดสอบ (51 รายการ)

### 1) Security Headers & Request Handling
- Helmet ส่ง CSP (`default-src 'self'`, `script-src-attr 'none'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, Referrer-Policy, COOP, `X-Request-Id`
- ไม่มี `X-Powered-By`
- API ที่ไม่มีอยู่ตอบ `404` JSON + `requestId` และไม่มี Stack Trace
- Body เกิน 100 KB → `413`
- Content-Type ที่ไม่ใช่ JSON/multipart → `415 UNSUPPORTED_MEDIA_TYPE`
- JSON ผิดรูปแบบ → `400`
- CORS อนุญาตเฉพาะ Origin ใน Allowlist (Origin แปลกปลอมไม่ได้รับ `Access-Control-Allow-Origin`)

### 2) CSRF & Origin
- POST โดยไม่มี `X-CSRF-Token` → `403 CSRF_INVALID`
- Token ผิด → `403 CSRF_INVALID`
- `Origin` แปลกปลอม (แม้มี Token) → `403 ORIGIN_REJECTED`
- Token ถูกออกใหม่หลัง Login (กัน Token Fixation)
- Guest เรียก `GET /api/auth/me` ได้ `200` `user: null` + `csrfToken`

### 3) Authentication & Session
- Cookie Session มี `HttpOnly`, `SameSite=Lax`, `Path=/`
- Session ID เปลี่ยนหลัง Login (Session Fixation)
- API ที่ต้อง Login ตอบ `401` เมื่อไม่ได้เข้าสู่ระบบ
- Logout ทำลาย Session เดิม (นำ Cookie เดิมมาใช้ซ้ำไม่ได้)
- ไม่มี Password Hash (`$2a$`/`$2b$`) หรือคำว่า password ใน Response
- Login ผิดตอบ `401` ข้อความกลาง ๆ + บันทึก Audit Log

### 4) Authorization / RBAC / IDOR
- Member ถูกปฏิเสธ API ของเจ้าหน้าที่ (members, security, dashboard, settings, books, delete) → `403`
- Librarian ถูกปฏิเสธ Security Audit / Settings / Role Change; Dashboard ไม่มีข้อมูล `security`
- Member อ่านรายการยืมของคนอื่น (`/api/borrows/2`) → `403` + Audit `idor_attempt`
- Member คืนหนังสือของคนอื่น → `403`
- Member ส่ง `user_id` ของคนอื่นในรายการยืม → ได้เฉพาะข้อมูลตัวเอง
- Mass Assignment: Profile ส่ง `role: admin`, `status: suspended`, `max_books: 99` → ค่าไม่เปลี่ยน
- Register ส่ง `role: admin`, `status: suspended`, `max_books: 99` → ถูกบังคับเป็น `member` / `active` / ค่าเริ่มต้น
- Notification ของผู้อื่น → `404` + Audit `access_denied`

### 5) Input Validation / SQL Injection / XSS
- SQL Injection ใน Login (`admin' OR '1'='1`) → `401`
- SQL Injection ใน Search (`' OR 1=1 --`) → ไม่คืนข้อมูลทั้งหมด, ตารางยังอยู่
- SQL Injection ใน `sort` (`title; DROP TABLE books`) → `400`
- `id` ผิดรูปแบบ (`1 OR 1=1`) → `400`
- Schema Validation ปฏิเสธข้อมูลหนังสือไม่ครบ/ผิดชนิด → `400` + `errors` รายช่อง
- XSS `<script>` / `<img onerror>` ถูกตัดแท็กก่อนบันทึก

### 6) File Upload Security
- อัปโหลด `evil.php` (MIME image/jpeg) → `400`
- อัปโหลด `fake.png` ที่เนื้อไฟล์ไม่ใช่ PNG (Magic Bytes ไม่ตรง) → `400 INVALID_FILE_CONTENT`
- อัปโหลด PNG จริงสำเร็จ, เสิร์ฟด้วย `nosniff`, ลบหนังสือแล้วไฟล์ถูกลบ (`404`)

### 7) Account Lockout, Rate Limit & Monitoring
- Login ผิด 5 ครั้ง → ครั้งที่ 5 ได้ `423 ACCOUNT_LOCKED`; รหัสถูกก็ยังถูกบล็อก; บัญชีปรากฏใน `locked_accounts`; Audit `suspicious_login`; Admin ได้ Notification "แจ้งเตือนความปลอดภัย"
- Admin ปลดล็อก → Login ได้ทันที + Audit `unlock_account`
- Admin ระงับบัญชี → Login ได้ `403 ACCOUNT_SUSPENDED`; เปิดใช้งานอีกครั้ง → Login ได้
- Login ล้มเหลวเกิน Rate Limit → `429` + Audit `rate_limit_exceeded`
- Register เกิน Rate Limit → `429`
- Search เกิน Rate Limit → `429`

### 8) Audit Log Security
- Audit Log ดูได้เฉพาะ Admin (Member/Librarian ได้ `403`)
- ไม่มี API แก้ไข/ลบ (`PUT`/`DELETE` `/api/security/logs/:id` → `404`)
- Audit Log ไม่มีรหัสผ่านตัวอย่าง (`admin123`, `member123`, `librarian123`, `Test1234`), Token, CSRF, Session ID
- ค้นหาฟิลด์ `request_id`, `event_type`, `result`, `created_at` ครบ
- บันทึกเหตุการณ์ `role_change`, `setting_change`, `member_create`, `book_create`, `book_delete`, `login`, `logout`, `borrow`, `return`

### 9) Database Transaction Integrity
- ยืมสำเร็จ → `available_copies` ลดลง 1; ยืมซ้ำ/book หมด → `400`; สต็อกไม่ติดลบ
- Member ส่ง `member_id` ของคนอื่น → ระบบออกใบยืมในชื่อตัวเองเท่านั้น
- คืนสำเร็จ → สต็อกกลับมา; คืนซ้ำ → `400`; สต็อกไม่เกินจำนวนทั้งหมด
- ยืมเกินโควตา → `400`; สต็อกไม่ถูกตัด
- Member แก้จำนวนเล่มหนังสือ (`PUT /api/books/:id`) → `403`

---

## 3. การทดสอบด้วยมือ (Manual Checks)

### 3.1 ตรวจ Security Headers
```bash
curl -s -D - -o /dev/null http://localhost:5000/pages/index.html | grep -iE "content-security-policy|x-frame|x-content-type|referrer-policy|x-powered|x-request-id"
```
คาดหวัง: มี CSP / X-Frame-Options / nosniff / Referrer-Policy / X-Request-Id และ **ไม่มี** X-Powered-By

### 3.2 ตรวจ Guest โหมดอ่านอย่างเดียว
1. เปิดเบราว์เซอร์ใหม่ (ไม่ Login) ไปที่ `http://localhost:5000`
2. ดูหน้าแรกและไปที่ **สำรวจหนังสือ** ได้ + เห็นแถบ "โหมดผู้เยี่ยมชม (อ่านอย่างเดียว)"
3. คลิกรายละเอียดหนังสือ → เห็นปุ่ม "เข้าสู่ระบบเพื่อยืมหนังสือ" (ไม่มีปุ่มยืม)
4. ลองเปิด `http://localhost:5000/pages/borrow.html` โดยตรง → ถูกส่งกลับหน้า Login
5. เรียก `GET http://localhost:5000/api/borrows` โดยไม่ Login → `401`

### 3.3 ตรวจ CSRF ด้วย curl
```bash
# ขอ Token
curl -s -c cookies.txt http://localhost:5000/api/auth/csrf
# Login โดยไม่มี Token → 403 CSRF_INVALID
curl -s -o /dev/null -w "%{http_code}\n" -b cookies.txt -H "Content-Type: application/json" -d '{"username":"admin","password":"admin123"}' http://localhost:5000/api/auth/login
```

### 3.4 ตรวจบัญชีถูกล็อก / ปลดล็อก (ผ่าน UI)
1. Login ผิด 5 ครั้งกับบัญชี Member ทดสอบ → ครั้งที่ 5 ขึ้นข้อความบัญชีถูกจำกัดชั่วคราว
2. Login เป็น Admin → Dashboard มี Security Alert → ไปที่ **ความปลอดภัย**
3. ในตาราง "บัญชีที่ถูกจำกัดชั่วคราว" กด **ปลดล็อก** → Member Login ได้อีกครั้ง

### 3.5 ตรวจ CSP บนเบราว์เซอร์
เปิด DevTools → Console ขณะใช้หน้า Login / Dashboard / สำรวจหนังสือ / ความปลอดภัย ต้องไม่มีข้อความ `Refused to ... Content Security Policy`

---

## 4. ข้อจำกัดของการทดสอบ

- Test Suite รันบน HTTP (`NODE_ENV=development`) จึงยังไม่ทดสอบ `Secure` cookie, HSTS และ `upgradeInsecureRequests` ของ Production
- ไม่ได้ทดสอบ Reverse Proxy (`TRUST_PROXY`) จริง นอกเหนือจากการจำลอง `X-Forwarded-For`
- ไม่ได้ทดสอบ Brute Force ระยะยาว/หลายเครื่องพร้อมกัน (Load/Stress Test)
- ไม่ได้ทดสอบช่องโหว่ระดับเครือข่ายหรือ Third-party CDN Compromise
- Cache Rate Limit/Lockout อยู่ใน Memory/DB ของโฮสต์เดียว
