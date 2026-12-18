const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const audit = require('../services/auditService');

const USER_FIELDS = 'id, member_code, username, full_name, email, phone, classroom, role, status, max_books, created_at';

async function loadUser(userId) {
  const [rows] = await pool.execute(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [userId]);
  return rows[0] || null;
}

// ต้องเข้าสู่ระบบก่อน — โหลดข้อมูลผู้ใช้ล่าสุดจากฐานข้อมูลทุกครั้ง
// (ไม่เชื่อ role / user id ที่ Frontend ส่งมา และการเปลี่ยนสิทธิ์/ระงับบัญชีมีผลทันที)
async function requireAuth(req, res, next) {
  try {
    const userId = req.session && req.session.userId;
    if (!userId) {
      audit.record(req, {
        eventType: 'access_denied',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'unauthenticated', path: String(req.originalUrl || '').split('?')[0].slice(0, 150) },
        statusCode: 401,
      });
      throw new ApiError(401, 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
    }

    const user = await loadUser(userId);
    if (!user) {
      req.session.destroy(() => {});
      throw new ApiError(401, 'ไม่พบข้อมูลผู้ใช้ กรุณาเข้าสู่ระบบใหม่');
    }
    if (user.status !== 'active') {
      req.session.destroy(() => {});
      audit.record(req, {
        userId: user.id,
        username: user.username,
        role: user.role,
        eventType: 'access_denied',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'account_suspended' },
        statusCode: 403,
      });
      throw new ApiError(403, 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// อนุญาตเฉพาะบทบาทที่กำหนด เช่น requireRole('admin', 'librarian')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'กรุณาเข้าสู่ระบบก่อนใช้งาน'));
    if (!roles.includes(req.user.role)) {
      audit.record(req, {
        eventType: 'access_denied',
        result: 'failure',
        severity: 'high',
        details: {
          reason: 'forbidden_role',
          required_roles: roles,
          actual_role: req.user.role,
          path: String(req.originalUrl || '').split('?')[0].slice(0, 150),
          method: req.method,
        },
        statusCode: 403,
      });
      return next(new ApiError(403, 'คุณไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้'));
    }
    return next();
  };
}

// ตรวจสอบผู้ใช้ถ้ามี Session (ใช้กับหน้าที่เปิดดูได้ทั้งสมาชิกและบุคคลทั่วไป)
async function optionalAuth(req, res, next) {
  try {
    const userId = req.session && req.session.userId;
    if (!userId) {
      req.user = null;
      return next();
    }
    const user = await loadUser(userId);
    req.user = user && user.status === 'active' ? user : null;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireAuth, requireRole, optionalAuth, USER_FIELDS, loadUser };
