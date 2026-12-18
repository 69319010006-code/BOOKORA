const pool = require('../config/db');

async function get(executor = pool) {
  const [rows] = await executor.query('SELECT * FROM system_settings WHERE id = 1');
  return rows[0] || null;
}

async function update(data) {
  await pool.execute(
    'UPDATE system_settings SET library_name = ?, fine_per_day = ?, loan_days = ?, due_soon_days = ?, max_books_default = ? WHERE id = 1',
    [data.library_name, data.fine_per_day, data.loan_days, data.due_soon_days, data.max_books_default]
  );
  return get();
}

module.exports = { get, update };
