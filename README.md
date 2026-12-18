# 📚 BOOKORA — Your Next Chapter Starts Here.

**BOOKORA** คือ Web Application ระบบยืม-คืนหนังสือห้องสมุดแบบ Full Stack ที่ใช้งานได้จริง พัฒนาด้วย **Node.js + Express.js + MySQL (mysql2)** และ Frontend แบบ **HTML5 / CSS3 / Vanilla JavaScript** ดีไซน์แนว **Modern Editorial Library** ที่ไม่เหมือน Admin Dashboard ทั่วไป

ทุกข้อมูลถูกอ่านและบันทึกกับฐานข้อมูล **MySQL จริงทั้งหมด** ไม่มี Mock Data และไม่ใช้ LocalStorage เก็บข้อมูลหลัก

---

## ✨ ฟีเจอร์ของระบบ

### 🏠 หน้าแรก (Home) — ดีไซน์เฉพาะตัว
- Header พร้อมโลโก้ BOOKORA และเมนูตามบทบาทผู้ใช้ (ไม่มี Sidebar แบบเดิม)
- Greeting พร้อมชื่อผู้ใช้ + Search Bar ขนาดใหญ่
- Hero Section แนะนำหนังสือที่น่าสนใจ (เลือกจากหนังสือที่มียอดยืมสูงสุดและยังมีเล่มว่าง)
- Book Cover Grid ที่สวยงาม (รองรับรูปปกที่อัปโหลด หรือสร้างปกอัตโนมัติจากชื่อเรื่อง)
- การ์ดหนังสือยอดนิยม (จัดอันดับจากจำนวนครั้งที่ถูกยืมจริง) และหนังสือมาใหม่
- **My Reading Activity** ของสมาชิก: รายการที่กำลังยืม วันกำหนดคืน โควตาการยืม
- แจ้งเตือนหนังสือใกล้ถึงกำหนดคืน / เกินกำหนดคืน บนหน้าแรก
- หมวดหมู่หนังสือตามระบบทศนิยมดิวอี้ (DDC) 10 หมวด

### 🌗 ธีม Light / Dark Mode
- ปุ่มสลับธีมรูป **Sun / Moon** อยู่ใน Header ทุกหน้า (หน้า Login / Register มีปุ่มลอยมุมขวาบน)
- Light Mode ใช้พื้น Warm Ivory / ขาว, Dark Mode ใช้พื้น Dark Charcoal ที่ออกแบบมาให้อ่านสบายตา
- เปลี่ยนสีทั้งระบบด้วย CSS Variables (`data-theme="dark"`) ครอบ Header, การ์ด, ตาราง, ฟอร์ม, Modal, Dropdown, SweetAlert2 และกราฟ Dashboard
- เปลี่ยนธีมได้ทันทีไม่ต้อง Reload พร้อม Animation แบบ Smooth (รองรับ `prefers-reduced-motion`)
- บันทึกธีมที่เลือกไว้ใน `localStorage` (คีย์ `bookora_theme`) — เปิดใหม่ใช้ธีมเดิมอัตโนมัติ, ค่าเริ่มต้นคือ Light Mode
- รองรับทุกหน้าและทุกบทบาท (Admin / Librarian / Member / Guest) รวมถึง Desktop / Tablet / Mobile และไม่กระทบข้อมูล MySQL หรือระบบ Login

### 📖 Catalog — สำรวจหนังสือ
- แสดงปกหนังสือแบบ Grid View และ List View (สลับได้)
- ค้นหาชื่อหนังสือ / ผู้แต่ง / ISBN / สำนักพิมพ์
- กรองหมวดหมู่ และกรองสถานะ (พร้อมให้ยืม / ถูกยืมครบ)
- เรียงลำดับ: มาใหม่ล่าสุด, ยอดนิยม, ชื่อเรื่อง ก-ฮ, เหลือเล่มมากที่สุด
- Pagination + แสดงจำนวนเล่มคงเหลือจริง
- คลิกหนังสือเพื่อดูรายละเอียด: ปก ชื่อ ผู้แต่ง สำนักพิมพ์ ISBN หมวดหมู่ DDC ชั้นจัดเก็บ คำอธิบาย และจำนวนเล่มพร้อมยืม

### 📕 ระบบยืมหนังสือ (Borrow)
- เลือกสมาชิก (เจ้าหน้าที่) หรือยืมในชื่อตัวเอง (สมาชิก)
- ค้นหาหนังสือและเลือกจำนวนเล่มที่ต้องการยืมได้หลายรายการในใบยืมเดียว
- บันทึกวันที่ยืมและ **กำหนดวันคืนอัตโนมัติ** ตามจำนวนวันยืมในระบบ
- สร้าง **รหัสรายการยืม** รูปแบบ `BR-YYYYMMDD-XXXX`
- อัปเดตจำนวนหนังสือคงเหลือทันที และ **พิมพ์ใบยืมหนังสือ** ได้
- Validation: ห้ามยืมหนังสือที่ไม่มีเล่มเหลือ, ห้ามยืมเกินจำนวนที่มี, ห้ามสมาชิกที่ถูกระงับสิทธิ์, ห้ามยืมซ้ำเรื่องเดิมที่ยังไม่คืน, ห้ามเกินโควตาการยืม, ป้องกันการยืมพร้อมกันจนจำนวนติดลบด้วย **Database Transaction + SELECT ... FOR UPDATE**

