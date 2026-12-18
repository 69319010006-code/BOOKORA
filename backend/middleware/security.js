const crypto = require('crypto');
const helmet = require('helmet');
const cors = require('cors');
const ApiError = require('../utils/ApiError');
const audit = require('../services/auditService');

const IS_PROD = process.env.NODE_ENV === 'production';

// ---------- Request ID ----------
function requestContext(req, res, next) {
  req.id = crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

// ---------- Allowed Origins (same-origin + ALLOWED_ORIGINS) ----------
function allowedOrigins() {
  const port = Number(process.env.PORT) > 0 ? process.env.PORT : 5000;
  const host = process.env.HOST || '127.0.0.1';
  const list = new Set([
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    `http://${host}:${port}`,
  ]);
  if (IS_PROD) {
    list.add(`https://localhost:${port}`);
    list.add(`https://${host}:${port}`);
  }
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((o) => list.add(o));
  return [...list];
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  return allowedOrigins().includes(origin);
}

// ---------- Helmet (Security Headers + CSP) ----------
function securityHeaders() {
  const directives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
    scriptSrcAttr: ["'none'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com', 'data:'],
    imgSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'"],
    mediaSrc: ["'none'"],
    objectSrc: ["'none'"],
    frameSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    // เปิดใช้เฉพาะ Production ที่ให้บริการผ่าน HTTPS
    upgradeInsecureRequests: IS_PROD ? [] : null,
  };

  return helmet({
    contentSecurityPolicy: { useDefaults: true, directives },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    frameguard: { action: 'deny' },
    hsts: IS_PROD ? { maxAge: 15552000, includeSubDomains: true } : false,
  });
}

// ---------- CORS (เฉพาะ Origin ที่อนุญาต) ----------
function corsMiddleware() {
  const origins = allowedOrigins();
  return cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy'],
    maxAge: 600,
  });
}

// ---------- ตรวจ Origin / Sec-Fetch-Site สำหรับ Request ที่เปลี่ยนข้อมูล ----------
function originGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.get('origin');
  const fetchSite = req.get('sec-fetch-site');

  if (fetchSite && fetchSite === 'cross-site') {
    audit.record(req, {
      eventType: 'origin_rejected',
      result: 'failure',
      severity: 'high',
      details: { reason: 'cross_site_fetch', origin: origin || null },
      statusCode: 403,
    });
    return next(new ApiError(403, 'คำขอถูกปฏิเสธเนื่องจากมาจากแหล่งที่ไม่อนุญาต', null, 'ORIGIN_REJECTED'));
  }

  if (origin && !isOriginAllowed(origin)) {
    audit.record(req, {
      eventType: 'origin_rejected',
      result: 'failure',
      severity: 'high',
      details: { reason: 'origin_not_allowed', origin: origin.slice(0, 120) },
      statusCode: 403,
    });
    return next(new ApiError(403, 'คำขอถูกปฏิเสธเนื่องจากมาจากแหล่งที่ไม่อนุญาต', null, 'ORIGIN_REJECTED'));
  }
  return next();
}

// ---------- ตรวจ Content-Type ของ Request ที่มี Body ----------
function contentTypeGuard(req, res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();

  const rawCt = req.headers['content-type'] || '';
  const ct = rawCt.split(';')[0].trim().toLowerCase();
  const hasBody = Number(req.headers['content-length'] || 0) > 0 || !!req.headers['transfer-encoding'];
  if (!hasBody) return next();

  const cleanPath = String(req.originalUrl || '').split('?')[0];
  const isBookUpload = /^\/api\/books(\/\d+)?\/?$/.test(cleanPath) && ct === 'multipart/form-data';
  if (ct === 'application/json' || isBookUpload) return next();

  audit.record(req, {
    eventType: 'invalid_content_type',
    result: 'failure',
    severity: 'low',
    details: { contentType: ct.slice(0, 80) },
    statusCode: 415,
  });
  return next(new ApiError(415, 'รูปแบบข้อมูลที่ส่งไม่ถูกต้อง รองรับเฉพาะ application/json หรือ multipart/form-data สำหรับอัปโหลดปก', null, 'UNSUPPORTED_MEDIA_TYPE'));
}

// ---------- CSRF Protection (Synchronizer Token + SameSite Cookie) ----------
function ensureCsrfToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken || typeof req.session.csrfToken !== 'string' || req.session.csrfToken.length !== 64) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function rotateCsrfToken(req) {
  if (!req.session) return null;
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

function csrfProtection(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const provided = String(req.get('x-csrf-token') || '');
  const expected = req.session && typeof req.session.csrfToken === 'string' ? req.session.csrfToken : '';

  let valid = false;
  if (provided && expected && provided.length === expected.length) {
    try {
      valid = crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
    } catch (err) {
      valid = false;
    }
  }

  if (!valid) {
    audit.record(req, {
      eventType: 'csrf_failed',
      result: 'failure',
      severity: 'high',
      details: { reason: provided ? 'token_mismatch' : 'token_missing' },
      statusCode: 403,
    });
    return next(new ApiError(403, 'โทเค็นความปลอดภัยไม่ถูกต้องหรือหมดอายุ กรุณารีเฟรชหน้าแล้วลองใหม่อีกครั้ง', null, 'CSRF_INVALID'));
  }
  return next();
}

module.exports = {
  requestContext,
  securityHeaders,
  corsMiddleware,
  originGuard,
  contentTypeGuard,
  csrfProtection,
  ensureCsrfToken,
  rotateCsrfToken,
  allowedOrigins,
  isOriginAllowed,
  IS_PROD,
};
