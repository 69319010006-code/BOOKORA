# ✅ BOOKORA — Security Checklist (ข้อ 17 Cybersecurity & Defense)

ใช้ตรวจสอบความครบถ้วนของมาตรการความปลอดภัย ก่อนส่งงาน/ก่อนขึ้น Production

> สถานะ: `[x]` = ดำเนินการและทดสอบแล้ว, `[ ]` = ยังต้องทำต่อใน Production

---

## 1. Security Middleware & Hardening
- [x] ใช้ Helmet ตั้ง Security Headers (`backend/middleware/security.js`)
- [x] ปิด `X-Powered-By`
- [x] ตั้ง Content Security Policy (ห้าม inline event handler, อนุญาตเฉพาะ CDN ที่จำเป็น)
- [x] จำกัดขนาด Request Body (JSON 100 KB, form 50 KB)
- [x] ตรวจ Content-Type ของ Request (JSON / multipart เท่านั้น)
- [x] CORS แบบ Allowlist
- [x] Error Handling ปลอดภัย ไม่ส่ง Stack Trace ใน production
- [x] `Cache-Control: no-store` สำหรับ `/api`

## 2. Authentication
- [x] Password Hash ด้วย bcrypt (`bcryptjs`, cost 10)
- [x] Session เก็บใน MySQL (`express-mysql-session`)
- [x] Cookie `HttpOnly`, `SameSite=Lax`, `Secure` เมื่อ HTTPS
- [x] Regenerate Session หลัง Login/สมัครสมาชิก/เปลี่ยนรหัสผ่าน
- [x] Destroy Session หลัง Logout
- [x] Rate Limit Login
- [x] จำกัด Login Attempts + ล็อกบัญชีชั่วคราว (423)
- [x] แจ้งเตือน Admin เมื่อ Login ผิดปกติ / IP ใหม่
- [x] ไม่มี Plain Text Password ในฐานข้อมูลหรือ Source Code

## 3. Authorization
- [x] RBAC ทุก API (`requireRole`)
- [x] Member เห็นเฉพาะข้อมูลของตนเอง
- [x] กัน IDOR (ตรวจ Ownership ก่อนเข้าถึง/แก้ไข/คืน) + บันทึก `idor_attempt`
- [x] ไม่เชื่อ Role / User ID จาก Frontend (Mass Assignment Protection)
- [x] Admin เท่านั้น: Settings, Role Change, Account Status, Security Audit

## 4. Input Validation & Secure Data Handling
- [x] Schema Validation ฝั่ง Server ด้วย Zod ทุก Endpoint
- [x] Parameterized Query (`?`) ทุกคำสั่ง SQL
- [x] Sanitize Input (ตัดแท็ก HTML / Control Char) + Output Encode (`escapeHtml`)
- [x] ตรวจ Path/ชื่อไฟล์ (multer filename สุ่ม, ห้าม dotfiles, serve uploads แบบปลอดภัย)
- [x] จำกัดชนิด/ขนาด Upload + ตรวจ Magic Bytes
- [x] ไม่ execute ข้อมูลจากผู้ใช้ (ไม่ใช้ `eval`/`child_process` กับ input)

## 5. CSRF & API Security
- [x] CSRF Protection (Synchronizer Token + Header `X-CSRF-Token`)
- [x] SameSite Cookie + ตรวจ Origin (Origin Guard)
- [x] ไม่แก้ไขข้อมูลผ่าน GET
- [x] Rate Limit: Login / Register / Search / API
- [x] กัน User Enumeration (ข้อความ Login ผิดแบบกลาง ๆ)
- [x] ไม่ส่งข้อมูลเกินจำเป็น (ไม่ส่ง password hash, ไม่ส่งข้อมูล Security ให้ Librarian)

