# 🛡️ BOOKORA — Security Guide

เอกสารนี้อธิบายมาตรการความปลอดภัยทั้งหมดของระบบ **BOOKORA** วิธีตั้งค่าให้ปลอดภัย การจัดการเหตุการณ์ และข้อจำกัดที่ยังต้องดูแลต่อ

> ระบบนี้พัฒนาสำหรับการเรียนการสอน/ทดสอบในห้องแล็บ ควรใช้งานผ่าน HTTPS และเปลี่ยนรหัสผ่านตัวอย่างทั้งหมดก่อนใช้งานจริง

---

## 1. ภาพรวมมาตรการป้องกัน (Defense in Depth)

| ชั้นป้องกัน | สิ่งที่ทำ | ไฟล์หลัก |
|---|---|---|
| HTTP Security Headers | Helmet: CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, COOP/CORP, ปิด `X-Powered-By`, HSTS เมื่อ production | `backend/middleware/security.js`, `backend/server.js` |
| Request Hardening | จำกัด Body JSON 100 KB / form 50 KB, ตรวจ Content-Type (JSON / multipart เท่านั้น), CORS allowlist, ตรวจ Origin | `backend/middleware/security.js`, `backend/server.js` |
| Authentication | bcrypt (cost 10), Session เก็บใน MySQL, cookie `HttpOnly` + `SameSite=Lax` + `Secure` บน HTTPS, regenerate session หลัง login, destroy session หลัง logout, ล็อกบัญชีชั่วคราวเมื่อ Login ผิดหลายครั้ง | `backend/controllers/authController.js`, `backend/config/session.js` |
| Authorization | RBAC ทุก API (`requireAuth` / `requireRole`), Member เห็นเฉพาะข้อมูลตัวเอง, กัน IDOR, ไม่เชื่อ role/user id จาก Client | `backend/middleware/auth.js`, controllers, routes |
| CSRF | Synchronizer Token ใน Session ส่งผ่าน Header `X-CSRF-Token` (64 hex, timingSafeEqual), ออกใหม่หลัง login/register/เปลี่ยนรหัสผ่าน | `backend/middleware/security.js`, `frontend/js/api.js` |
| Input Validation | Zod Schema ฝั่ง Server ทุก endpoint ที่รับข้อมูล, Sanitize ตัดแท็ก HTML/control chars, Parameterized Query (`?`) ทุก SQL, Whitelist `sort` | `backend/validators/schemas.js`, `backend/middleware/validate.js` |
| Upload Security | ตรวจชนิดไฟล์จากนามสกุล + MIME + **Magic Bytes** (JPEG/PNG/GIF/WEBP), จำกัด 2 MB, ชื่อไฟล์สุ่ม, เสิร์ฟด้วย `nosniff` + CSP sandbox | `backend/middleware/upload.js`, `backend/server.js` |
| Database | บัญชีแอป `bookora_app` มีสิทธิ์เฉพาะ DML (SELECT/INSERT/UPDATE/DELETE), Transaction + `SELECT ... FOR UPDATE` กันสต็อกติดลบ/คืนซ้ำ/ยืมเกิน | `database/create_user.sql`, `backend/services/borrowService.js` |
| Audit Log | ตาราง `audit_logs` แบบ append-only (ไม่มี API แก้/ลบ), บันทึกเหตุการณ์สำคัญ, ไม่เก็บ password/token/secret, ดูได้เฉพาะ Admin | `backend/services/auditService.js`, `backend/models/auditModel.js`, `frontend/pages/security.html` |
| Monitoring & Alert | นับเหตุการณ์เสี่ยง, Security Alert ใน Admin Dashboard, แจ้งเตือน Admin ผ่าน `notifications` type `system` (dedupe 5 นาที) | `backend/controllers/securityController.js`, `backend/controllers/dashboardController.js` |
| Error Handling | ข้อความ Error ภาษาไทยแบบกลาง ๆ, มี `requestId` ทุก Response, ไม่ส่ง Stack Trace ใน production | `backend/middleware/errorHandler.js`, `backend/utils/ApiError.js` |

---

## 2. การตั้งค่าที่ปลอดภัย

### 2.1 ตัวแปรสภาพแวดล้อม (`backend/.env`)
คัดลอกจาก `.env.example` แล้วตั้งค่า:

