-- =====================================================================
--  BOOKORA — Library Management System
--  ไฟล์นี้สร้างเฉพาะโครงสร้างฐานข้อมูล (Database Schema)
--  ข้อมูลตัวอย่างอยู่ใน database/seed.sql
--
--  รองรับ MySQL 8.x และ MariaDB 10.4+ (XAMPP)
--  วิธีนำเข้า:
--    1) mysql -u root -p < database/library.sql
--       mysql -u root -p bookora_db < database/seed.sql
--    2) phpMyAdmin: Import library.sql แล้ว Import seed.sql (เลือกฐานข้อมูล bookora_db)
--    3) Node.js (แนะนำ): cd backend && npm run init-db  (รันทั้ง schema + seed)
--
--  บัญชีทดลอง (ดูรายละเอียดใน README.md)
--    Admin     : admin     / admin123
--    Librarian : librarian / librarian123
--    Member    : M001      / member123
-- =====================================================================

CREATE DATABASE IF NOT EXISTS bookora_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bookora_db;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS fines;
DROP TABLE IF EXISTS borrow_items;
DROP TABLE IF EXISTS borrow_transactions;
DROP TABLE IF EXISTS books;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS system_settings;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- system_settings : ตั้งค่าระบบ (แถวเดียว id = 1)
-- ---------------------------------------------------------------------
CREATE TABLE system_settings (
  id                 TINYINT UNSIGNED NOT NULL DEFAULT 1,
  library_name       VARCHAR(100) NOT NULL DEFAULT 'BOOKORA',
  fine_per_day       DECIMAL(10,2) NOT NULL DEFAULT 5.00,   -- ค่าปรับต่อวัน (บาท)
  loan_days          SMALLINT UNSIGNED NOT NULL DEFAULT 14, -- จำนวนวันยืม
  due_soon_days      SMALLINT UNSIGNED NOT NULL DEFAULT 3,  -- แจ้งเตือนล่วงหน้าก่อนครบกำหนด (วัน)
  max_books_default  TINYINT UNSIGNED NOT NULL DEFAULT 3,   -- โควตาการยืมเริ่มต้นของสมาชิกใหม่
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- users : ผู้ใช้งานทุกบทบาท (admin / librarian / member)
--   สมาชิกทุกคนเก็บในตารางนี้ role = 'member' และมี member_code
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_code VARCHAR(20) NULL,                               -- รหัสสมาชิก เช่น M001 (staff เป็น NULL)
  username    VARCHAR(50) NOT NULL,
  password    VARCHAR(255) NOT NULL,                          -- bcrypt hash
  full_name   VARCHAR(150) NOT NULL,
  email       VARCHAR(150) NOT NULL,
  phone       VARCHAR(20) NOT NULL DEFAULT '',
  classroom   VARCHAR(50) NOT NULL DEFAULT '',
  role        ENUM('admin','librarian','member') NOT NULL DEFAULT 'member',
  status      ENUM('active','suspended') NOT NULL DEFAULT 'active',
  max_books   TINYINT UNSIGNED NOT NULL DEFAULT 3,            -- จำนวนหนังสือที่ยืมได้สูงสุด (เล่ม)
  failed_login_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0, -- จำนวนเข้าสู่ระบบล้มเหลวต่อเนื่อง (ล็อกชั่วคราว)
  locked_until DATETIME NULL,                                 -- ล็อกบัญชีชั่วคราวถึงเวลานี้ (NULL = ไม่ถูกจำกัด)
  last_login_at DATETIME NULL,                                -- เวลาเข้าสู่ระบบล่าสุด
  last_login_ip VARCHAR(45) NULL,                             -- IP ที่เข้าสู่ระบบล่าสุด (ตรวจ login ผิดปกติ)
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_member_code (member_code),
  KEY idx_users_role (role),
  KEY idx_users_full_name (full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- categories : หมวดหมู่หนังสือตามระบบทศนิยมดิวอี้ (Dewey Decimal Classification: DDC)
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  ddc_code  CHAR(3) NOT NULL UNIQUE,          -- 000, 100, ..., 900
  name      VARCHAR(150) NOT NULL,
  detail    TEXT NOT NULL,
  note      VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY idx_categories_ddc (ddc_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- books : หนังสือ / ทรัพยากรสารสนเทศ
--   available_copies ถูกอัปเดตทุกครั้งที่ยืมและคืน (ภายใน Transaction)
-- ---------------------------------------------------------------------
CREATE TABLE books (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  isbn             VARCHAR(30)  NOT NULL,
  title            VARCHAR(255) NOT NULL,
  author           VARCHAR(150) NOT NULL,
  publisher        VARCHAR(150) NOT NULL DEFAULT '',
  category_id      INT UNSIGNED NOT NULL,
  description      TEXT NULL,
  cover_image      VARCHAR(255) NULL,
  total_copies     INT UNSIGNED NOT NULL DEFAULT 1,
  available_copies INT UNSIGNED NOT NULL DEFAULT 1,
  location         VARCHAR(60) NOT NULL DEFAULT '',          -- ชั้น / ตำแหน่งจัดเก็บ
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_books_isbn (isbn),
  KEY idx_books_title (title),
  KEY idx_books_author (author),
  KEY idx_books_category (category_id),
  KEY idx_books_available (available_copies),
  CONSTRAINT fk_books_category FOREIGN KEY (category_id) REFERENCES categories (id) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- borrow_transactions : ใบยืม 1 ใบ ต่อการทำรายการ 1 ครั้ง (มีหลายรายการหนังสือได้)
--   status เก็บเฉพาะ 'borrowed' / 'returned'
--   สถานะ "เกินกำหนด" คำนวณจาก due_date < CURDATE() ขณะแสดงผล
-- ---------------------------------------------------------------------
CREATE TABLE borrow_transactions (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  borrow_code   VARCHAR(30)  NOT NULL,                        -- รหัสรายการยืม เช่น BR-20261218-0001
  user_id       INT UNSIGNED NOT NULL,                        -- สมาชิกผู้ยืม
  borrow_date   DATE NOT NULL,
  due_date      DATE NOT NULL,
  return_date   DATE NULL,
  status        ENUM('borrowed','returned') NOT NULL DEFAULT 'borrowed',
  fine_amount   DECIMAL(10,2) NOT NULL DEFAULT 0.00,          -- ค่าปรับรวมของใบยืมนี้
  created_by    INT UNSIGNED NULL,                            -- ผู้บันทึกรายการ (เจ้าหน้าที่)
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bt_code (borrow_code),
  KEY idx_bt_user (user_id),
  KEY idx_bt_status (status),
  KEY idx_bt_due (due_date),
  KEY idx_bt_borrow_date (borrow_date),
  CONSTRAINT fk_bt_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bt_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- borrow_items : รายการหนังสือในใบยืม (เก็บ snapshot ชื่อเรื่องไว้ด้วย
--   เพื่อให้ประวัติยังสมบูรณ์แม้หนังสือถูกลบออกจากคลังภายหลัง)
-- ---------------------------------------------------------------------
CREATE TABLE borrow_items (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  transaction_id INT UNSIGNED NOT NULL,
  book_id        INT UNSIGNED NULL,
  book_title     VARCHAR(255) NOT NULL,
  book_author    VARCHAR(150) NOT NULL DEFAULT '',
  isbn           VARCHAR(30)  NOT NULL DEFAULT '',
  quantity       SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_bi_transaction (transaction_id),
  KEY idx_bi_book (book_id),
  KEY idx_bi_title (book_title),
  CONSTRAINT fk_bi_transaction FOREIGN KEY (transaction_id) REFERENCES borrow_transactions (id) ON DELETE CASCADE,
  CONSTRAINT fk_bi_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- fines : ค่าปรับกรณีคืนเกินกำหนด (1 ใบยืม มีค่าปรับได้ 1 รายการ)
-- ---------------------------------------------------------------------
CREATE TABLE fines (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  transaction_id INT UNSIGNED NOT NULL,
  user_id        INT UNSIGNED NOT NULL,
  days_late      INT UNSIGNED NOT NULL DEFAULT 0,
  fine_per_day   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  amount         DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status         ENUM('paid','unpaid') NOT NULL DEFAULT 'paid',
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fines_transaction (transaction_id),
  KEY idx_fines_user (user_id),
  CONSTRAINT fk_fines_transaction FOREIGN KEY (transaction_id) REFERENCES borrow_transactions (id) ON DELETE CASCADE,
  CONSTRAINT fk_fines_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- notifications : การแจ้งเตือนภายในระบบ (แจ้งเตือนใกล้ครบกำหนด / เกินกำหนด /
--   ยืมสำเร็จ / คืนสำเร็จ) — 1 รายการ ต่อ 1 ผู้ใช้
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  type       ENUM('due_soon','overdue','borrow_success','return_success','system') NOT NULL,
  title      VARCHAR(150) NOT NULL,
  message    VARCHAR(255) NOT NULL,
  ref_id     INT UNSIGNED NULL,                              -- อ้างอิงรหัสใบยืม (borrow_transactions.id)
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_user (user_id, is_read),
  KEY idx_notif_type_ref (user_id, type, ref_id),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- sessions : เก็บ Session การเข้าสู่ระบบ (express-session + express-mysql-session)
-- ---------------------------------------------------------------------
CREATE TABLE sessions (
  session_id VARCHAR(128) NOT NULL,
  expires    INT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  PRIMARY KEY (session_id),
  KEY idx_sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- audit_logs : บันทึกเหตุการณ์ด้านความปลอดภัยและการจัดการระบบ
--   ห้ามบันทึก Password / Session Token / Secret ลงในคอลัมน์ใด ๆ
--   เขียนเพิ่มเท่านั้น (append-only) — API ไม่มี endpoint แก้ไขหรือลบ Log
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id   VARCHAR(64)  NOT NULL,
  user_id      INT UNSIGNED NULL,
  username     VARCHAR(50)  NULL,                             -- snapshot ชื่อผู้ใช้ (รวมกรณีล็อกอินล้มเหลว)
  role         VARCHAR(20)  NULL,                             -- snapshot บทบาทผู้กระทำ
  event_type   VARCHAR(50)  NOT NULL,                         -- login, logout, borrow, return, idor_attempt ฯลฯ
  result       ENUM('success','failure') NOT NULL DEFAULT 'success',
  severity     ENUM('info','low','medium','high','critical') NOT NULL DEFAULT 'info',
  ip_address   VARCHAR(45)  NULL,
  method       VARCHAR(10)  NULL,
  path         VARCHAR(255) NULL,
  status_code  SMALLINT UNSIGNED NULL,
  details      TEXT NULL,                                     -- JSON รายละเอียดที่ผ่านการกรองข้อมูลลับแล้ว
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_created (created_at),
  KEY idx_audit_event (event_type, created_at),
  KEY idx_audit_user (user_id),
  KEY idx_audit_username (username),
  KEY idx_audit_result (result),
  KEY idx_audit_severity (severity, created_at),
  KEY idx_audit_request (request_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
