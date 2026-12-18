const categoryModel = require('../models/categoryModel');

// GET /api/categories — หมวดหมู่ DDC 10 หมวด พร้อมจำนวนหนังสือ (เปิดดูได้สาธารณะ)
async function list(req, res, next) {
  try {
    const rows = await categoryModel.findAll();
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = { list };
