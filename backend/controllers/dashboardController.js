const pool = require('../config/db');
const borrowModel = require('../models/borrowModel');
const bookModel = require('../models/bookModel');
const auditModel = require('../models/auditModel');

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

// GET /api/dashboard/stats (admin, librarian)
async function stats(req, res, next) {
  try {
    const [[bookRow]] = await pool.query(
      `SELECT COUNT(*) AS total_titles,
         COALESCE(SUM(total_copies), 0) AS total_copies,
         COALESCE(SUM(available_copies), 0) AS available_copies,
         COALESCE(SUM(available_copies > 0), 0) AS available_titles
       FROM books`
    );
    const [[memberRow]] = await pool.query(
      "SELECT COUNT(*) AS total_members, COALESCE(SUM(status = 'suspended'), 0) AS suspended_members FROM users WHERE role = 'member'"
    );
    const summary = await borrowModel.summary();

    // สถิติการยืมย้อนหลัง 6 เดือน (รวมเดือนปัจจุบัน)
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: `${THAI_MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`,
      });
    }
    const monthlyRows = await borrowModel.monthlyCounts(`${months[0].key}-01`);
    const countMap = {};
    monthlyRows.forEach((r) => { countMap[r.month] = r.total; });

    const totalCopies = Number(bookRow.total_copies);
    const availableCopies = Number(bookRow.available_copies);

    const [recent, overdue, categoryRows] = await Promise.all([
      borrowModel.recent(6),
      borrowModel.findAll({ status: 'overdue', page: 1, limit: 5 }),
      bookModel.getPopularCategories(5),
    ]);

    // Security Monitoring: แสดงเฉพาะ Admin (Librarian ไม่เห็นข้อมูล Audit ด้านความปลอดภัย)
    let security = null;
    if (req.user && req.user.role === 'admin') {
      try {
        const ov = await auditModel.overview();
        security = { counts: ov.counts, alerts: ov.alerts.slice(0, 5), locked_accounts: ov.locked_accounts };
      } catch (err) {
        console.error('[SECURITY] โหลดข้อมูล Security Overview ไม่สำเร็จ:', err.message);
      }
    }

    res.json({
      success: true,
      data: {
        summary: {
          total_titles: Number(bookRow.total_titles),
          total_copies: totalCopies,
          available_copies: availableCopies,
          available_titles: Number(bookRow.available_titles),
          borrowed_copies: Math.max(totalCopies - availableCopies, 0),
          total_members: Number(memberRow.total_members),
          suspended_members: Number(memberRow.suspended_members),
          active_transactions: summary.active,
          active_items: summary.active_items,
          overdue: summary.overdue,
          returned: summary.returned,
          returned_with_fine: summary.returned_with_fine,
          total_fines: summary.total_fines,
        },
        monthly: {
          labels: months.map((m) => m.label),
          values: months.map((m) => countMap[m.key] || 0),
        },
        categories: {
          labels: categoryRows.map((c) => `${c.ddc_code} ${c.name}`),
          values: categoryRows.map((c) => c.total_copies),
        },
        recent,
        overdue: overdue.rows,
        security,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { stats };
