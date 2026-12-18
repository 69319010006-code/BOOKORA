const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

if (!process.env.SESSION_SECRET) {
  throw new Error('ไม่พบ SESSION_SECRET ในไฟล์ .env กรุณาคัดลอกจาก .env.example และตั้งค่าให้เรียบร้อย');
}
if (String(process.env.SESSION_SECRET).length < 32) {
  throw new Error('SESSION_SECRET ต้องมีความยาวอย่างน้อย 32 ตัวอักษร');
}

// เก็บ Session ลงตาราง `sessions` ใน MySQL (ไม่เก็บในหน่วยความจำเซิร์ฟเวอร์)
// ตาราง sessions ถูกสร้างโดย database/library.sql เพื่อให้ app user ไม่ต้องมีสิทธิ์ CREATE TABLE
const store = new MySQLStore({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'bookora_app',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bookora_db',
  createDatabaseTable: false,
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000,
  expiration: 24 * 60 * 60 * 1000,
  schema: {
    tableName: 'sessions',
    columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
  },
});

const isProd = process.env.NODE_ENV === 'production';
// Cookie: HttpOnly เสมอ, SameSite=Lax (Defense in Depth คู่กับ CSRF Token), Secure เมื่อใช้ HTTPS/Production
const secureCookie = process.env.COOKIE_SECURE === 'true' || isProd;

module.exports = session({
  name: process.env.SESSION_NAME || 'bookora.sid',
  secret: process.env.SESSION_SECRET,
  store,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookie,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  },
});

module.exports.secureCookie = secureCookie;
