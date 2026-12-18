/*
 * สคริปต์สร้างฐานข้อมูลและนำเข้าข้อมูลตัวอย่าง
 *   - โครงสร้าง: ../database/library.sql
 *   - ข้อมูลตัวอย่าง: ../database/seed.sql
 * วิธีใช้:  cd backend && npm run init-db
 * คำเตือน: สคริปต์นี้จะลบตารางเดิมในฐานข้อมูลเป้าหมาย (DB_NAME ใน .env) แล้วสร้างใหม่ทั้งหมด
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');

(async () => {
  const dbName = (process.env.DB_NAME || 'bookora_db').replace(/[^A-Za-z0-9_]/g, '');
  const databaseDir = path.join(__dirname, '..', '..', 'database');
  const schemaPath = path.join(databaseDir, 'library.sql');
  const seedPath = path.join(databaseDir, 'seed.sql');

  let conn;
  try {
    for (const file of [schemaPath, seedPath]) {
      if (!fs.existsSync(file)) throw new Error('ไม่พบไฟล์ SQL ที่ ' + file);
    }

    const stripDbStatements = (sql) =>
      sql
        .replace(/CREATE DATABASE[\s\S]*?;/gi, '')
        .replace(/^\s*USE\s+[^;]+;/gim, '');

    const schemaSql = stripDbStatements(fs.readFileSync(schemaPath, 'utf8'));
    const seedSql = stripDbStatements(fs.readFileSync(seedPath, 'utf8'));

    // ใช้บัญชีผู้ดูแลฐานข้อมูลเฉพาะสำหรับสร้าง schema/seed (ถ้าไม่ได้ระบุ จะใช้ DB_USER)
    // เพื่อให้ app user (DB_USER) มีสิทธิ์เฉพาะ DML ตามหลัก Least Privilege
    const adminUser = process.env.DB_ADMIN_USER || process.env.DB_USER || 'root';
    const adminPassword = process.env.DB_ADMIN_USER !== undefined && process.env.DB_ADMIN_USER !== ''
      ? (process.env.DB_ADMIN_PASSWORD || '')
      : (process.env.DB_PASSWORD || '');

    conn = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: adminUser,
      password: adminPassword,
      multipleStatements: true,
      charset: 'utf8mb4',
    });

    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${dbName}\``);

    console.log(`[INIT-DB] กำลังสร้างตารางในฐานข้อมูล "${dbName}" ...`);
    await conn.query(schemaSql);

    console.log('[INIT-DB] กำลังนำเข้าข้อมูลตัวอย่าง ...');
    const [seedResult] = await conn.query(seedSql);
    // ผลลัพธ์ชุดสุดท้ายของ seed.sql คือคำสั่ง SELECT สรุปจำนวนข้อมูล
    const summary = Array.isArray(seedResult) ? seedResult[seedResult.length - 1] : null;
    if (Array.isArray(summary) && summary[0]) {
      console.log('[INIT-DB] สรุป:', summary[0]);
    }

    console.log(`[INIT-DB] สร้างฐานข้อมูล "${dbName}" และนำเข้าข้อมูลตัวอย่างสำเร็จ`);
    console.log('บัญชีทดลอง:');
    console.log('  Admin     -> username: admin      password: admin123');
    console.log('  Librarian -> username: librarian  password: librarian123');
    console.log('  Member    -> username: M001       password: member123');
  } catch (err) {
    console.error('[INIT-DB ERROR]', err.sqlMessage || err.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
})();
