const pool = require('../config/db');
const auditModel = require('../models/auditModel');

// คีย์ที่ห้ามบันทึกลง Audit Log เด็ดขาด (กัน Password / Token / Secret รั่ว)
const SENSITIVE_KEY = /(pass(word)?|token|secret|authorization|cookie|session|csrf|hash|credential|key)/i;

function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) return null;
  if (depth > 3) return '[truncated]';
  if (typeof value === 'string') {
    return value.replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, 300);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 10).map((v) => sanitizeValue(v, depth + 1));
  if (typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(k)) continue; // ตัดข้อมูลลับออกเสมอ
      clean[k] = sanitizeValue(v, depth + 1);
    }
    return clean;
  }
  return null;
}

function sanitizeDetails(details) {
  if (!details || typeof details !== 'object') return null;
  return sanitizeValue(details, 0);
}

function clientIp(req) {
  if (!req) return null;
  const raw = req.ip || (req.socket && req.socket.remoteAddress) || '';
  return String(raw).replace(/^::ffff:/, '').slice(0, 45) || null;
}

/**
 * บันทึก Audit Log — ปลอดภัยต่อผู้เรียก: ไม่ throw และไม่ทำคำขอหลักล้มเหลว
 * Callers ต้องส่งเฉพาะข้อมูลที่จำเป็น และห้ามส่ง password/token ใน details (ตัวกรองนี้ตัดซ้ำอีกชั้น)
 */
async function record(req, {
  eventType,
  result = 'success',
  severity = 'info',
  userId = null,
  username = null,
  role = null,
  details = null,
  statusCode = null,
} = {}) {
  try {
    if (!eventType) return;
    await auditModel.create({
      requestId: (req && req.id) || 'no-request-id',
      userId: userId !== null && userId !== undefined ? userId : (req && req.user ? req.user.id : null),
      username: username !== null && username !== undefined ? String(username).slice(0, 50) : (req && req.user ? req.user.username : null),
      role: role !== null && role !== undefined ? String(role).slice(0, 20) : (req && req.user ? req.user.role : null),
      eventType: String(eventType).slice(0, 50),
      result,
      severity,
      ip: clientIp(req),
      method: req ? req.method : null,
      path: req ? String(req.originalUrl || req.url || '').split('?')[0].slice(0, 255) : null,
      statusCode: statusCode !== null && statusCode !== undefined
        ? statusCode
        : (req && req.res ? req.res.statusCode : null),
      details: sanitizeDetails(details),
    });
  } catch (err) {
    console.error('[AUDIT] บันทึก audit log ไม่สำเร็จ:', err.message);
  }
}

// กันการแจ้งเตือนซ้ำถี่เกินไป (in-memory, ต่อ process)
const recentAlerts = new Map();
const ALERT_DEDUPE_MS = 5 * 60 * 1000;

function pruneAlerts() {
  const now = Date.now();
  for (const [k, t] of recentAlerts.entries()) {
    if (now - t > ALERT_DEDUPE_MS) recentAlerts.delete(k);
  }
}

/**
 * แจ้งเตือนผู้ดูแลระบบ (admin) ผ่านตาราง notifications (type = 'system')
 * ใช้เมื่อเกิดเหตุการณ์สำคัญ เช่น มีการล็อกอินผิดปกติ / บัญชีถูกจำกัดชั่วคราว
 */
async function alertAdmins({ title, message, dedupeKey = '', details = null }) {
  try {
    const key = dedupeKey || title;
    pruneAlerts();
    if (recentAlerts.has(key)) return;
    recentAlerts.set(key, Date.now());

    const [admins] = await pool.query("SELECT id FROM users WHERE role = 'admin' AND status = 'active'");
    const safeTitle = String(title || 'แจ้งเตือนความปลอดภัย').slice(0, 150);
    const safeMessage = String(message || '').slice(0, 255);
    for (const admin of admins) {
      await pool.execute(
        "INSERT INTO notifications (user_id, type, title, message, ref_id) VALUES (?, 'system', ?, ?, NULL)",
        [admin.id, safeTitle, safeMessage]
      );
    }
    if (details) console.warn('[SECURITY ALERT]', safeTitle, '-', safeMessage);
  } catch (err) {
    console.error('[SECURITY ALERT] ส่งการแจ้งเตือนผู้ดูแลไม่สำเร็จ:', err.message);
  }
}

module.exports = { record, alertAdmins, sanitizeDetails, clientIp };
