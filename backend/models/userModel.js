const pool = require('../config/db');

const SAFE_FIELDS = 'u.id, u.member_code, u.username, u.full_name, u.email, u.phone, u.classroom, u.role, u.status, u.max_books, u.created_at, u.updated_at';
const ACTIVE_BOOKS_SQL = `(SELECT COALESCE(SUM(bi.quantity), 0) FROM borrow_transactions bt JOIN borrow_items bi ON bi.transaction_id = bt.id WHERE bt.user_id = u.id AND bt.status = 'borrowed') AS active_books`;

async function findByUsername(username) {
  const [rows] = await pool.execute('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);
  return rows[0] || null;
}

// ---------- ฟังก์ชันด้านความปลอดภัยของบัญชี (Brute Force / Lockout) ----------
async function registerLoginFailure(id) {
  await pool.execute('UPDATE users SET failed_login_attempts = failed_login_attempts + 1 WHERE id = ?', [id]);
}

async function lockAccount(id, minutes) {
  await pool.execute(
    'UPDATE users SET locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE), failed_login_attempts = 0 WHERE id = ?',
    [Number(minutes) || 15, id]
  );
}

async function unlockAccount(id) {
  await pool.execute('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?', [id]);
}

async function markLoginSuccess(id, ip) {
  await pool.execute(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW(), last_login_ip = ? WHERE id = ?',
    [ip ? String(ip).slice(0, 45) : null, id]
  );
}

async function updateRole(id, role) {
  await pool.execute('UPDATE users SET role = ? WHERE id = ?', [role, id]);
}

async function setStatus(id, status) {
  await pool.execute(
    'UPDATE users SET status = ?, failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
    [status, id]
  );
}

async function findSecurityTarget(id) {
  const [rows] = await pool.execute(
    `SELECT id, member_code, username, full_name, role, status, failed_login_attempts, locked_until,
            last_login_at, last_login_ip FROM users WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findSecurityTargetByUsername(username) {
  const [rows] = await pool.execute(
    `SELECT id, member_code, username, full_name, role, status, failed_login_attempts, locked_until,
            last_login_at, last_login_ip FROM users WHERE username = ?`,
    [username]
  );
  return rows[0] || null;
}

async function findByEmail(email, excludeId = null) {
  const params = [email];
  let sql = 'SELECT id FROM users WHERE email = ?';
  if (excludeId) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }
  const [rows] = await pool.execute(sql, params);
  return rows[0] || null;
}

async function findById(id, executor = pool) {
  const [rows] = await executor.execute(`SELECT ${SAFE_FIELDS} FROM users u WHERE u.id = ?`, [id]);
  return rows[0] || null;
}

async function findByIdWithPassword(id) {
  const [rows] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

async function create(executor, data) {
  const [result] = await executor.execute(
    `INSERT INTO users (username, password, full_name, email, phone, classroom, role, status, max_books)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.username, data.password, data.full_name, data.email, data.phone || '', data.classroom || '', data.role, data.status || 'active', data.max_books]
  );
  return result.insertId;
}

async function setMemberCode(executor, id, code) {
  await executor.execute('UPDATE users SET member_code = ? WHERE id = ?', [code, id]);
}

async function updateProfile(id, data) {
  await pool.execute(
    'UPDATE users SET full_name = ?, email = ?, phone = ?, classroom = ? WHERE id = ?',
    [data.full_name, data.email, data.phone, data.classroom, id]
  );
}

async function updatePassword(id, hash) {
  await pool.execute('UPDATE users SET password = ? WHERE id = ?', [hash, id]);
}

