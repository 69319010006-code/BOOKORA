const { rateLimit } = require('express-rate-limit');
const audit = require('../services/auditService');

function envLimit(key, fallback) {
  const n = Number(process.env[key]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function buildLimiter({ name, windowMs, limit, envKey, skipSuccessfulRequests = false, message }) {
  return rateLimit({
    windowMs,
    limit: envLimit(envKey, limit),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (req, res, next, options) => {
      audit.record(req, {
        eventType: 'rate_limit_exceeded',
        result: 'failure',
        severity: 'medium',
        details: { limiter: name, method: req.method, path: String(req.originalUrl || '').split('?')[0].slice(0, 150) },
        statusCode: options.statusCode,
      });
      res.status(options.statusCode).json({
        success: false,
        message: message || 'มีคำขอมากเกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
      });
    },
  });
}

// Login: จำกัดต่อ IP (นับเฉพาะครั้งที่ล้มเหลว) — ป้องกัน Brute Force
// ค่าเริ่มต้น 20 ครั้ง / 15 นาที (ปรับได้ผ่าน LOGIN_RATE_LIMIT)
const loginLimiter = buildLimiter({
  name: 'login',
  windowMs: 15 * 60 * 1000,
  limit: 20,
  envKey: 'LOGIN_RATE_LIMIT',
  skipSuccessfulRequests: true,
  message: 'พยายามเข้าสู่ระบบหลายครั้งเกินกำหนด กรุณารอ 15 นาทีแล้วลองใหม่',
});

// Register: จำกัดการสร้างบัญชีจาก IP เดียวกัน
const registerLimiter = buildLimiter({
  name: 'register',
  windowMs: 60 * 60 * 1000,
  limit: 10,
  envKey: 'REGISTER_RATE_LIMIT',
  message: 'สร้างบัญชีจากเครือข่ายนี้ถี่เกินกำหนด กรุณารอสักครู่แล้วลองใหม่',
});

// ค้นหา: จำกัดการเรียก API ค้นหาหนังสือ/สมาชิก
const searchLimiter = buildLimiter({
  name: 'search',
  windowMs: 60 * 1000,
  limit: 60,
  envKey: 'SEARCH_RATE_LIMIT',
  message: 'ค้นหาถี่เกินกำหนด กรุณารอสักครู่แล้วลองใหม่',
});

// API ทั่วไป: จำกัดปริมาณคำขอต่อ IP
const apiLimiter = buildLimiter({
  name: 'api',
  windowMs: 60 * 1000,
  limit: 300,
  envKey: 'API_RATE_LIMIT',
  message: 'มีคำขอมากเกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
});

module.exports = { loginLimiter, registerLimiter, searchLimiter, apiLimiter };