### 📗 ระบบคืนหนังสือ (Return)
- ค้นหาจากรหัสใบยืม / ชื่อสมาชิก / ชื่อหนังสือ
- แสดงวันที่ยืม วันกำหนดคืน สถานะเกินกำหนด และค่าปรับประมาณการ
- บันทึกวันที่คืนจริง อัปเดตจำนวนหนังสือ เปลี่ยนสถานะเป็นคืนแล้ว
- **คำนวณค่าปรับอัตโนมัติ** = จำนวนวันเกินกำหนด × อัตราค่าปรับต่อวัน (บันทึกลงตาราง `fines`)
- ป้องกันการคืนซ้ำ
- **พิมพ์ใบคืนหนังสือ** ได้
- Admin ตั้งค่าอัตราค่าปรับ จำนวนวันยืม วันแจ้งเตือนล่วงหน้า และโควตายืมเริ่มต้นได้จากหน้านี้

### 🕘 ประวัติการยืม-คืน (History)
- ค้นหาและกรองสถานะ (ยังไม่คืน / กำลังยืม / เกินกำหนด / คืนแล้ว)
- ดูรายละเอียดแต่ละใบยืม (รายการหนังสือ วันที่ ค่าปรับ) และพิมพ์ใบคืนได้
- สมาชิกเห็นเฉพาะประวัติของตนเอง (บังคับที่ฝั่ง Server)

### 👤 สมาชิก / โปรไฟล์
- สมัครสมาชิกด้วยตัวเอง, Login, Logout
- Profile: แก้ไขข้อมูลส่วนตัว, เปลี่ยนรหัสผ่าน
- แสดงรหัสสมาชิก ชื่อ-นามสกุล อีเมล เบอร์โทร ห้องเรียน โควตาการยืม
- หนังสือที่กำลังยืม วันกำหนดคืน และคืนหนังสือของตนเองได้
- รายการแจ้งเตือนทั้งหมด + ทำเครื่องหมายอ่านแล้ว / อ่านทั้งหมด

### 🔔 ระบบแจ้งเตือน (Notifications)
- หนังสือใกล้ถึงกำหนดคืน (ล่วงหน้าตามค่าตั้ง `due_soon_days`)
- หนังสือเกินกำหนดคืน
- ยืมหนังสือสำเร็จ / คืนหนังสือสำเร็จ
- แสดงบน Header (จุดแจ้งเตือน), หน้าแรก (My Reading Activity) และหน้า Profile
- สร้างอัตโนมัติจากข้อมูลจริงในฐานข้อมูล (ไม่สร้างซ้ำสำหรับใบยืมเดิม)

### 🛠️ จัดการหนังสือ (Books CRUD) — Admin / Librarian
- Fields: ISBN, ชื่อเรื่อง, ผู้แต่ง, สำนักพิมพ์, หมวดหมู่ DDC, คำอธิบาย, รูปปก, จำนวนทั้งหมด, จำนวนคงเหลือ, ตำแหน่งชั้น, วันที่สร้าง
- อัปโหลดรูปปก ตรวจชนิดไฟล์ (JPG/PNG/WEBP/GIF) และขนาดไม่เกิน 2 MB
- ป้องกันการลบหนังสือที่ยังมีรายการยืมค้างอยู่
- ค้นหา กรองหมวดหมู่/สถานะ และแบ่งหน้า

### 👥 จัดการสมาชิก (Members CRUD) — Admin / Librarian
- เพิ่ม / แก้ไข / ลบ / ค้นหา / กรองสถานะ
- ระงับสิทธิ์การยืม (suspended) และกำหนดโควตาการยืมรายคน
- ตั้งรหัสผ่านใหม่ให้สมาชิกได้
- ป้องกันการลบสมาชิกที่ยังมีหนังสือค้างยืม

### 📊 Admin Dashboard — Admin / Librarian
- จำนวนหนังสือทั้งหมด / พร้อมให้ยืม / กำลังถูกยืม / จำนวนสมาชิก / ใบยืมเกินกำหนดคืน
- กราฟสถิติการยืมรายเดือน 6 เดือนล่าสุด (Chart.js) และกราฟสัดส่วนหนังสือตามหมวดหมู่ DDC
- รายการยืม-คืนล่าสุด และรายการหนังสือเกินกำหนดคืน
- ข้อมูลทั้งหมดดึงจาก MySQL จริง

### 🔐 บทบาทผู้ใช้ (Role-Based Access Control)

| บทบาท | สิทธิ์การใช้งาน |
|-------|-----------------|
| **Guest (ไม่สมัครสมาชิก)** | เข้าดูหน้าแรกและสำรวจหนังสือได้แบบ **อ่านอย่างเดียว** — ดูรายละเอียดหนังสือได้ แต่ยืมหนังสือไม่ได้จนกว่าจะเข้าสู่ระบบ |
| **Admin** | จัดการทุกอย่างในระบบ รวมถึงตั้งค่าระบบ ค่าปรับ/วันยืม/โควตา และ Security Audit |
| **Librarian** | จัดการหนังสือ สมาชิก ยืม คืน ประวัติ และดูแดชบอร์ด (แก้ไขการตั้งค่า/เปลี่ยน Role/ดู Security Audit ไม่ได้) |
| **Member** | ค้นหา/ดูรายละเอียดหนังสือ, ยืมหนังสือในชื่อตนเอง, ดูประวัติของตนเอง, จัดการโปรไฟล์ |

