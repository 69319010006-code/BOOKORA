const pool = require('../config/db');

// รายการหมวดหมู่ DDC ทั้งหมด พร้อมจำนวนหนังสือในแต่ละหมวด
async function findAll() {
  const [rows] = await pool.query(
    `SELECT c.id, c.ddc_code, c.name, c.detail, c.note,
       COUNT(b.id) AS total_titles,
       COALESCE(SUM(b.total_copies), 0) AS total_copies,
       COALESCE(SUM(b.available_copies), 0) AS available_copies
     FROM categories c
     LEFT JOIN books b ON b.category_id = c.id
     GROUP BY c.id, c.ddc_code, c.name, c.detail, c.note
     ORDER BY c.ddc_code ASC`
  );
  return rows.map((r) => ({
    ...r,
    total_titles: Number(r.total_titles),
    total_copies: Number(r.total_copies),
    available_copies: Number(r.available_copies),
  }));
}

async function findById(id, executor = pool) {
  const [rows] = await executor.execute('SELECT * FROM categories WHERE id = ?', [id]);
  return rows[0] || null;
}

module.exports = { findAll, findById };
