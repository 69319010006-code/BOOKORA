const pool = require('../config/db');

async function create(executor, { userId, type, title, message, refId = null }) {
  await executor.execute(
    'INSERT INTO notifications (user_id, type, title, message, ref_id) VALUES (?, ?, ?, ?, ?)',
    [userId, type, title, message, refId]
  );
}

async function listByUser(userId, limit = 50) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
  const [rows] = await pool.execute(
    `SELECT id, type, title, message, ref_id, is_read, created_at
     FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ${lim}`,
    [userId]
  );
  return rows.map((r) => ({ ...r, is_read: !!Number(r.is_read) }));
}

async function unreadCount(userId) {
  const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND is_read = 0', [userId]);
  return Number(rows[0].total);
}

async function markRead(id, userId) {
  const [result] = await pool.execute('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, userId]);
  return result.affectedRows > 0;
}

async function markAllRead(userId) {
  await pool.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [userId]);
}

module.exports = { create, listByUser, unreadCount, markRead, markAllRead };