| ตัวแปร | ค่าแนะนำ | หมายเหตุ |
|---|---|---|
| `NODE_ENV` | `production` บนเซิร์ฟเวอร์จริง | เปิด HSTS, `upgradeInsecureRequests`, ปิดรายละเอียด Error |
| `TRUST_PROXY` | `1` เมื่ออยู่หลัง Reverse Proxy ที่เชื่อถือได้ | ถ้าเปิดเซิร์ฟเวอร์ตรง ให้เป็น `0` |
| `COOKIE_SECURE` | `true` เมื่อใช้ HTTPS | ถ้า `NODE_ENV=production` ระบบบังคับ secure cookie ให้อยู่แล้ว |
| `ALLOWED_ORIGINS` | เช่น `https://bookora.example.com` | เว้นว่าง = อนุญาตเฉพาะ `http://localhost:<PORT>` และ `http://127.0.0.1:<PORT>` |
| `SESSION_SECRET` | สุ่มอย่างน้อย 32 ตัวอักษร | สร้างด้วย `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DB_USER` / `DB_PASSWORD` | `bookora_app` + รหัสสุ่มยาว | ต้องไม่ใช่ `root` |
| `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` | `root` (เฉพาะตอน `npm run init-db`) | ไม่ถูกใช้ตอนเซิร์ฟเวอร์ทำงานปกติ |
| `LOGIN_MAX_ATTEMPTS` | `5` | จำนวนครั้งLoginผิดติดกันก่อนล็อกชั่วคราว |
| `LOGIN_LOCK_MINUTES` | `15` | ระยะเวลาล็อก (นาที) |
| `LOGIN_RATE_LIMIT` | `20` | ต่อ IP ต่อ 15 นาที (นับเฉพาะครั้งที่ล้มเหลว) |
| `REGISTER_RATE_LIMIT` | `10` | ต่อ IP ต่อชั่วโมง |
| `SEARCH_RATE_LIMIT` | `60` | ต่อ IP ต่อนาที |
| `API_RATE_LIMIT` | `300` | ต่อ IP ต่อนาที |

> Production: ตั้ง `NODE_ENV=production`, ใช้ HTTPS, ตั้ง `ALLOWED_ORIGINS` เป็นโดเมนจริง และเปลี่ยน `SESSION_SECRET`/รหัสผ่านทั้งหมด

### 2.2 บัญชีฐานข้อมูลสิทธิ์น้อยที่สุด (Least Privilege)
- ไฟล์ `database/create_user.sql` เป็นตัวอย่างการสร้างบัญชี `bookora_app` พร้อม `GRANT SELECT, INSERT, UPDATE, DELETE ON bookora_db.*`
- **ไม่มีสิทธิ์ DDL** (CREATE/ALTER/DROP) — ทดสอบแล้วว่า `DROP TABLE` ถูกปฏิเสธ (`ER_TABLEACCESS_DENIED_ERROR`)
- `npm run init-db` ใช้ `DB_ADMIN_USER` แยกต่างหาก เพื่อสร้าง/รีเซ็ตฐานข้อมูลเท่านั้น
- ถ้า MariaDB/MySQL ยังไม่มีบัญชี ให้รัน:
  ```sql
  CREATE USER 'bookora_app'@'localhost' IDENTIFIED BY 'รหัสสุ่มยาวของคุณ';
  CREATE USER 'bookora_app'@'127.0.0.1' IDENTIFIED BY 'รหัสสุ่มยาวของคุณ';
  GRANT SELECT, INSERT, UPDATE, DELETE ON bookora_db.* TO 'bookora_app'@'localhost';
  GRANT SELECT, INSERT, UPDATE, DELETE ON bookora_db.* TO 'bookora_app'@'127.0.0.1';
  FLUSH PRIVILEGES;
  ```
- หลีกเลี่ยงการใช้ `root` ใน `.env` ของแอป (เซิร์ฟเวอร์จะเตือนใน Log ถ้าตรวจพบ)