### 🛡️ ความปลอดภัย (Cybersecurity & Defense)
- **Security Headers:** Helmet + CSP + ปิด `X-Powered-By` + จำกัด Body + ตรวจ Content-Type + CORS Allowlist
- **Authentication:** bcrypt, Session ใน MySQL, Cookie `HttpOnly`/`SameSite`/`Secure` บน HTTPS, Regenerate Session หลัง Login, ล็อกบัญชีชั่วคราวเมื่อ Login ผิด 5 ครั้ง
- **CSRF & Origin Protection:** Synchronizer Token (`X-CSRF-Token`) ทุก Request ที่เปลี่ยนข้อมูล + ตรวจ Origin
- **RBAC & IDOR Protection:** บังคับสิทธิ์ทุก API ฝั่ง Server, Member เห็นเฉพาะข้อมูลตัวเอง, กัน Mass Assignment
- **Input Validation:** Zod Schema ทุก Endpoint, Prepared Statements, Sanitize XSS
- **Upload Security:** ตรวจชนิดไฟล์ + ขนาด ≤ 2 MB + Magic Bytes + ชื่อไฟล์สุ่ม
- **Database Least Privilege:** บัญชี `bookora_app` สิทธิ์เฉพาะ DML (ไม่ใช้ root) + Transaction กันสต็อกติดลบ/คืนซ้ำ/ยืมเกิน
- **Audit Log:** ตาราง `audit_logs` (append-only) ดูได้เฉพาะ Admin ที่หน้า **ความปลอดภัย** (`security.html`)
- **Security Monitor & Alert:** แจ้งเตือนบน Admin Dashboard + Notification ถึง Admin + ปลดล็อก/ระงับบัญชีโดย Admin
- **Security Test Suite:** `npm run test:security` (51 รายการ)
- เอกสาร: [SECURITY.md](SECURITY.md) · [SECURITY_TESTING.md](SECURITY_TESTING.md) · [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md)

---

## 🧰 เทคโนโลยีที่ใช้

- **Backend:** Node.js, Express.js 4, mysql2 (Prepared Statements + Connection Pool), express-session + express-mysql-session (เก็บ Session ใน MySQL), bcryptjs, multer, dotenv, helmet, cors, express-rate-limit, zod
- **Database:** MySQL 8.x หรือ MariaDB 10.4+ (XAMPP)
- **Frontend:** HTML5, CSS3 (Custom Design System), Vanilla JavaScript, Fetch API, Font Awesome 6, SweetAlert2, Chart.js 4, Google Fonts (Prompt + Inter)
- **Dev Tools:** nodemon

> หมายเหตุ: ใช้ `bcryptjs` ซึ่งเป็น bcrypt เวอร์ชัน JavaScript แท้ (ผลลัพธ์ hash รูปแบบ `$2a$` เหมือน bcrypt) เพื่อให้ติดตั้งบน Windows 11 ได้โดยไม่ต้องใช้ Build Tools

---

## 📁 โครงสร้างโปรเจกต์

```
library-system/
├── backend/
│   ├── config/
│   │   ├── db.js                  # Connection pool ของ MySQL (mysql2)
│   │   └── session.js             # Session middleware เก็บในตาราง sessions
│   ├── controllers/
│   │   ├── authController.js      # login / register / logout / me / profile / password
│   │   ├── homeController.js      # ข้อมูลหน้าแรก (featured / popular / new / activity)
│   │   ├── bookController.js      # CRUD หนังสือ + อัปโหลดปก
│   │   ├── categoryController.js  # หมวดหมู่ DDC พร้อมจำนวนหนังสือ
│   │   ├── memberController.js    # CRUD สมาชิก + ระงับสิทธิ์ + โควตา
│   │   ├── borrowController.js    # รายการยืม / ยืม / คืน
│   │   ├── dashboardController.js # สถิติแดชบอร์ด
│   │   ├── notificationController.js # การแจ้งเตือน
│   │   └── settingController.js   # ตั้งค่าระบบ
│   ├── middleware/
│   │   ├── auth.js                # requireAuth / requireRole / optionalAuth
│   │   ├── upload.js              # multer อัปโหลดรูปปก (ตรวจ MIME + ขนาด ≤ 2MB)
│   │   └── errorHandler.js        # 404 + Error handler กลาง
│   ├── models/
│   │   ├── userModel.js
│   │   ├── bookModel.js
│   │   ├── categoryModel.js
│   │   ├── borrowModel.js
│   │   ├── notificationModel.js
│   │   └── settingModel.js
│   ├── routes/
│   │   ├── index.js
│   │   ├── authRoutes.js
│   │   ├── homeRoutes.js
│   │   ├── bookRoutes.js
│   │   ├── categoryRoutes.js
│   │   ├── memberRoutes.js
│   │   ├── borrowRoutes.js
│   │   ├── dashboardRoutes.js
│   │   ├── notificationRoutes.js
│   │   └── settingRoutes.js
│   ├── services/
│   │   ├── borrowService.js       # Transaction การยืม/คืน + ค่าปรับ + กันยืมเกิน/คืนซ้ำ
│   │   └── notificationService.js # สร้างแจ้งเตือนใกล้ครบกำหนด/เกินกำหนดอัตโนมัติ
│   ├── utils/
│   │   ├── ApiError.js
│   │   └── helpers.js
│   ├── scripts/
│   │   └── initDb.js              # npm run init-db (สร้าง DB + schema + seed)
│   ├── uploads/
│   │   └── covers/                # เก็บไฟล์รูปปกที่อัปโหลด (ไม่ขึ้น GitHub)
│   ├── .env.example               # ตัวอย่างค่าตั้งสภาพแวดล้อม (คัดลอกเป็น .env)
│   ├── package.json
│   └── server.js                  # Entry point (REST API + เสิร์ฟ Frontend)
│
├── frontend/
│   ├── pages/
│   │   ├── index.html             # หน้าแรก BOOKORA + My Reading Activity
│   │   ├── catalog.html           # สำรวจหนังสือ (Grid/List + รายละเอียด)
│   │   ├── login.html
│   │   ├── register.html
│   │   ├── dashboard.html         # แดชบอร์ด (Admin/Librarian)
│   │   ├── books.html             # จัดการหนังสือ
│   │   ├── members.html           # จัดการสมาชิก
│   │   ├── borrow.html            # ยืมหนังสือ
│   │   ├── returns.html           # คืนหนังสือ + ตั้งค่าค่าปรับ
│   │   ├── history.html           # ประวัติการยืม-คืน
│   │   └── profile.html           # โปรไฟล์ + การแจ้งเตือน
│   ├── css/
│   │   └── main.css               # Design System ธีม Modern Editorial Library
│   ├── js/
│   │   ├── api.js                 # Fetch wrapper (แนบ Session Cookie)
│   │   ├── ui.js                  # Header/Nav, สิทธิ์การเข้าถึง, Helper, พิมพ์ใบยืม/ใบคืน
│   │   ├── theme.js               # ระบบ Light / Dark Mode (CSS Variables + localStorage)
│   │   ├── auth.js
│   │   ├── home.js
│   │   ├── catalog.js
│   │   ├── dashboard.js
│   │   ├── books.js
│   │   ├── members.js
│   │   ├── borrow.js
│   │   ├── returns.js
│   │   ├── history.js
│   │   └── profile.js
│   └── assets/
│       └── favicon.svg
│
├── database/
│   ├── library.sql                # สร้างฐานข้อมูล bookora_db + ตารางทั้งหมด (Schema)
│   └── seed.sql                   # ข้อมูลตัวอย่างสำหรับทดสอบ
│
├── .gitignore
├── LICENSE
└── README.md
```

