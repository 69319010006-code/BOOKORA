const pool = require('../config/db');

const SELECT_SQL = `
  SELECT b.id, b.isbn, b.title, b.author, b.publisher, b.category_id, b.description, b.cover_image,
    b.total_copies, b.available_copies, b.location, b.created_at, b.updated_at,
    c.ddc_code, c.name AS category_name, c.detail AS category_detail,
    (SELECT COALESCE(SUM(bi.quantity), 0) FROM borrow_items bi WHERE bi.book_id = b.id) AS borrow_count
  FROM books b
  JOIN categories c ON c.id = b.category_id`;

const SORTS = {
  newest: 'b.created_at DESC, b.id DESC',
  popular: 'borrow_count DESC, b.id DESC',
  title: 'b.title ASC',
  available: 'b.available_copies DESC, b.id DESC',
};

function normalize(row) {
  if (!row) return null;
  return {
    ...row,
    borrow_count: Number(row.borrow_count),
    status: Number(row.available_copies) > 0 ? 'available' : 'borrowed',
  };
}

async function findAll({ search = '', category = '', status = '', sort = 'newest', page = 1, limit = 12 } = {}) {
  const where = [];
  const params = [];

  if (search) {
    const q = `%${search}%`;
    where.push('(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.publisher LIKE ? OR c.name LIKE ? OR c.ddc_code LIKE ?)');
    params.push(q, q, q, q, q, q);
  }
  if (category) {
    where.push('b.category_id = ?');
    params.push(category);
  }
  if (status === 'available') where.push('b.available_copies > 0');
  else if (status === 'borrowed') where.push('b.available_copies = 0');

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM books b JOIN categories c ON c.id = b.category_id ${whereSql}`,
    params
  );
  const total = countRows[0].total;

  const lim = Math.min(Math.max(parseInt(limit, 10) || 12, 1), 100);
  const pg = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (pg - 1) * lim;
  const orderBy = SORTS[sort] || SORTS.newest;

  // lim, offset, orderBy มาจากค่าคงที่/จำนวนเต็มที่ตรวจสอบแล้ว
  const [rows] = await pool.execute(
    `${SELECT_SQL} ${whereSql} ORDER BY ${orderBy} LIMIT ${lim} OFFSET ${offset}`,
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
  const [rows] = await executor.execute(`${SELECT_SQL} WHERE b.id = ?`, [id]);
  return normalize(rows[0]);
}

async function findByIsbn(isbn, excludeId = null) {
  const params = [isbn];
  let sql = 'SELECT id FROM books WHERE isbn = ?';
  if (excludeId) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }
  const [rows] = await pool.execute(sql, params);
  return rows[0] || null;
}

async function findPopular(limit = 6) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 50);
  const [rows] = await pool.query(`${SELECT_SQL} ORDER BY borrow_count DESC, b.id ASC LIMIT ${lim}`);
  return rows.map(normalize);
}

async function findNew(limit = 6) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 50);
  const [rows] = await pool.query(`${SELECT_SQL} ORDER BY b.created_at DESC, b.id DESC LIMIT ${lim}`);
  return rows.map(normalize);
}

async function findFeatured() {
  const [rows] = await pool.query(
    `${SELECT_SQL} WHERE b.available_copies > 0 ORDER BY borrow_count DESC, b.id ASC LIMIT 1`
  );
  if (rows[0]) return normalize(rows[0]);
  // ถ้าไม่มีเล่มว่างเลย ให้แนะนำเล่มที่มียอดยืมสูงสุดแทน
  const [fallback] = await pool.query(`${SELECT_SQL} ORDER BY borrow_count DESC, b.id ASC LIMIT 1`);
  return normalize(fallback[0]);
}

async function create(data) {
  const [result] = await pool.execute(
    `INSERT INTO books (isbn, title, author, publisher, category_id, description, cover_image, total_copies, available_copies, location)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.isbn,
      data.title,
      data.author,
      data.publisher,
      data.category_id,
      data.description || '',
      data.cover_image || null,
      data.total_copies,
      data.total_copies,
      data.location,
    ]
  );
  return result.insertId;
}

async function update(id, data) {
  await pool.execute(
    `UPDATE books SET isbn = ?, title = ?, author = ?, publisher = ?, category_id = ?, description = ?,
       cover_image = ?, total_copies = ?, available_copies = ?, location = ? WHERE id = ?`,
    [
      data.isbn,
      data.title,
      data.author,
      data.publisher,
      data.category_id,
      data.description || '',
      data.cover_image || null,
      data.total_copies,
      data.available_copies,
      data.location,
      id,
    ]
  );
}

async function remove(id) {
  await pool.execute('DELETE FROM books WHERE id = ?', [id]);
}

// จำนวนเล่มที่กำลังถูกยืมอยู่ (จากใบยืมที่ยังไม่คืน)
async function countActiveBorrowed(executor, bookId) {
  const [rows] = await executor.execute(
    `SELECT COALESCE(SUM(bi.quantity), 0) AS total
     FROM borrow_items bi JOIN borrow_transactions bt ON bt.id = bi.transaction_id
     WHERE bi.book_id = ? AND bt.status = 'borrowed'`,
    [bookId]
  );
  return Number(rows[0].total);
}

async function getPopularCategories(limit = 6) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 20);
  const [rows] = await pool.query(
    `SELECT c.ddc_code, c.name, COALESCE(SUM(b.total_copies), 0) AS total_copies
     FROM categories c LEFT JOIN books b ON b.category_id = c.id
     GROUP BY c.id, c.ddc_code, c.name
     ORDER BY total_copies DESC, c.ddc_code ASC LIMIT ${lim}`
  );
  return rows.map((r) => ({ ...r, total_copies: Number(r.total_copies) }));
}

module.exports = {
  findAll,
  findById,
  findByIsbn,
  findPopular,
  findNew,
  findFeatured,
  create,
  update,
  remove,
  countActiveBorrowed,
  getPopularCategories,
};
