const ApiError = require('../utils/ApiError');
const settingModel = require('../models/settingModel');
const audit = require('../services/auditService');
const { clean } = require('../utils/helpers');

function normalize(row) {
  return {
    library_name: row.library_name,
    fine_per_day: Number(row.fine_per_day),
    loan_days: Number(row.loan_days),
    due_soon_days: Number(row.due_soon_days),
    max_books_default: Number(row.max_books_default),
    updated_at: row.updated_at,
  };
}

// GET /api/settings
async function get(req, res, next) {
  try {
    const row = await settingModel.get();
    res.json({ success: true, data: normalize(row) });
  } catch (err) {
    next(err);
  }
}

// PUT /api/settings (admin)
async function update(req, res, next) {
  try {
    const data = {
      library_name: clean(req.body.library_name, 100) || 'BOOKORA',
      fine_per_day: Number(req.body.fine_per_day),
      loan_days: Number(req.body.loan_days),
      due_soon_days: Number(req.body.due_soon_days),
      max_books_default: Number(req.body.max_books_default),
    };

    const errors = {};
    if (!Number.isFinite(data.fine_per_day) || data.fine_per_day < 0 || data.fine_per_day > 1000) {
      errors.fine_per_day = 'อัตราค่าปรับต้องอยู่ระหว่าง 0-1,000 บาท/วัน';
    }
    if (!Number.isInteger(data.loan_days) || data.loan_days < 1 || data.loan_days > 90) {
      errors.loan_days = 'จำนวนวันยืมต้องเป็นจำนวนเต็ม 1-90 วัน';
    }
    if (!Number.isInteger(data.due_soon_days) || data.due_soon_days < 1 || data.due_soon_days > 30) {
      errors.due_soon_days = 'จำนวนวันแจ้งเตือนล่วงหน้าต้องเป็นจำนวนเต็ม 1-30 วัน';
    }
    if (!Number.isInteger(data.max_books_default) || data.max_books_default < 1 || data.max_books_default > 20) {
      errors.max_books_default = 'โควตาการยืมเริ่มต้นต้องเป็นจำนวนเต็ม 1-20 เล่ม';
    }
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    data.fine_per_day = Math.round(data.fine_per_day * 100) / 100;
    const before = await settingModel.get();
    const row = await settingModel.update(data);
    audit.record(req, {
      eventType: 'setting_change',
      result: 'success',
      severity: 'medium',
      details: {
        before: before ? {
          library_name: before.library_name,
          fine_per_day: Number(before.fine_per_day),
          loan_days: Number(before.loan_days),
          due_soon_days: Number(before.due_soon_days),
          max_books_default: Number(before.max_books_default),
        } : null,
        after: data,
      },
      statusCode: 200,
    });
    res.json({ success: true, message: 'บันทึกการตั้งค่าระบบแล้ว', data: normalize(row) });
  } catch (err) {
    next(err);
  }
}

module.exports = { get, update };