---

## 🔐 บัญชีทดลอง (Demo Accounts)

| บทบาท | ชื่อผู้ใช้ | รหัสผ่าน | หมายเหตุ |
|-------|-----------|----------|----------|
| **Admin** | `admin` | `admin123` | จัดการทุกอย่าง + ตั้งค่าระบบ |
| **Librarian** | `librarian` | `librarian123` | จัดการหนังสือ สมาชิก ยืม คืน ประวัติ |
| **Member** | `M001` … `M008` | `member123` | สมาชิกตัวอย่าง 8 คน (ดูหนังสือ/ยืม/ประวัติของตนเอง) |

> รหัสผ่านทุกบัญชีถูกเก็บเป็น bcrypt hash (cost 10) ในฐานข้อมูล — ไม่มีรหัสผ่านเขียนไว้ใน Source Code ของระบบ (รหัสผ่านตัวอย่างอยู่ใน `seed.sql` สำหรับบัญชีทดลองเท่านั้น) และหน้า Login ไม่แสดงรหัสผ่านตัวอย่างแล้ว
>
> **Guest:** ไม่ต้องสมัครสมาชิกก็เปิดดูหน้าแรกและสำรวจหนังสือได้ (อ่านอย่างเดียว) — ต้องเข้าสู่ระบบจึงจะยืมหนังสือได้

---

## 🚀 วิธีติดตั้งและเปิดใช้งาน (Windows 11)

### สิ่งที่ต้องมีก่อนเริ่ม
1. **Node.js LTS v18 ขึ้นไป** (แนะนำ v20+) — ดาวน์โหลดจาก <https://nodejs.org>
2. **MySQL 8.x หรือ MariaDB 10.4+** เช่น XAMPP (Start MySQL ใน XAMPP Control Panel) หรือ MySQL Server สำหรับ Windows

ตรวจสอบว่าติดตั้งแล้ว:
```bash
node -v
npm -v
```

### ขั้นที่ 1: Clone โปรเจกต์
```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>/library-system
```
(หรือถ้าได้มาเป็นโฟลเดอร์ zip ให้แตกไฟล์แล้วเปิด Terminal ในโฟลเดอร์ `library-system`)

### ขั้นที่ 2: ติดตั้ง Dependencies
```bash
cd backend
npm install
```

### ขั้นที่ 3: ตั้งค่าไฟล์ `.env`
คัดลอกไฟล์ตัวอย่างเป็น `.env` แล้วแก้ค่าตามเครื่องของคุณ:

- **Command Prompt / PowerShell:**
  ```powershell
  copy .env.example .env
  ```
- หรือคัดลอกไฟล์ `backend/.env.example` แล้วเปลี่ยนชื่อเป็น `.env` ใน File Explorer

เปิดไฟล์ `.env` และตั้งค่า:
```env
NODE_ENV=development
HOST=127.0.0.1
PORT=5000
TRUST_PROXY=0

DB_HOST=localhost
DB_PORT=3306
DB_NAME=bookora_db
DB_USER=bookora_app                 # บัญชีแอป (สิทธิ์ DML เท่านั้น) ดู database/create_user.sql
DB_PASSWORD=รหัสสุ่มยาวของบัญชี bookora_app
DB_ADMIN_USER=root                  # ใช้เฉพาะตอน npm run init-db
DB_ADMIN_PASSWORD=                  # XAMPP ค่าเริ่มต้นเว้นว่าง

SESSION_SECRET=เปลี่ยนเป็นข้อความสุ่มยาวๆของคุณเอง
SESSION_NAME=bookora.sid
COOKIE_SECURE=false

# ตัวเลือกความปลอดภัย (มีค่าเริ่มต้นในโค้ดแล้ว — ดูรายละเอียดใน .env.example)
ALLOWED_ORIGINS=
LOGIN_MAX_ATTEMPTS=5
LOGIN_LOCK_MINUTES=15
```

> สร้างบัญชี `bookora_app` ก่อนรัน (`database/create_user.sql`) — ถ้ายังไม่มีบัญชีนี้ ให้ใช้ `DB_USER=root` ชั่วคราวเพื่อรัน `init-db` ก่อน แล้วจึงเปลี่ยนเป็น `bookora_app` ตามคู่มือ [SECURITY.md](SECURITY.md)

