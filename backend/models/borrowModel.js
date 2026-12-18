const pool = require('../config/db');

// สถานะที่แสดงผล: returned / overdue / borrowed (เกินกำหนดคำนวณจาก due_date < วันนี้)
const BASE_SELECT = `
  SELECT bt.id, bt.borrow_code, bt.user_id, bt.borrow_date, bt.due_date, bt.return_date,
    bt.status AS raw_status, bt.fine_amount, bt.created_at,
    u.full_name AS member_name, u.member_code, u.classroom AS member_classroom, u.email AS member_email,
    (SELECT COALESCE(SUM(bi.quantity), 0) FROM borrow_items bi WHERE bi.transaction_id = bt.id) AS total_items,
    (SELECT GROUP_CONCAT(CONCAT(bi.book_title, ' ×', bi.quantity) ORDER BY bi.id SEPARATOR ', ')
       FROM borrow_items bi WHERE bi.transaction_id = bt.id) AS items_text,
    CASE
      WHEN bt.status = 'returned' THEN 'returned'
      WHEN bt.due_date < CURDATE() THEN 'overdue'
      ELSE 'borrowed'
    END AS status,
    CASE
      WHEN bt.status = 'borrowed' AND bt.due_date < CURDATE() THEN DATEDIFF(CURDATE(), bt.due_date)
      ELSE 0
    END AS days_late,
    CASE
      WHEN bt.status = 'borrowed' THEN GREATEST(DATEDIFF(bt.due_date, CURDATE()), 0)
      ELSE NULL
    END AS days_left
  FROM borrow_transactions bt
  JOIN users u ON u.id = bt.user_id`;

function normalize(row) {
  if (!row) return null;
  return {
    ...row,
    total_items: Number(row.total_items) || 0,
    fine_amount: Number(row.fine_amount) || 0,
    days_late: Number(row.days_late) || 0,
    days_left: row.days_left === null || row.days_left === undefined ? null : Number(row.days_left),
  };
}

