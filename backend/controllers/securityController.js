const ApiError = require('../utils/ApiError');
const audit = require('../services/auditService');
const auditModel = require('../models/auditModel');
const userModel = require('../models/userModel');

// GET /api/security/overview (Admin)
async function overview(req, res, next) {
  try {
    const data = await auditModel.overview();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// GET /api/security/logs?event_type=&result=&severity=&search=&page=&limit= (Admin)
async function logs(req, res, next) {
  try {
    const result = await auditModel.findAll({
      eventType: req.query.event_type || '',
      result: req.query.result || '',
      severity: req.query.severity || '',
      search: req.query.search || '',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({
      success: true,
      data: result.rows,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/security/locked-accounts (Admin)
async function lockedAccounts(req, res, next) {
  try {
    const rows = await auditModel.findLockedAccounts();
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

// POST /api/security/unlock { user_id } (Admin) — ปลดล็อกบัญชีที่ถูกจำกัดชั่วคราว
async function unlock(req, res, next) {
  try {
    const userId = Number(req.body.user_id);
    const target = await userModel.findSecurityTarget(userId);
    if (!target) throw new ApiError(404, 'ไม่พบข้อมูลผู้ใช้');

    await userModel.unlockAccount(userId);
    audit.record(req, {
      eventType: 'unlock_account',
      result: 'success',
      severity: 'medium',
      details: { target_user_id: userId, username: target.username, role: target.role },
      statusCode: 200,
    });
    const updated = await userModel.findSecurityTarget(userId);
    res.json({ success: true, message: `ปลดล็อกบัญชี ${target.username} แล้ว`, data: updated });
  } catch (err) {
    if (err && err.isApiError) {
      audit.record(req, {
        eventType: 'unlock_account',
        result: 'failure',
        severity: 'low',
        details: { target_user_id: Number(req.body && req.body.user_id) || null, reason: String(err.message || '').slice(0, 140) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// PATCH /api/security/accounts/:id/status { status } (Admin) — ระงับ/เปิดใช้งานบัญชีที่สงสัย
async function setAccountStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const target = await userModel.findSecurityTarget(id);
    if (!target) throw new ApiError(404, 'ไม่พบข้อมูลผู้ใช้');

    if (target.id === req.user.id) throw new ApiError(400, 'ไม่สามารถเปลี่ยนสถานะบัญชีของตัวเองได้');
    if (target.role === 'admin') throw new ApiError(400, 'ไม่สามารถเปลี่ยนสถานะบัญชีผู้ดูแลระบบได้');

    if (target.status !== req.body.status) {
      await userModel.setStatus(id, req.body.status);
      audit.record(req, {
        eventType: 'account_status_change',
        result: 'success',
        severity: 'medium',
        details: {
          target_user_id: id,
          username: target.username,
          role: target.role,
          old_status: target.status,
          new_status: req.body.status,
        },
        statusCode: 200,
      });
    }
    res.json({
      success: true,
      message: req.body.status === 'suspended' ? 'ระงับการใช้งานบัญชีแล้ว' : 'เปิดใช้งานบัญชีแล้ว',
      data: await userModel.findSecurityTarget(id),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { overview, logs, lockedAccounts, unlock, setAccountStatus };