สร้างค่า `SESSION_SECRET` แบบสุ่มได้ด้วยคำสั่ง:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> ⚠️ ห้ามอัปโหลดไฟล์ `.env` ขึ้น GitHub — ไฟล์นี้อยู่ใน `.gitignore` แล้ว

### ขั้นที่ 4: สร้างฐานข้อมูล (Schema + ข้อมูลตัวอย่าง)
ตรวจสอบว่า MySQL ทำงานอยู่ แล้วรัน:
```bash
npm run init-db
```
คำสั่งนี้จะ:
1. สร้างฐานข้อมูล `bookora_db` (ตาม `DB_NAME` ใน `.env`) โดยใช้บัญชี `DB_ADMIN_USER` (ไม่ใช่บัญชีแอป)
2. สร้างตารางทั้งหมดจาก `database/library.sql`
3. นำเข้าข้อมูลตัวอย่างจาก `database/seed.sql` (หมวดหมู่ 10, ผู้ใช้ 10, หนังสือ 12 ชื่อเรื่อง, รายการยืม-คืน 35 ใบ, ค่าปรับ, การแจ้งเตือน)

**ทางเลือก: นำเข้าด้วยมือ (phpMyAdmin / MySQL CLI)**
```bash
mysql -u root -p < database/library.sql
mysql -u root -p bookora_db < database/seed.sql
```
หรือ phpMyAdmin: Import `database/library.sql` → เลือกฐานข้อมูล `bookora_db` → Import `database/seed.sql`

### ขั้นที่ 5: เปิดใช้งานระบบ
```bash
npm run dev
```
จะเห็นข้อความ:
```
[DB] เชื่อมต่อฐานข้อมูล bookora_db ที่ localhost:3306 สำเร็จ
[SERVER] BOOKORA พร้อมใช้งานที่ http://localhost:5000
```
เปิดเบราว์เซอร์ไปที่ 👉 **<http://localhost:5000>** แล้วเข้าสู่ระบบด้วย `admin` / `admin123`

> `npm run dev` ใช้ nodemon (รีสตาร์ทเซิร์ฟเวอร์อัตโนมัติเมื่อแก้โค้ด)
> สำหรับการใช้งานจริงสามารถใช้ `npm start` (node server.js)

---

## 📜 npm Scripts (ในโฟลเดอร์ `backend`)

| คำสั่ง | คำอธิบาย |
|--------|----------|
| `npm install` | ติดตั้ง Dependencies ทั้งหมด |
| `npm run dev` | เปิดเซิร์ฟเวอร์โหมดพัฒนา (nodemon) |
| `npm start` | เปิดเซิร์ฟเวอร์โหมดปกติ |
| `npm run init-db` | สร้างฐานข้อมูล + ตาราง + ข้อมูลตัวอย่าง (ลบข้อมูลเดิมทั้งหมด) — ใช้ `DB_ADMIN_USER` |
| `npm run test:security` | รัน Security Test Suite (Test Server แยกพอร์ต 5600, ต้องมี MySQL + ข้อมูล seed) |

---

## 🗄️ โครงสร้างฐานข้อมูล (`bookora_db`)

| ตาราง | หน้าที่ | ความสัมพันธ์สำคัญ |
|-------|--------|-------------------|
| `users` | ผู้ใช้ทุกบทบาท (admin / librarian / member) พร้อม member_code, สถานะ, โควตาการยืม | — |
| `categories` | หมวดหมู่หนังสือตาม DDC 10 หมวด (000–900) | — |
| `books` | หนังสือ คลัง และจำนวนคงเหลือ | `category_id` → `categories.id` |
| `borrow_transactions` | ใบยืมแต่ละครั้ง (รหัสใบยืม, วันที่ยืม, กำหนดคืน, วันที่คืน, สถานะ, ค่าปรับรวม) | `user_id` → `users.id`, `created_by` → `users.id` |
| `borrow_items` | รายการหนังสือในใบยืม (เก็บ snapshot ชื่อเรื่อง/ผู้แต่ง/ISBN ไว้ให้ประวัติสมบูรณ์แม้หนังสือถูกลบ) | `transaction_id` → `borrow_transactions.id`, `book_id` → `books.id` (ON DELETE SET NULL) |
| `fines` | ค่าปรับกรณีคืนเกินกำหนด (วันเกิน × อัตราต่อวัน) | `transaction_id` → `borrow_transactions.id`, `user_id` → `users.id` |
| `notifications` | การแจ้งเตือนภายในระบบ (due_soon / overdue / borrow_success / return_success) | `user_id` → `users.id` |
| `system_settings` | ตั้งค่าระบบ: ค่าปรับ/วัน, จำนวนวันยืม, วันแจ้งเตือนล่วงหน้า, โควตาเริ่มต้น | — |
| `sessions` | Session การเข้าสู่ระบบ (express-mysql-session) | — |
| `audit_logs` | บันทึกเหตุการณ์ด้านความปลอดภัย (append-only) — login, CRUD, ยืม/คืน, role/setting change, IDOR, CSRF, Rate Limit | `user_id` → `users.id` (ON DELETE SET NULL) |

- ตาราง `users` มีคอลัมน์ด้านความปลอดภัยเพิ่ม: `failed_login_attempts`, `locked_until`, `last_login_at`, `last_login_ip`
- ตาราง `notifications` รองรับ type `system` สำหรับแจ้งเตือน Admin เรื่องความปลอดภัย

