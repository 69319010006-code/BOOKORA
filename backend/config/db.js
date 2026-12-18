const mysql = require('mysql2/promise');

// Connection pool กลางของระบบ — ใช้ Prepared Statements ผ่าน pool.execute()
// หมายเหตุความปลอดภัย: ควรใช้ MySQL user ที่มีสิทธิ์เฉพาะ DML (ดู database/create_user.sql)
// ห้ามใช้ root สำหรับการทำงานของแอปพลิเคชัน
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'bookora_app',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bookora_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
});

module.exports = pool;