### 2.3 Session & Cookie
- Session เก็บในตาราง `sessions` ของ MySQL (`express-mysql-session`)
- Cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` เมื่อ HTTPS
- Session ID ถูกออกใหม่ทุกครั้งที่ Login / สมัครสมาชิก / เปลี่ยนรหัสผ่าน (กัน Session Fixation)
- Logout ทำลาย Session ในฐานข้อมูลทันที

### 2.4 CSRF / CORS / Origin
- ทุก Request ที่เปลี่ยนข้อมูล (`POST/PUT/PATCH/DELETE`) ต้องมี Header `X-CSRF-Token` ที่ตรงกับ Token ใน Session
- Frontend (`frontend/js/api.js`) ขอ Token จาก `GET /api/auth/csrf` หรือ `GET /api/auth/me` แล้วแนบอัตโนมัติ รองรับการออก Token ใหม่หลัง Login
- Request ที่มี Header `Origin` ต้องเป็น Origin ที่อนุญาต (Allowlist) มิฉะนั้นตอบ `403 ORIGIN_REJECTED`
- CORS อนุญาตเฉพาะ Origin ใน Allowlist และส่ง Credentials ได้เฉพาะ Origin เหล่านั้น

### 2.5 Account Lockout & Rate Limit
- Login ผิดติดกันครบ `LOGIN_MAX_ATTEMPTS` (ค่าเริ่มต้น 5) → ล็อกชั่วคราว `LOGIN_LOCK_MINUTES` (15 นาที) ตอบ `423 ACCOUNT_LOCKED`
- ล็อกอัตโนมัติเป็นเวลา ไม่ถาวร — Admin ปลดล็อกได้ทันทีจากหน้า **ความปลอดภัย**
- Rate Limit แยกตามประเภท: Login / Register / Search / API ทั่วไป ตอบ `429` พร้อมข้อความภาษาไทย

---

## 3. สิทธิ์การเข้าถึง (RBAC)

| ทรัพยากร / API | Guest | Member | Librarian | Admin |
|---|---|---|---|---|
| หน้าแรก / สำรวจหนังสือ / รายละเอียดหนังสือ | ✅ ดูอย่างเดียว | ✅ | ✅ | ✅ |
| ยืม / คืน / ประวัติ | ❌ | ✅ เฉพาะของตน | ✅ | ✅ |
| จัดการหนังสือ / สมาชิก | ❌ | ❌ | ✅ | ✅ |
| Dashboard stats | ❌ | ❌ | ✅ (ไม่เห็นข้อมูลความปลอดภัย) | ✅ |
| ตั้งค่าระบบ (`/api/settings` PUT) | ❌ | ❌ | ❌ | ✅ |
| เปลี่ยน Role / ระงับบัญชี (`PATCH /api/members/:id/role|status`) | ❌ | ❌ | ❌ | ✅ |
| Security Audit (`/api/security/*`, หน้า `security.html`) | ❌ | ❌ | ❌ | ✅ |

- Guest (ไม่สมัครสมาชิก) เปิดดูหน้าแรกและหน้าสำรวจหนังสือได้ **แบบอ่านอย่างเดียว** — ไม่มีปุ่มยืมหนังสือ ต้องเข้าสู่ระบบก่อนจึงยืมได้
- Role และ User ID ถูกอ่านจาก Session ฝั่ง Server เท่านั้น — ข้อมูล `role`, `status`, `max_books` ที่ Client ส่งมาใน Profile/Register ถูกตัดทิ้งหรือบังคับค่า

---

## 4. Input Validation & Upload

- ทุก Endpoint ที่รับข้อมูลใช้ **Zod** ตรวจชนิด/ความยาว/รูปแบบ และตอบ `400` พร้อม `errors` รายช่อง
- ข้อความที่บันทึกผ่าน `clean()` เพื่อตัดแท็ก HTML และ Control Characters (XSS)
- ฝั่ง Frontend แสดงผลผ่าน `UI.escapeHtml()` ทุกจุด
- SQL ใช้ Prepared Statements (`?`) ทุกคำสั่ง — ไม่ต่อสตริงจากผู้ใช้
- Upload ปกหนังสือ:
  1. ตรวจ extension + MIME type (`jpg/jpeg/png/webp/gif`)
  2. ตรวจ **Magic Bytes** ของไฟล์จริงหลัง Multer รับไฟล์ (JPEG `FF D8 FF`, PNG `89 50 4E 47`, GIF `GIF87a/89a`, WEBP `RIFF....WEBP`)
  3. จำกัดขนาด ≤ 2 MB, เปลี่ยนชื่อไฟล์สุ่ม 8 bytes, เก็บใน `backend/uploads/covers/`
  4. ถ้าตรวจไม่ผ่าน ระบบลบไฟล์ทิ้งและบันทึก Audit Log
  5. เสิร์ฟไฟล์ด้วย `X-Content-Type-Options: nosniff` และ `Content-Security-Policy: default-src 'none'; sandbox`

---

## 5. Audit Log

ตาราง `audit_logs` เก็บเหตุการณ์ต่อไปนี้:

- **Authentication:** `login` (success/failure), `logout`, `register`, `suspicious_login` (ล็อกบัญชี/Login ผิดปกติ), `abnormal_login` (Login จาก IP ใหม่), `password_change`
- **Authorization:** `access_denied`, `idor_attempt`
- **Security errors:** `csrf_failed`, `origin_rejected`, `rate_limit_exceeded`, `invalid_request`, `invalid_content_type`, `security_error`
- **Data changes:** `book_create/update/delete`, `member_create/update/delete`, `role_change`, `account_status_change`, `unlock_account`, `borrow`, `return`, `setting_change`, `profile_update`, `file_upload`

ฟิลด์ที่บันทึก: `request_id`, `user_id`, `username`, `role`, `event_type`, `result` (`success|failure`), `severity` (`info|low|medium|high|critical`), `ip_address`, `method`, `path`, `status_code`, `details` (JSON), `created_at`

**กฎสำคัญ**
- ไม่บันทึก Password, Token, Session ID, Secret หรือข้อมูลบัตรใด ๆ — `auditService.sanitizeDetails()` ตัดคีย์ที่ชื่อขึ้นต้นด้วย `password`, `token`, `secret`, `authorization`, `cookie` และตัดข้อความยาว
- ไม่มี API สำหรับแก้ไข/ลบ Audit Log (append-only)
- ดูได้เฉพาะ Admin ที่ `GET /api/security/logs` หรือหน้า **ความปลอดภัย** (`/pages/security.html`)

### วิธีดู Audit Log
1. เข้าสู่ระบบด้วยบัญชี Admin → เมนู **ความปลอดภัย**
2. ดูภาพรวม, Security Alert, บัญชีที่ถูกจำกัดชั่วคราว และตาราง Audit Log
3. กรองตาม Event / ผลลัพธ์ / ระดับความเสี่ยง หรือค้นหาชื่อผู้ใช้, IP, Request ID, Path
4. กด **ดู** เพื่อเปิดรายละเอียด JSON

---

## 6. Monitoring & Security Alert

- **Admin Dashboard** แสดงกล่อง Security Alert เมื่อมีเหตุการณ์เสี่ยงสูง/วิกฤตหรือบัญชีถูกจำกัดชั่วคราว
- **หน้า ความปลอดภัย** แสดงภาพรวม 24 ชั่วโมง: Login ล้มเหลว, Login ผิดปกติ, เหตุการณ์เสี่ยงสูง/วิกฤต, การเข้าถึงโดยไม่มีสิทธิ์, จำนวนครั้งที่ถูก Rate Limit
- ระดับความเสี่ยง: `critical`, `high`, `medium`, `low`, `info`
- เมื่อเกิดเหตุการณ์สำคัญ ระบบสร้าง Notification ถึง Admin ทุกคน (ประเภท `system`, หัวข้อ "แจ้งเตือนความปลอดภัย") โดยจำกัดการซ้ำ 5 นาที
- เหตุการณ์ที่ตรวจพบ: Login ล้มเหลวหลายครั้ง/ล็อกบัญชี, Login จาก IP ใหม่, Request ผิดรูปแบบ, เรียก API โดยไม่มีสิทธิ์, CSRF/Origin ถูกปฏิเสธ, Rate Limit, IDOR

---

## 7. การรับมือเหตุการณ์ (Incident Response)

1. **ตรวจสอบ:** เปิดหน้า **ความปลอดภัย** → ดู Security Alert และกรอง `event_type` = `suspicious_login`, `idor_attempt`, `access_denied`, `rate_limit_exceeded`
2. **ปลดล็อกบัญชี:** ตาราง "บัญชีที่ถูกจำกัดชั่วคราว" → กด **ปลดล็อก** (หรือ `POST /api/security/unlock { user_id }`)
3. **ระงับบัญชีที่น่าสงสัย:** กด **ระงับบัญชี** (หรือ `PATCH /api/security/accounts/:id/status { status: "suspended" }`) — ผู้ใช้ถูกตัด Session ทันทีในคำขอถัดไป
4. **เปลี่ยนรหัสผ่าน:** หากสงสัยว่ารหัสผ่าน Admin รั่วไหล ให้เปลี่ยนทันทีและเปลี่ยน `SESSION_SECRET` แล้ว restart เซิร์ฟเวอร์ (ทำให้ Session เดิมทั้งหมดใช้ไม่ได้)
5. **ตรวจสอบย้อนหลัง:** ค้นหา Audit Log ตาม IP / Request ID / ช่วงเวลา และตรวจตาราง `borrow_transactions`, `books`, `users`
6. **กู้คืนข้อมูล:** หากข้อมูลเสียหาย ให้ restore จาก Backup (หัวข้อถัดไป)

> ไม่มีการล็อกบัญชีถาวรจากเหตุการณ์ครั้งเดียว — มาตรการอัตโนมัติเป็นแบบชั่วคราวและ Admin ตรวจสอบ/ตัดสินใจเอง

---

## 8. Backup & Restore ฐานข้อมูล

### Backup (mysqldump)
```bash
mysqldump -u root -p --single-transaction --routines --triggers bookora_db > backup_bookora_YYYYMMDD.sql
```
- เก็บไฟล์ Backup นอกโฟลเดอร์โปรเจกต์ และ **ห้ามอัปโหลดขึ้น GitHub** (มีข้อมูลผู้ใช้/แฮชรหัสผ่าน)
- แนะนำ Backup อัตโนมัติทุกวัน และทดสอบ Restore อย่างน้อยเดือนละครั้ง

### Restore
```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS bookora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p bookora_db < backup_bookora_YYYYMMDD.sql
```
หรือใช้ `npm run init-db` เพื่อสร้างข้อมูลตัวอย่างใหม่ (ลบข้อมูลเดิมทั้งหมด)

### Backup ไฟล์รูปปก
สำรองโฟลเดอร์ `backend/uploads/covers/` ควบคู่กับฐานข้อมูล

---

## 9. ข้อจำกัดและสิ่งที่ควรทำต่อใน Production

- [ ] ยังไม่ได้ทดสอบกับ HTTPS จริง (HSTS / `upgradeInsecureRequests` / `Secure` cookie จะทำงานเมื่อ `NODE_ENV=production` + HTTPS)
- [ ] ยังไม่ได้ทดสอบ Load Test / Penetration Test โดยเครื่องมือภายนอก
- [ ] Rate Limit และ Lockout เก็บสถานะใน Memory/DB ฝั่งเดียว — หากขยายหลาย Instance ควรใช้ Redis/Rate-limit store กลาง
- [ ] Google Fonts / CDN (jsDelivr, cdnjs) ต้องต่ออินเทอร์เน็ต — หากต้องการออฟไลน์ ให้ดาวน์โหลดไฟล์มาเสิร์ฟเองและปรับ CSP
- [ ] ควรเพิ่ม Log Rotation / Monitoring ภายนอก (เช่น Uptime, Alert ไปยังอีเมล/LINE) ในระบบจริง
- [ ] ควรตั้งค่า HTTPS, Firewall, เปลี่ยนรหัสผ่านบัญชีทดลองทั้งหมด และจำกัดสิทธิ์ไฟล์ `.env` ก่อนใช้งานจริง

---

## 10. การรายงานช่องโหว่

หากพบช่องโหว่ ให้แจ้งอาจารย์ผู้ดูแล/เจ้าของโปรเจกต์โดยตรงผ่านช่องทางที่กำหนด **ห้ามทดสอบกับระบบ Production หรือข้อมูลผู้อื่น** และให้ทดสอบเฉพาะในเครื่อง Local/Test Environment ของตนเองพร้อมรายละเอียดขั้นตอนการทำซ้ำ (Steps to Reproduce)