- ใช้ **Foreign Keys** ทุกความสัมพันธ์ + **Index** ในฟิลด์ที่ค้นหาบ่อย (ชื่อเรื่อง, ผู้แต่ง, ISBN, หมวดหมู่, สถานะ, วันครบกำหนด, ผู้ใช้)
- ใช้ **UNIQUE KEY** ป้องกันข้อมูลซ้ำ (username, email, member_code, ISBN, borrow_code, รหัสใบยืมต่อค่าปรับ)
- จำนวนคงเหลือ `books.available_copies` อัปเดตภายใน Transaction ทุกครั้งที่ยืม/คืน และตรวจสอบไม่ให้ติดลบ

---

## 🔄 REST API ทั้งหมด

ทุก API (ยกเว้น `/api/auth/login`, `/api/auth/register`, `/api/auth/csrf`, `/api/auth/me` (Guest), `/api/home`, `/api/books` (GET), `/api/categories`) ต้องเข้าสู่ระบบก่อน — ระบบใช้ **Session Cookie** (`bookora.sid`) แนบอัตโนมัติจากเบราว์เซอร์

> **CSRF:** ทุก Request ที่เปลี่ยนข้อมูล (`POST/PUT/PATCH/DELETE`) ต้องแนบ Header `X-CSRF-Token` ที่ได้จาก `GET /api/auth/csrf` หรือ `GET /api/auth/me` — Frontend (`api.js`) จัดการให้อัตโนมัติ

### Auth & Profile
| Method | Endpoint | สิทธิ์ | คำอธิบาย |
|--------|----------|--------|----------|
| GET | `/api/auth/csrf` | ทุกคน | ขอ CSRF Token ของ Session ปัจจุบัน |
| POST | `/api/auth/login` | ทุกคน | เข้าสู่ระบบ (สร้าง Session ใหม่ + คืน `csrfToken`) |
| POST | `/api/auth/register` | ทุกคน | สมัครสมาชิก (role = member, ระงับสิทธิ์/โควตาที่ส่งมาต้องถูกบังคับ) |
| POST | `/api/auth/logout` | ทุกคนที่ Login | ออกจากระบบ (ทำลาย Session) |
| GET | `/api/auth/me` | ทุกคน | ข้อมูลผู้ใช้ + สรุปโควตา/การแจ้งเตือน (Guest ได้ `user: null` + `csrfToken`) |
| PUT | `/api/auth/profile` | ทุกคนที่ Login | แก้ไขข้อมูลส่วนตัวของตนเอง (ไม่รับ role/status/max_books) |
| PUT | `/api/auth/password` | ทุกคนที่ Login | เปลี่ยนรหัสผ่านของตนเอง |

### Home & Catalog
| Method | Endpoint | สิทธิ์ | คำอธิบาย |
|--------|----------|--------|----------|
| GET | `/api/home` | สาธารณะ | ข้อมูลหน้าแรก + My Reading Activity (ถ้า Login) |
| GET | `/api/books?search=&category=&status=&sort=&page=&limit=` | สาธารณะ | รายการหนังสือ + ค้นหา/กรอง/เรียง/แบ่งหน้า |
| GET | `/api/books/:id` | สาธารณะ | รายละเอียดหนังสือ |
| GET | `/api/categories` | สาธารณะ | หมวดหมู่ DDC 10 หมวด + จำนวนหนังสือ |

### Books (Admin / Librarian)
| Method | Endpoint | คำอธิบาย |
|--------|----------|----------|
| POST | `/api/books` (multipart/form-data, ช่อง `cover`) | เพิ่มหนังสือ + รูปปก |
| PUT | `/api/books/:id` (multipart/form-data) | แก้ไขหนังสือ + เปลี่ยนรูปปก |
| DELETE | `/api/books/:id` | ลบหนังสือ (ไม่ได้ถ้ามีรายการยืมค้างอยู่) |

### Members (Admin / Librarian)
| Method | Endpoint | คำอธิบาย |
|--------|----------|----------|
| GET | `/api/members?search=&status=&page=&limit=` | รายการสมาชิก |
| GET | `/api/members/options` | รายชื่อย่อสำหรับ dropdown |
| GET | `/api/members/:id` | รายละเอียดสมาชิก + สรุปโควตา/ค่าปรับ |
| POST | `/api/members` | เพิ่มสมาชิก (+ บัญชีผู้ใช้) |
| PUT | `/api/members/:id` | แก้ไขสมาชิก / ระงับสิทธิ์ / ตั้งรหัสผ่านใหม่ |
| DELETE | `/api/members/:id` | ลบสมาชิก (ไม่ได้ถ้ามีหนังสือค้างยืม) |
| PATCH | `/api/members/:id/role` | เปลี่ยน Role (Admin เท่านั้น) |
| PATCH | `/api/members/:id/status` | ระงับ/เปิดใช้งานสมาชิก (Admin เท่านั้น) |

### Borrows / Returns
| Method | Endpoint | สิทธิ์ | คำอธิบาย |
|--------|----------|--------|----------|
| GET | `/api/borrows?search=&status=&page=&limit=` | staff (ทั้งหมด) / member (ของตนเอง) | รายการยืม (`status`: all, active, borrowed, overdue, returned) |
| GET | `/api/borrows/:id` | staff / member (ของตนเอง) | รายละเอียดใบยืม + รายการหนังสือ + ค่าปรับ |
| POST | `/api/borrows` `{ member_id?, items: [{ book_id, qty }] }` | staff (เลือกสมาชิก) / member (ยืมตัวเอง) | ยืมหนังสือ (Transaction) |
| POST | `/api/borrows/:id/return` | staff / member (ของตนเอง) | คืนหนังสือ + คำนวณค่าปรับอัตโนมัติ |