## 6. Database Security
- [x] MySQL User สิทธิ์น้อยที่สุด (`bookora_app` — DML เท่านั้น, ไม่ใช้ root)
- [x] Prepared Statements
- [x] Transaction + `SELECT ... FOR UPDATE` (กันยืมเกิน/คืนซ้ำ/สต็อกติดลบ)
- [x] ป้องกันการแก้ยอดหนังสือโดยไม่ได้รับอนุญาต
- [x] เอกสาร Backup & Restore (`SECURITY.md` หัวข้อ 8)

## 7. Audit Log
- [x] ตาราง `audit_logs` (timestamp, user_id, event_type, result, request_id, IP)
- [x] บันทึก: login success/fail, logout, API denied, role change, book CRUD, borrow/return, member edits, settings changes, security errors
- [x] ไม่เก็บ Password / Token / Secret ใน Audit Log
- [x] Admin เท่านั้นที่ดูได้ (`GET /api/security/logs`, หน้า `security.html`)
- [x] ไม่มี API แก้ไข/ลบ Audit Log
- [x] หน้า Security Audit แสดงตาราง + ตัวกรอง + รายละเอียด

## 8. Security Monitoring
- [x] ตรวจ Login ล้มเหลวจำนวนมาก / บัญชีถูกล็อก
- [x] ตรวจ Malformed Requests / Validation ล้มเหลว
- [x] ตรวจ Unauthorized API / Access Denied
- [x] ตรวจ Repeated Requests (Rate Limit)
- [x] ตรวจ IDOR Attempts
- [x] Security Alert บน Admin Dashboard
- [x] ระดับความเสี่ยง `critical/high/medium/low/info`
- [x] แจ้งเตือนเหตุการณ์สำคัญถึง Admin (Notification `system`)

## 9. Response & Incident Handling
- [x] จำกัด Request ผิดปกติ (429, 413, 415)
- [x] HTTP Status เหมาะสม (400/401/403/404/409/413/415/423/429)
- [x] ไม่ล็อกบัญชีถาวรจากเหตุการณ์ครั้งเดียว (ล็อกชั่วคราว + ปลดอัตโนมัติ/โดย Admin)
- [x] Admin ปลดล็อก/ระงับ/เปิดใช้งานบัญชีได้
- [x] ไม่กระทบผู้ใช้ปกติ (Rate Limit แยกประเภท, skipSuccessfulRequests สำหรับ Login)
- [x] Guest ดูเว็บได้โดยไม่ต้องสมัครสมาชิก (อ่านอย่างเดียว)

## 10. Security Testing
- [x] Security Test Suite (`backend/tests/security.test.js`, `npm run test:security`)
- [x] ครอบคลุม Auth, AuthZ, Session, Input Validation, SQLi, XSS, CSRF, Rate Limit, IDOR, File Upload, Transaction Integrity
- [x] ทดสอบเฉพาะ Local/Test Environment (Test Server แยกพอร์ต 5600)
- [x] `npm audit --omit=dev` = 0 vulnerabilities (Production Dependencies)

## 11. Documentation
- [x] `SECURITY.md`
- [x] `SECURITY_TESTING.md`
- [x] `SECURITY_CHECKLIST.md`
- [x] `.env.example` ครบทุกตัวแปร + ไม่อัปโหลด `.env` จริงขึ้น GitHub
- [x] หน้า Login ไม่แสดงรหัสผ่านบัญชีทดลองแล้ว

## ก่อนใช้งานจริง (Production)
- [ ] ตั้ง `NODE_ENV=production`, HTTPS, `COOKIE_SECURE=true`
- [ ] ตั้ง `ALLOWED_ORIGINS` เป็นโดเมนจริง
- [ ] เปลี่ยนรหัสผ่านบัญชีทดลองทั้งหมด + `SESSION_SECRET` ใหม่
- [ ] ตั้งค่า Backup อัตโนมัติและทดสอบ Restore
- [ ] ตรวจว่า `.env`, `node_modules`, ไฟล์ใน `uploads/covers` ไม่ถูก commit
