-- =====================================================================
--  BOOKORA — สร้าง MySQL User สำหรับแอปพลิเคชัน (Least Privilege)
--  คำเตือน: เปลี่ยนรหัสผ่านด้านล่างก่อนใช้งานจริง และเก็บไว้ใน .env เท่านั้น
--  วิธีใช้ (ครั้งเดียว โดยผู้ดูแล MySQL):
--    mysql -u root -p < database/create_user.sql
--  แล้วตั้งค่าใน backend/.env:
--    DB_USER=bookora_app
--    DB_PASSWORD=<รหัสผ่านเดียวกับที่ตั้งด้านล่าง>
--  หมายเหตุ:
--    - user นี้มีสิทธิ์เฉพาะ SELECT / INSERT / UPDATE / DELETE บนตารางของ bookora_db
--    - ไม่มีสิทธิ์ DROP / ALTER / CREATE / GRANT และไม่ใช่ root
--    - การสร้างฐานข้อมูล/นำเข้า schema+seed (npm run init-db) ให้ใช้ DB_ADMIN_USER / DB_ADMIN_PASSWORD
-- =====================================================================

CREATE USER IF NOT EXISTS 'bookora_app'@'localhost' IDENTIFIED BY 'ChangeMe_StrongPassword_ChangeMe';
CREATE USER IF NOT EXISTS 'bookora_app'@'127.0.0.1' IDENTIFIED BY 'ChangeMe_StrongPassword_ChangeMe';

GRANT SELECT, INSERT, UPDATE, DELETE ON bookora_db.* TO 'bookora_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON bookora_db.* TO 'bookora_app'@'127.0.0.1';

FLUSH PRIVILEGES;

-- ตรวจสอบสิทธิ์ (ควรเห็นเฉพาะ SELECT, INSERT, UPDATE, DELETE)
SHOW GRANTS FOR 'bookora_app'@'localhost';