### Dashboard / Notifications / Settings
| Method | Endpoint | สิทธิ์ | คำอธิบาย |
|--------|----------|--------|----------|
| GET | `/api/dashboard/stats` | Admin, Librarian | สรุปจำนวน + กราฟรายเดือน + กราฟหมวดหมู่ + รายการล่าสุด + รายการเกินกำหนด |
| GET | `/api/notifications` | ทุกคนที่ Login | การแจ้งเตือนของตนเอง (สร้างแจ้งเตือนใกล้ครบกำหนด/เกินกำหนดอัตโนมัติ) |
| PATCH | `/api/notifications/:id/read` | ทุกคนที่ Login | ทำเครื่องหมายอ่านแล้ว (ของการแจ้งเตือนตนเอง) |
| POST | `/api/notifications/read-all` | ทุกคนที่ Login | อ่านการแจ้งเตือนทั้งหมด |
| GET | `/api/settings` | ทุกคนที่ Login | ตั้งค่าระบบปัจจุบัน |
| PUT | `/api/settings` | Admin | แก้ไขค่าปรับ/วันยืม/วันแจ้งเตือน/โควตาเริ่มต้น |

### Security Audit & Monitoring (Admin เท่านั้น)
| Method | Endpoint | คำอธิบาย |
|--------|----------|----------|
| GET | `/api/security/overview` | ภาพรวม 24 ชม. + Security Alert 7 วัน + บัญชีที่ถูกจำกัดชั่วคราว |
| GET | `/api/security/logs?event_type=&result=&severity=&search=&page=&limit=` | Audit Log พร้อมตัวกรอง |
| GET | `/api/security/locked-accounts` | รายชื่อบัญชีที่ถูกจำกัดชั่วคราว |
| POST | `/api/security/unlock` `{ user_id }` | ปลดล็อกบัญชีทันที |
| PATCH | `/api/security/accounts/:id/status` `{ status }` | ระงับ/เปิดใช้งานบัญชี (`active` / `suspended`) |

---

## ⚙️ กติกาการทำงานที่สำคัญ

- **กำหนดวันคืนอัตโนมัติ** = วันที่ยืม + `system_settings.loan_days` (ค่าเริ่มต้น 14 วัน) คำนวณที่ฝั่ง Server
- **โควตาการยืม** = จำนวนเล่มที่กำลังยืมทั้งหมด + จำนวนเล่มที่จะยืมใหม่ ต้องไม่เกิน `users.max_books`
- **กันยืมซ้ำ** = สมาชิกไม่สามารถยืมหนังสือเรื่องเดิมที่ยังไม่คืนได้
- **ระงับสิทธิ์** = สมาชิกที่ `status = suspended` ไม่สามารถยืมหนังสือได้
- **Transaction** = การยืม/คืนใช้ `BEGIN … COMMIT` + `SELECT … FOR UPDATE` และตรวจ `available_copies` ทุกครั้ง
- **ค่าปรับ** = `DATEDIFF(วันคืนจริง, วันกำหนดคืน)` × `fine_per_day` (ค่าเริ่มต้น 5 บาท/วัน) บันทึกลงตาราง `fines`
- **สถานะรายการยืม** = `borrowed` (กำลังยืม), `overdue` (ยังไม่คืนและ `due_date < วันนี้` — คำนวณขณะแสดงผล), `returned` (คืนแล้ว)
- **รหัสใบยืม** = `BR-YYYYMMDD-XXXX` (วันที่ยืม + รหัสใบยืม)
- **การลบ** = ลบหนังสือ/สมาชิกไม่ได้ถ้ายังมีรายการยืมค้างอยู่ (แจ้งเตือนชัดเจน)
- **การแจ้งเตือนอัตโนมัติ** = สร้างเมื่อเข้าใช้งาน (หน้าแรก/โปรไฟล์/รายการยืม) โดยไม่สร้างซ้ำกับใบยืมเดิม

---

## 🛡️ ความปลอดภัย

รายละเอียดครบถ้วนอยู่ใน [SECURITY.md](SECURITY.md) (แนวทางป้องกัน/ตั้งค่า/Backup-Restore/Incident Response), [SECURITY_TESTING.md](SECURITY_TESTING.md) (วิธีรันเทสต์) และ [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) (เช็กลิสต์)

- **Headers:** Helmet + CSP + ปิด `X-Powered-By` + HSTS เมื่อ production + `Cache-Control: no-store` สำหรับ API
- **Password:** bcrypt (`bcryptjs`, cost 10), ไม่บันทึก/ไม่ส่งรหัสผ่าน
- **Session:** เก็บใน MySQL, cookie `HttpOnly` + `SameSite=Lax` (+ `Secure` บน HTTPS), Regenerate Session ID หลัง Login/สมัครสมาชิก/เปลี่ยนรหัสผ่าน, Destroy หลัง Logout
- **Login Protection:** ล็อกบัญชีชั่วคราวเมื่อผิด 5 ครั้ง (423) + Rate Limit ต่อ IP + แจ้งเตือน Admin เมื่อ Login ผิดปกติ/IP ใหม่
- **CSRF & Origin:** Synchronizer Token (`X-CSRF-Token`) + ตรวจ Origin Allowlist + CORS Allowlist
- **RBAC & IDOR:** `requireAuth`/`requireRole` ทุก Route, Member เห็นเฉพาะข้อมูลของตน, กัน Mass Assignment (role/status/max_books)
- **Validation:** Zod Schema ฝั่ง Server ทุก Endpoint + ข้อความไทยรายช่อง + Sanitize HTML/Control Char + Prepared Statements ทุก SQL
- **Upload:** ตรวจ Extension + MIME + Magic Bytes (JPG/PNG/GIF/WEBP) + จำกัด 2 MB + ชื่อไฟล์สุ่ม + เสิร์ฟด้วย `nosniff`/CSP sandbox
- **Database:** บัญชี `bookora_app` สิทธิ์เฉพาะ SELECT/INSERT/UPDATE/DELETE, Transaction + `SELECT ... FOR UPDATE` กันยืมเกิน/คืนซ้ำ/สต็อกติดลบ
- **Audit Log:** ตาราง `audit_logs` (append-only) ดูได้เฉพาะ Admin ที่หน้า **ความปลอดภัย** — ไม่เก็บ Password/Token/Secret
- **Monitoring:** Security Alert ใน Admin Dashboard, ภาพรวมเหตุการณ์ 24 ชม./7 วัน, ปลดล็อก/ระงับบัญชีโดย Admin
- **Secrets:** ใช้ `dotenv` — `.env` อยู่ใน `.gitignore`, `.env.example` มีเฉพาะค่าตัวอย่าง

