const pool = require('../config/db');

// บันทึก Audit Log (append-only) — ไม่มีฟังก์ชันแก้ไข/ลบในโมเดลนี้
async function create(entry) {
  const [result] = await pool.execute(
    `INSERT INTO audit_logs
       (request_id, user_id, username, role, event_type, result, severity, ip_address, method, path, status_code, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.requestId || 'unknown',
      entry.userId === undefined ? null : entry.userId,
      entry.username || null,
      entry.role || null,
      entry.eventType,
      entry.result === 'failure' ? 'failure' : 'success',
      entry.severity || 'info',
      entry.ip || null,
      entry.method || null,
      entry.path || null,
      entry.statusCode === undefined ? null : entry.statusCode,
      entry.details ? JSON.stringify(entry.details).slice(0, 2000) : null,
    ]
  );
  return result.insertId;
}

function buildWhere({ eventType = '', result = '', severity = '', search = '' }) {
  const where = [];
  const params = [];

  if (eventType) {
    where.push('event_type = ?');
    params.push(eventType);
  }
  if (result === 'success' || result === 'failure') {
    where.push('result = ?');
    params.push(result);
  }
  if (['info', 'low', 'medium', 'high', 'critical'].includes(severity)) {
    where.push('severity = ?');
    params.push(severity);
  }
  if (search) {
    const q = `%${search}%`;
    where.push('(username LIKE ? OR event_type LIKE ? OR path LIKE ? OR ip_address LIKE ? OR request_id LIKE ? OR details LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  return { whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

async function findAll({ eventType = '', result = '', severity = '', search = '', page = 1, limit = 20 } = {}) {
  const { whereSql, params } = buildWhere({ eventType, result, severity, search });

  const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM audit_logs ${whereSql}`, params);
  const total = Number(countRows[0].total) || 0;

  const lim = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const pg = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (pg - 1) * lim;

  const [rows] = await pool.execute(
    `SELECT id, request_id, user_id, username, role, event_type, result, severity,
            ip_address, method, path, status_code, details, created_at
     FROM audit_logs ${whereSql}
     ORDER BY id DESC LIMIT ${lim} OFFSET ${offset}`,
    params
  );

  return {
    rows: rows.map((r) => ({
      ...r,
      details: safeParseDetails(r.details),
    })),
    total,
    page: pg,
    limit: lim,
    totalPages: Math.max(1, Math.ceil(total / lim)),
  };
}

function safeParseDetails(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

// สรุปเหตุการณ์ด้านความปลอดภัยสำหรับ Admin Dashboard / หน้า Security Audit
async function overview() {
  const [[counts]] = await pool.query(
    `SELECT
       COUNT(*) AS total_events,
       COALESCE(SUM(event_type = 'login' AND result = 'failure' AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS failed_logins_24h,
       COALESCE(SUM(event_type = 'suspicious_login' AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS suspicious_24h,
       COALESCE(SUM(event_type IN ('access_denied', 'idor_attempt', 'unauthorized') AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS unauthorized_24h,
       COALESCE(SUM(event_type IN ('csrf_failed', 'origin_rejected') AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS csrf_blocked_24h,
       COALESCE(SUM(event_type = 'rate_limit_exceeded' AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS rate_limited_24h,
       COALESCE(SUM(severity IN ('high', 'critical') AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS high_risk_24h,
       COALESCE(SUM(result = 'failure' AND created_at >= NOW() - INTERVAL 24 HOUR), 0) AS failures_24h
     FROM audit_logs`
  );

  const [alerts] = await pool.query(
    `SELECT id, request_id, user_id, username, role, event_type, result, severity,
            ip_address, method, path, status_code, details, created_at
     FROM audit_logs
     WHERE created_at >= NOW() - INTERVAL 7 DAY
       AND (severity IN ('high', 'critical')
            OR event_type IN ('suspicious_login', 'abnormal_login', 'idor_attempt', 'csrf_failed',
                              'origin_rejected', 'rate_limit_exceeded', 'account_locked'))
     ORDER BY id DESC LIMIT 15`
  );

  const [lockedRows] = await pool.query(
    `SELECT id, member_code, username, full_name, role, status, failed_login_attempts,
            locked_until, last_login_at
     FROM users
     WHERE locked_until IS NOT NULL AND locked_until > NOW()
     ORDER BY locked_until ASC`
  );

  return {
    counts: {
      total_events: Number(counts.total_events),
      failed_logins_24h: Number(counts.failed_logins_24h),
      suspicious_24h: Number(counts.suspicious_24h),
      unauthorized_24h: Number(counts.unauthorized_24h),
      csrf_blocked_24h: Number(counts.csrf_blocked_24h),
      rate_limited_24h: Number(counts.rate_limited_24h),
      high_risk_24h: Number(counts.high_risk_24h),
      failures_24h: Number(counts.failures_24h),
    },
    alerts: alerts.map((r) => ({ ...r, details: safeParseDetails(r.details) })),
    locked_accounts: lockedRows.map((r) => ({ ...r, failed_login_attempts: Number(r.failed_login_attempts) || 0 })),
  };
}

// รายการ locked accounts สำหรับ endpoint ปลดล็อก
async function findLockedAccounts() {
  const [rows] = await pool.query(
    `SELECT id, member_code, username, full_name, role, status, failed_login_attempts,
            locked_until, last_login_at, last_login_ip
     FROM users
     WHERE locked_until IS NOT NULL AND locked_until > NOW()
     ORDER BY locked_until ASC`
  );
  return rows.map((r) => ({ ...r, failed_login_attempts: Number(r.failed_login_attempts) || 0 }));
}

module.exports = { create, findAll, overview, findLockedAccounts, safeParseDetails };
