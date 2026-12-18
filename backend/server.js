const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const pool = require('./config/db');
const sessionMiddleware = require('./config/session');
const apiRoutes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const {
  requestContext,
  securityHeaders,
  corsMiddleware,
  originGuard,
  contentTypeGuard,
  csrfProtection,
} = require('./middleware/security');
const { apiLimiter } = require('./middleware/rateLimit');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '127.0.0.1';
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

// ---------- พื้นฐาน ----------
app.disable('x-powered-by');
// ใช้ TRUST_PROXY=1 เฉพาะเมื่อรันหลัง Reverse Proxy ที่เชื่อถือได้ (หรือ 환경ทดสอบที่ควบคุมได้)
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);

// ---------- Request ID + Security Headers (Helmet) + CORS ----------
app.use(requestContext);
app.use(securityHeaders());
app.use(corsMiddleware());

// ---------- Body Limit + Content-Type ----------
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use('/api', contentTypeGuard);

// ---------- Session (เก็บใน MySQL) ----------
app.use(sessionMiddleware);

// ---------- ไฟล์รูปปกที่อัปโหลด (เสิร์ฟเฉพาะไฟล์ใน uploads เท่านั้น) ----------
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  maxAge: '7d',
  fallthrough: true,
  dotfiles: 'deny',
  index: false,
  setHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  },
}));

// ---------- REST API: Rate Limit → Origin → CSRF → Routes ----------
app.use('/api', apiLimiter, originGuard, csrfProtection);
app.use('/api', (req, res, next) => {
  // ไม่ให้ Browser/Proxy แคชข้อมูล API ที่เป็นข้อมูลส่วนตัว
  res.setHeader('Cache-Control', 'no-store');
  next();
}, apiRoutes);

// ---------- Frontend (Static) ----------
app.get('/', (req, res) => res.redirect('/pages/index.html'));
app.use(express.static(FRONTEND_DIR, { dotfiles: 'deny', index: false }));

// ---------- 404 + Error handler (ต้องอยู่ท้ายสุด) ----------
app.use(notFound);
app.use(errorHandler);

let server = null;

async function start() {
  try {
    fs.mkdirSync(path.join(__dirname, 'uploads', 'covers'), { recursive: true });
    await pool.query('SELECT 1');
    const dbUser = process.env.DB_USER || 'bookora_app';
    console.log(`[DB] เชื่อมต่อฐานข้อมูล ${process.env.DB_NAME || 'bookora_db'} ที่ ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 3306} สำเร็จ (user: ${dbUser})`);
    if (String(dbUser).toLowerCase() === 'root') {
      console.warn('[SECURITY WARNING] แอปพลิเคชันกำลังใช้ MySQL user "root" — แนะนำให้สร้าง user เฉพาะตาม database/create_user.sql');
    }

    server = app.listen(PORT, HOST, () => {
      console.log(`[SERVER] BOOKORA พร้อมใช้งานที่ http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[START ERROR] เริ่มระบบไม่สำเร็จ:', err.message);
    if (err.code === 'ER_BAD_DB_ERROR') {
      console.error('ไม่พบฐานข้อมูล — กรุณารันคำสั่ง: npm run init-db');
    } else if (err.code === 'ECONNREFUSED') {
      console.error('เชื่อมต่อ MySQL ไม่ได้ — ตรวจสอบว่า MySQL ทำงานอยู่ และค่าใน backend/.env ถูกต้อง');
    } else if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('เข้าสู่ฐานข้อมูลไม่สำเร็จ — ตรวจสอบ DB_USER/DB_PASSWORD และสิทธิ์ของ user (ดู database/create_user.sql)');
    }
    process.exit(1);
  }
}

function shutdown(signal) {
  console.log(`[SERVER] ได้รับ ${signal} — กำลังปิดเซิร์ฟเวอร์`);
  if (server) {
    server.close(() => {
      pool.end().catch(() => {}).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref();
  } else {
    process.exit(0);
  }
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();

module.exports = { app };