---

## 🩺 แก้ปัญหาที่พบบ่อย (Windows 11)

| อาการ | วิธีแก้ |
|-------|--------|
| `[START ERROR] ... ECONNREFUSED` | MySQL ยังไม่ทำงาน → เปิด XAMPP แล้วกด Start MySQL หรือเปิด Services → MySQL80 |
| `[START ERROR] ... ER_BAD_DB_ERROR` | ยังไม่มีฐานข้อมูล → รัน `npm run init-db` |
| `ER_ACCESS_DENIED_ERROR` | `DB_USER` / `DB_PASSWORD` ใน `backend/.env` ไม่ถูกต้อง — หากยังไม่ได้สร้างบัญชี `bookora_app` ให้รัน `database/create_user.sql` หรือใช้ `root` ชั่วคราวก่อน |
| `ER_TABLEACCESS_DENIED_ERROR` | บัญชี `bookora_app` ไม่มีสิทธิ์ DDL — อย่ารัน `init-db` ด้วยบัญชีนี้ ให้ใช้ `DB_ADMIN_USER=root` |
| ถูกจำกัดการเข้าสู่ระบบ (423) | Login ผิดติดกันครบ 5 ครั้ง → รอ 15 นาที หรือให้ Admin ปลดล็อกที่หน้า **ความปลอดภัย** |
| `ไม่พบ SESSION_SECRET ในไฟล์ .env` | ยังไม่ได้คัดลอก `.env.example` เป็น `.env` หรือยังไม่ได้ตั้งค่า `SESSION_SECRET` |
| `EADDRINUSE: port 5000` | มีโปรแกรมอื่นใช้พอร์ต 5000 → เปลี่ยน `PORT=5001` ใน `.env` แล้วเปิด `http://localhost:5001` |
| หน้าเว็บไม่สวย/ไอคอนไม่ขึ้น | Frontend โหลด CSS/JS จาก CDN (Font Awesome, SweetAlert2, Chart.js, Google Fonts) ต้องต่ออินเทอร์เน็ต |
| เข้าหน้าอื่นไม่ได้ ถูกส่งกลับหน้า Login | Session หมดอายุ → เข้าสู่ระบบใหม่ |
| ลบหนังสือ/สมาชิกไม่ได้ | มีรายการยืมค้างอยู่ → ไปที่หน้าคืนหนังสือเพื่อคืนก่อน |
| รูปปกอัปโหลดแล้วไม่แสดง | ตรวจว่าโฟลเดอร์ `backend/uploads/covers` มีอยู่และเขียนไฟล์ได้ (ระบบสร้างอัตโนมัติ) และไฟล์ไม่เกิน 2 MB |
| แก้โค้ดแล้วไม่เปลี่ยน | `npm run dev` ใช้ nodemon ควร restart เอง หรือกด Ctrl+C แล้วรันใหม่ |

### รีเซ็ตฐานข้อมูลกลับเป็นค่าเริ่มต้น
```bash
cd library-system\backend
npm run init-db
```
> ⚠️ คำสั่งนี้จะลบตารางและข้อมูลเดิมทั้งหมดในฐานข้อมูล `bookora_db` แล้วสร้างข้อมูลตัวอย่างใหม่

---

## ☁️ วิธีอัปโหลดขึ้น GitHub (สำหรับเจ้าของโปรเจกต์)

1. สร้าง Repository ใหม่บน GitHub (ไม่ต้อง Initialize README)
2. เปิด Terminal ที่โฟลเดอร์ `library-system` (โฟลเดอร์เดียวกับ README นี้) แล้วรัน:
```bash
git init
git add .
git commit -m "Initial commit: BOOKORA library management system"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
3. ตรวจสอบก่อน push ว่า `git status` **ไม่มี** `backend/.env`, `node_modules/` และไฟล์รูปใน `backend/uploads/covers/` (`.gitignore` จัดการไว้ให้แล้ว)

> ไฟล์ที่ **ไม่ถูกอัปโหลด** ตาม `.gitignore`: `node_modules/`, `.env`, `.env.*` (ยกเว้น `.env.example`), `backend/uploads/*` (ยกเว้น `.gitkeep`), logs, ไฟล์ระบบปฏิบัติการ/เอดิเตอร์

### ผู้ใช้งานที่ Clone ไปต้องทำอะไรต่อ
```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>/library-system/backend
npm install
copy .env.example .env      # แล้วแก้ค่า DB / SESSION_SECRET
npm run init-db
npm run dev
```
จากนั้นเปิด <http://localhost:5000> — ใช้งานได้ทันที

---

## 📄 License

MIT License — ดูรายละเอียดในไฟล์ [LICENSE](LICENSE)
