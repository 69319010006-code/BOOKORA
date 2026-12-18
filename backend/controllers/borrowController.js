const ApiError = require('../utils/ApiError');
const borrowModel = require('../models/borrowModel');
const borrowService = require('../services/borrowService');
const { refreshDueNotifications } = require('../services/notificationService');
const audit = require('../services/auditService');
const { clean, paginate } = require('../utils/helpers');

// GET /api/borrows?search=&status=&page=&limit=  (staff เห็นทั้งหมด, member เห็นเฉพาะของตัวเอง)
async function list(req, res, next) {
  try {
    await refreshDueNotifications();
    const { page, limit } = paginate(req.query, 10);
    const isMember = req.user.role === 'member';
    const userId = isMember ? req.user.id : (Number(req.query.user_id) || null);

    // Member ส่ง user_id ของคนอื่นมาเพื่อพยายามดูข้อมูลคนอื่น → บันทึกเหตุการณ์ (แต่ยังบังคับใช้เฉพาะของตัวเอง)
    if (isMember && req.query.user_id && Number(req.query.user_id) !== Number(req.user.id)) {
      audit.record(req, {
        eventType: 'idor_attempt',
        result: 'failure',
        severity: 'high',
        details: { reason: 'member_requested_other_user_borrows', requested_user_id: Number(req.query.user_id) },
        statusCode: 200,
      });
    }

    const result = await borrowModel.findAll({
      search: clean(req.query.search, 100),
      status: clean(req.query.status, 20) || 'all',
      userId,
      page,
      limit,
    });

    res.json({
      success: true,
      data: result.rows,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/borrows/:id
async function getOne(req, res, next) {
  try {
    const tx = await borrowModel.findById(Number(req.params.id));
    if (!tx) throw new ApiError(404, 'ไม่พบรายการยืมนี้');
    if (req.user.role === 'member' && Number(tx.user_id) !== Number(req.user.id)) {
      audit.record(req, {
        eventType: 'idor_attempt',
        result: 'failure',
        severity: 'high',
        details: { reason: 'member_requested_other_transaction', transaction_id: tx.id, owner_user_id: Number(tx.user_id) },
        statusCode: 403,
      });
      throw new ApiError(403, 'คุณสามารถดูได้เฉพาะรายการยืมของตนเองเท่านั้น');
    }
    res.json({ success: true, data: tx });
  } catch (err) {
    next(err);
  }
}

// POST /api/borrows { member_id?, items: [{ book_id, qty }] }
// staff เลือกสมาชิกได้, member ยืมให้ตัวเอง (Server ใช้ req.user.id เสมอ)
async function create(req, res, next) {
  try {
    const result = await borrowService.borrowBooks({
      actor: req.user,
      memberId: req.body.member_id,
      items: req.body.items,
    });
    audit.record(req, {
      eventType: 'borrow',
      result: 'success',
      severity: 'info',
      details: {
        transaction_id: result.id,
        borrow_code: result.borrow_code,
        member_id: Number(result.user_id),
        member_code: result.member_code,
        total_items: Number(result.total_items),
        total_books: (result.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0),
      },
      statusCode: 201,
    });
    res.status(201).json({ success: true, message: 'ยืมหนังสือสำเร็จ', data: result });
  } catch (err) {
    if (err && err.isApiError) {
      audit.record(req, {
        eventType: 'borrow',
        result: 'failure',
        severity: err.status === 403 ? 'high' : 'low',
        details: { reason: String(err.message || '').slice(0, 180) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// POST /api/borrows/:id/return
async function returnBook(req, res, next) {
  try {
    const result = await borrowService.returnTransaction({ actor: req.user, txId: req.params.id });
    const fine = Number(result.fine_amount) || 0;
    const message = fine > 0
      ? `คืนหนังสือสำเร็จ ค่าปรับ ${fine.toFixed(2)} บาท`
      : 'คืนหนังสือสำเร็จ ไม่มีค่าปรับ';
    audit.record(req, {
      eventType: 'return',
      result: 'success',
      severity: 'info',
      details: {
        transaction_id: result.id,
        borrow_code: result.borrow_code,
        member_id: Number(result.user_id),
        fine_amount: fine,
      },
      statusCode: 200,
    });
    res.json({ success: true, message, data: result });
  } catch (err) {
    if (err && err.isApiError) {
      const isOwnerViolation = err.status === 403;
      audit.record(req, {
        eventType: isOwnerViolation ? 'idor_attempt' : 'return',
        result: 'failure',
        severity: isOwnerViolation ? 'high' : 'medium',
        details: {
          reason: isOwnerViolation ? 'member_requested_return_of_other_transaction' : String(err.message || '').slice(0, 180),
          transaction_id: Number(req.params.id) || null,
        },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

module.exports = { list, getOne, create, returnBook };
