const ApiError = require('../utils/ApiError');
const notificationModel = require('../models/notificationModel');
const { refreshDueNotifications } = require('../services/notificationService');
const audit = require('../services/auditService');

// GET /api/notifications — รายการแจ้งเตือนของผู้ใช้ปัจจุบัน (สร้างแจ้งเตือนใกล้ครบกำหนด/เกินกำหนดก่อน)
async function list(req, res, next) {
  try {
    await refreshDueNotifications();
    const [rows, unread] = await Promise.all([
      notificationModel.listByUser(req.user.id, req.query.limit || 50),
      notificationModel.unreadCount(req.user.id),
    ]);
    res.json({ success: true, data: rows, unread });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/notifications/:id/read
async function markRead(req, res, next) {
  try {
    const ok = await notificationModel.markRead(Number(req.params.id), req.user.id);
    if (!ok) {
      audit.record(req, {
        eventType: 'access_denied',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'notification_not_owned_or_missing', notification_id: Number(req.params.id) },
        statusCode: 404,
      });
      throw new ApiError(404, 'ไม่พบการแจ้งเตือนนี้');
    }
    res.json({ success: true, message: 'อ่านการแจ้งเตือนแล้ว' });
  } catch (err) {
    next(err);
  }
}

// POST /api/notifications/read-all
async function markAllRead(req, res, next) {
  try {
    await notificationModel.markAllRead(req.user.id);
    res.json({ success: true, message: 'อ่านการแจ้งเตือนทั้งหมดแล้ว' });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, markRead, markAllRead };