function buildWhere({ search = '', status = '', userId = null }) {
  const where = [];
  const params = [];

  if (userId !== null && userId !== undefined) {
    where.push('bt.user_id = ?');
    params.push(userId);
  }
  if (status === 'active') where.push("bt.status = 'borrowed'");
  else if (status === 'borrowed') where.push("bt.status = 'borrowed' AND bt.due_date >= CURDATE()");
  else if (status === 'overdue') where.push("bt.status = 'borrowed' AND bt.due_date < CURDATE()");
  else if (status === 'returned') where.push("bt.status = 'returned'");

  if (search) {
    const q = `%${search}%`;
    where.push(
      `(bt.borrow_code LIKE ? OR u.full_name LIKE ? OR u.member_code LIKE ?
        OR EXISTS (SELECT 1 FROM borrow_items bi WHERE bi.transaction_id = bt.id AND (bi.book_title LIKE ? OR bi.isbn LIKE ?)))`
    );
    params.push(q, q, q, q, q);
  }
  return { whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

async function findAll({ search = '', status = '', userId = null, page = 1, limit = 10 } = {}) {
  const { whereSql, params } = buildWhere({ search, status, userId });

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM borrow_transactions bt JOIN users u ON u.id = bt.user_id ${whereSql}`,
    params
  );
  const total = countRows[0].total;

  const lim = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const pg = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (pg - 1) * lim;

  const [rows] = await pool.execute(
    `${BASE_SELECT} ${whereSql} ORDER BY bt.id DESC LIMIT ${lim} OFFSET ${offset}`,
    params
  );

  return {
    rows: rows.map(normalize),
    total,
    page: pg,
    limit: lim,
    totalPages: Math.max(1, Math.ceil(total / lim)),
  };
}

async function findById(id, executor = pool) {
  const [rows] = await executor.execute(`${BASE_SELECT} WHERE bt.id = ?`, [id]);
  if (!rows[0]) return null;
  const tx = normalize(rows[0]);
  const [items] = await executor.execute(
    'SELECT id, book_id, book_title, book_author, isbn, quantity FROM borrow_items WHERE transaction_id = ? ORDER BY id ASC',
    [id]
  );
  tx.items = items.map((i) => ({ ...i, quantity: Number(i.quantity) }));
  const [fines] = await executor.execute(
    'SELECT days_late, fine_per_day, amount, status, created_at FROM fines WHERE transaction_id = ? LIMIT 1',
    [id]
  );
  tx.fine_detail = fines[0] || null;
  return tx;
}

async function recent(limit = 6) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 50);
  const [rows] = await pool.query(`${BASE_SELECT} ORDER BY bt.id DESC LIMIT ${lim}`);
  return rows.map(normalize);
}

async function summary() {
  const [rows] = await pool.query(
    `SELECT
       COALESCE(SUM(status = 'borrowed'), 0) AS active,
       COALESCE(SUM(status = 'borrowed' AND due_date < CURDATE()), 0) AS overdue,
       COALESCE(SUM(status = 'returned'), 0) AS returned,
       COALESCE(SUM(status = 'returned' AND fine_amount > 0), 0) AS returned_with_fine
     FROM borrow_transactions`
  );
  const [itemRows] = await pool.query(
    `SELECT COALESCE(SUM(bi.quantity), 0) AS active_items
     FROM borrow_items bi JOIN borrow_transactions bt ON bt.id = bi.transaction_id
     WHERE bt.status = 'borrowed'`
  );
  const [fineRows] = await pool.query('SELECT COALESCE(SUM(amount), 0) AS total_fines FROM fines');
  const s = rows[0];
  return {
    active: Number(s.active),
    overdue: Number(s.overdue),
    returned: Number(s.returned),
    returned_with_fine: Number(s.returned_with_fine),
    active_items: Number(itemRows[0].active_items),
    total_fines: Number(fineRows[0].total_fines),
  };
}

async function monthlyCounts(startDate) {
  const [rows] = await pool.execute(
    `SELECT DATE_FORMAT(borrow_date, '%Y-%m') AS month, COUNT(*) AS total
     FROM borrow_transactions WHERE borrow_date >= ? GROUP BY DATE_FORMAT(borrow_date, '%Y-%m') ORDER BY month`,
    [startDate]
  );
  return rows.map((r) => ({ month: r.month, total: Number(r.total) }));
}

// ใบยืมที่ยังไม่คืนและยังไม่เคยแจ้งเตือนประเภทนั้น ๆ (ใช้สร้าง Notification อัตโนมัติ)
async function findUnnotifiedDueSoon(dueSoonDays) {
  const [rows] = await pool.execute(
    `SELECT bt.id, bt.borrow_code, bt.due_date, bt.user_id, DATEDIFF(bt.due_date, CURDATE()) AS days_left
     FROM borrow_transactions bt
     WHERE bt.status = 'borrowed'
       AND bt.due_date >= CURDATE()
       AND bt.due_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = bt.user_id AND n.type = 'due_soon' AND n.ref_id = bt.id)`,
    [dueSoonDays]
  );
  return rows.map((r) => ({ ...r, days_left: Number(r.days_left) }));
}

async function findUnnotifiedOverdue() {
  const [rows] = await pool.query(
    `SELECT bt.id, bt.borrow_code, bt.due_date, bt.user_id, DATEDIFF(CURDATE(), bt.due_date) AS days_late
     FROM borrow_transactions bt
     WHERE bt.status = 'borrowed'
       AND bt.due_date < CURDATE()
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = bt.user_id AND n.type = 'overdue' AND n.ref_id = bt.id)`
  );
  return rows.map((r) => ({ ...r, days_late: Number(r.days_late) }));
}

async function activeByUser(userId) {
  const [rows] = await pool.execute(
    `${BASE_SELECT} WHERE bt.user_id = ? AND bt.status = 'borrowed' ORDER BY bt.due_date ASC, bt.id ASC`,
    [userId]
  );
  return rows.map(normalize);
}

async function totalFineByUser(userId) {
  const [rows] = await pool.execute('SELECT COALESCE(SUM(amount), 0) AS total FROM fines WHERE user_id = ?', [userId]);
  return Number(rows[0].total);
}

module.exports = {
  findAll,
  findById,
  recent,
  summary,
  monthlyCounts,
  findUnnotifiedDueSoon,
  findUnnotifiedOverdue,
  activeByUser,
  totalFineByUser,
};
