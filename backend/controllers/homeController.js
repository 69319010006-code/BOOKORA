const pool = require('../config/db');
const bookModel = require('../models/bookModel');
const categoryModel = require('../models/categoryModel');
const borrowModel = require('../models/borrowModel');
const settingModel = require('../models/settingModel');
const userModel = require('../models/userModel');
const notificationModel = require('../models/notificationModel');
const { refreshDueNotifications } = require('../services/notificationService');

// GET /api/home — ข้อมูลหน้าแรก (เปิดดูได้ทั้งสาธารณะและสมาชิก)
async function index(req, res, next) {
  try {
    await refreshDueNotifications();

    const [featured, popular, newBooks, categories, settings, statRows] = await Promise.all([
      bookModel.findFeatured(),
      bookModel.findPopular(6),
      bookModel.findNew(6),
      categoryModel.findAll(),
      settingModel.get(),
      pool.query(
        `SELECT (SELECT COUNT(*) FROM books) AS total_titles,
           (SELECT COALESCE(SUM(total_copies), 0) FROM books) AS total_copies,
           (SELECT COALESCE(SUM(available_copies), 0) FROM books) AS available_copies,
           (SELECT COUNT(*) FROM users WHERE role = 'member') AS total_members`
      ),
    ]);
    const s = statRows[0][0];

    const data = {
      library_name: settings ? settings.library_name : 'BOOKORA',
      settings: {
        fine_per_day: settings ? Number(settings.fine_per_day) : 5,
        loan_days: settings ? Number(settings.loan_days) : 14,
        due_soon_days: settings ? Number(settings.due_soon_days) : 3,
      },
      stats: {
        total_titles: Number(s.total_titles),
        total_copies: Number(s.total_copies),
        available_copies: Number(s.available_copies),
        total_members: Number(s.total_members),
      },
      featured,
      popular,
      new_books: newBooks,
      categories,
      user: req.user || null,
      activity: null,
    };

    if (req.user) {
      const [activeLoans, activeBooks, unread] = await Promise.all([
        borrowModel.activeByUser(req.user.id),
        userModel.countActiveBooks(req.user.id),
        notificationModel.unreadCount(req.user.id),
      ]);
      const dueSoonDays = settings ? Number(settings.due_soon_days) : 3;
      data.activity = {
        active_loans: activeLoans,
        active_books: activeBooks,
        max_books: Number(req.user.max_books),
        unread_notifications: unread,
        due_soon: activeLoans.filter((l) => l.status === 'borrowed' && l.days_left > 0 && l.days_left <= dueSoonDays),
        overdue: activeLoans.filter((l) => l.status === 'overdue'),
      };
    }

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = { index };
