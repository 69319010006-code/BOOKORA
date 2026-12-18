const pool = require('../config/db');
const settingModel = require('../models/settingModel');
const borrowModel = require('../models/borrowModel');
const notificationModel = require('../models/notificationModel');
const { thaiDate } = require('../utils/helpers');

/**
 * สร้าง Notification อัตโนมัติสำหรับหนังสือใกล้ครบกำหนดคืนและหนังสือเกินกำหนดคืน
 * ทำงานแบบ idempotent: แต่ละใบยืมจะถูกแจ้งเตือนแต่ละประเภทเพียงครั้งเดียว
 * (ตรวจจาก notifications ที่มี type + ref_id ตรงกับใบยืมนั้น)
 */
async function refreshDueNotifications() {
  try {
    const settings = await settingModel.get();
    if (!settings) return;

    const overdueList = await borrowModel.findUnnotifiedOverdue();
    for (const row of overdueList) {
      await notificationModel.create(pool, {
        userId: row.user_id,
        type: 'overdue',
        title: 'หนังสือเกินกำหนดคืน',
        message: `ใบยืม ${row.borrow_code} เกินกำหนดคืนแล้ว ${row.days_late} วัน กรุณานำหนังสือมาคืนที่ห้องสมุดโดยเร็ว`,
        refId: row.id,
      });
    }

    const dueSoonList = await borrowModel.findUnnotifiedDueSoon(Number(settings.due_soon_days));
    for (const row of dueSoonList) {
      const when = row.days_left === 0 ? 'วันนี้' : `อีก ${row.days_left} วัน`;
      await notificationModel.create(pool, {
        userId: row.user_id,
        type: 'due_soon',
        title: 'หนังสือใกล้ถึงกำหนดคืน',
        message: `ใบยืม ${row.borrow_code} ครบกำหนดคืนวันที่ ${thaiDate(row.due_date)} (${when})`,
        refId: row.id,
      });
    }
  } catch (err) {
    console.error('[NOTIFICATION] สร้างการแจ้งเตือนอัตโนมัติไม่สำเร็จ:', err.message);
  }
}

module.exports = { refreshDueNotifications };