async function updateMember(id, data) {
  const fields = ['full_name = ?', 'email = ?', 'phone = ?', 'classroom = ?', 'status = ?', 'max_books = ?'];
  const params = [data.full_name, data.email, data.phone, data.classroom, data.status, data.max_books];
  if (data.password) {
    fields.push('password = ?');
    params.push(data.password);
  }
  params.push(id);
  await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ? AND role = 'member'`, params);
}

async function removeMember(id) {
  await pool.execute("DELETE FROM users WHERE id = ? AND role = 'member'", [id]);
}

async function findMembers({ search = '', status = '', page = 1, limit = 10 } = {}) {
  const where = ["u.role = 'member'"];
  const params = [];

  if (search) {
    const q = `%${search}%`;
    where.push('(u.member_code LIKE ? OR u.username LIKE ? OR u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR u.classroom LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (status === 'active' || status === 'suspended') {
    where.push('u.status = ?');
    params.push(status);
  }

  const whereSql = 'WHERE ' + where.join(' AND ');
  const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, params);
  const total = countRows[0].total;

  const lim = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const pg = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (pg - 1) * lim;

  const [rows] = await pool.execute(
    `SELECT ${SAFE_FIELDS}, ${ACTIVE_BOOKS_SQL} FROM users u ${whereSql}
     ORDER BY u.member_code ASC, u.id ASC LIMIT ${lim} OFFSET ${offset}`,
    params
  );

  return {
    rows: rows.map((r) => ({ ...r, active_books: Number(r.active_books) })),
    total,
    page: pg,
    limit: lim,
    totalPages: Math.max(1, Math.ceil(total / lim)),
  };
}

async function getMemberDetail(id) {
  const [rows] = await pool.execute(
    `SELECT ${SAFE_FIELDS}, ${ACTIVE_BOOKS_SQL} FROM users u WHERE u.id = ? AND u.role = 'member'`,
    [id]
  );
  if (!rows[0]) return null;
  const member = { ...rows[0], active_books: Number(rows[0].active_books) };
  const [fines] = await pool.execute(
    'SELECT COALESCE(SUM(amount), 0) AS total_fines, COUNT(*) AS fine_count FROM fines WHERE user_id = ?',
    [id]
  );
  member.total_fines = Number(fines[0].total_fines);
  member.fine_count = Number(fines[0].fine_count);
  return member;
}

// จำนวนเล่มที่สมาชิกกำลังยืมอยู่ (นับตามจำนวนเล่มในใบยืมที่ยังไม่คืน)
async function countActiveBooks(userId, executor = pool) {
  const [rows] = await executor.execute(
    `SELECT COALESCE(SUM(bi.quantity), 0) AS total
     FROM borrow_transactions bt JOIN borrow_items bi ON bi.transaction_id = bt.id
     WHERE bt.user_id = ? AND bt.status = 'borrowed'`,
    [userId]
  );
  return Number(rows[0].total);
}

// รายการ book_id ที่สมาชิกกำลังยืมอยู่ (ใช้กันการยืมซ้ำ)
async function getActiveBookIds(userId, executor = pool) {
  const [rows] = await executor.execute(
    `SELECT bi.book_id FROM borrow_transactions bt JOIN borrow_items bi ON bi.transaction_id = bt.id
     WHERE bt.user_id = ? AND bt.status = 'borrowed' AND bi.book_id IS NOT NULL`,
    [userId]
  );
  return rows.map((r) => Number(r.book_id));
}

async function countActiveTransactions(userId, executor = pool) {
  const [rows] = await executor.execute(
    "SELECT COUNT(*) AS total FROM borrow_transactions WHERE user_id = ? AND status = 'borrowed'",
    [userId]
  );
  return Number(rows[0].total);
}

module.exports = {
  findByUsername,
  registerLoginFailure,
  lockAccount,
  unlockAccount,
  markLoginSuccess,
  updateRole,
  setStatus,
  findSecurityTarget,
  findSecurityTargetByUsername,
  findByEmail,
  findById,
  findByIdWithPassword,
  create,
  setMemberCode,
  updateProfile,
  updatePassword,
  updateMember,
  removeMember,
  findMembers,
  getMemberDetail,
  countActiveBooks,
  getActiveBookIds,
  countActiveTransactions,
};
