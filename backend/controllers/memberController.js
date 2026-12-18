const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const userModel = require('../models/userModel');
const settingModel = require('../models/settingModel');
const audit = require('../services/auditService');
const { clean, isEmail, isPhone, isUsername, paginate } = require('../utils/helpers');

function validateMember(body, { requireUsername = false, requirePassword = false } = {}) {
  const data = {
    full_name: clean(body.full_name, 150),
    username: clean(body.username, 50),
    email: clean(body.email, 150).toLowerCase(),
    phone: clean(body.phone, 20),
    classroom: clean(body.classroom, 50),
    status: body.status === 'suspended' ? 'suspended' : 'active',
    max_books: Number(body.max_books),
    password: String(body.password || ''),
  };

  const errors = {};
  if (data.full_name.length < 2) errors.full_name = 'กรุณากรอกชื่อ-นามสกุล';
  if (requireUsername && !isUsername(data.username)) errors.username = 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ ตัวเลข จุด หรือขีดล่าง 4-30 ตัวอักษร';
  if (!isEmail(data.email)) errors.email = 'รูปแบบอีเมลไม่ถูกต้อง';
  if (!isPhone(data.phone)) errors.phone = 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 9-10 หลัก';
  if (!data.classroom) errors.classroom = 'กรุณากรอกห้องเรียน';
  if (!Number.isInteger(data.max_books) || data.max_books < 1 || data.max_books > 20) {
    errors.max_books = 'โควตาการยืมต้องเป็นจำนวนเต็ม 1-20 เล่ม';
  }
  if (requirePassword && data.password.length < 6) errors.password = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
  else if (data.password && (data.password.length < 6 || data.password.length > 72)) errors.password = 'รหัสผ่านต้องมี 6-72 ตัวอักษร';

  return { errors, data };
}

// GET /api/members?search=&status=&page=&limit=  (admin, librarian)
async function list(req, res, next) {
  try {
    const { page, limit } = paginate(req.query, 10);
    const result = await userModel.findMembers({
      search: clean(req.query.search, 100),
      status: clean(req.query.status, 20),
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

// GET /api/members/:id
async function getOne(req, res, next) {
  try {
    const member = await userModel.getMemberDetail(req.params.id);
    if (!member) throw new ApiError(404, 'ไม่พบข้อมูลสมาชิก');
    res.json({ success: true, data: member });
  } catch (err) {
    next(err);
  }
}

// POST /api/members (admin, librarian)
async function create(req, res, next) {
  try {
    const { errors, data } = validateMember(req.body, { requireUsername: true, requirePassword: true });
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    if (await userModel.findByUsername(data.username)) {
      throw new ApiError(409, 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว', { username: 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว' });
    }
    if (await userModel.findByEmail(data.email)) {
      throw new ApiError(409, 'อีเมลนี้ถูกใช้งานแล้ว', { email: 'อีเมลนี้ถูกใช้งานแล้ว' });
    }

    const hash = await bcrypt.hash(data.password, 10);
    const conn = await pool.getConnection();
    let id;
    try {
      await conn.beginTransaction();
      id = await userModel.create(conn, {
        username: data.username,
        password: hash,
        full_name: data.full_name,
        email: data.email,
        phone: data.phone,
        classroom: data.classroom,
        role: 'member',
        status: data.status,
        max_books: data.max_books,
      });
      await userModel.setMemberCode(conn, id, `M${String(id).padStart(3, '0')}`);
      await conn.commit();
    } catch (err) {
      await conn.rollback().catch(() => {});
      throw err;
    } finally {
      conn.release();
    }

    const member = await userModel.getMemberDetail(id);
    audit.record(req, {
      eventType: 'member_create',
      result: 'success',
      severity: 'info',
      details: { member_id: id, username: data.username, member_code: `M${String(id).padStart(3, '0')}`, status: data.status, max_books: data.max_books },
      statusCode: 201,
    });
    res.status(201).json({ success: true, message: 'เพิ่มสมาชิกสำเร็จ', data: member });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'member_create',
        result: 'failure',
        severity: 'low',
        details: { reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// PUT /api/members/:id
async function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await userModel.getMemberDetail(id);
    if (!existing) throw new ApiError(404, 'ไม่พบข้อมูลสมาชิก');

    const { errors, data } = validateMember(req.body);
    if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'รหัสสมาชิกไม่ถูกต้อง');
    if (data.max_books < existing.active_books) {
      errors.max_books = `โควตาต้องไม่น้อยกว่าจำนวนหนังสือที่กำลังยืมอยู่ (${existing.active_books} เล่ม)`;
    }
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    const duplicate = await userModel.findByEmail(data.email, id);
    if (duplicate) throw new ApiError(409, 'อีเมลนี้ถูกใช้งานโดยบัญชีอื่น', { email: 'อีเมลนี้ถูกใช้งานแล้ว' });

    const payload = { ...data, password: data.password ? await bcrypt.hash(data.password, 10) : null };
    await userModel.updateMember(id, payload);

    const member = await userModel.getMemberDetail(id);
    audit.record(req, {
      eventType: 'member_update',
      result: 'success',
      severity: 'info',
      details: {
        member_id: id,
        username: existing.username,
        fields: ['full_name', 'email', 'phone', 'classroom', 'status', 'max_books'].concat(data.password ? ['password'] : []),
        status_changed: existing.status !== data.status,
        new_status: data.status,
      },
      statusCode: 200,
    });
    res.json({ success: true, message: 'แก้ไขข้อมูลสมาชิกสำเร็จ', data: member });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'member_update',
        result: 'failure',
        severity: 'low',
        details: { member_id: Number(req.params.id) || null, reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// DELETE /api/members/:id
async function remove(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await userModel.getMemberDetail(id);
    if (!existing) throw new ApiError(404, 'ไม่พบข้อมูลสมาชิก');

    if (existing.active_books > 0) {
      throw new ApiError(400, `ไม่สามารถลบสมาชิกได้ เนื่องจากยังมีหนังสือค้างยืมอยู่ ${existing.active_books} เล่ม`);
    }
    await userModel.removeMember(id);
    audit.record(req, {
      eventType: 'member_delete',
      result: 'success',
      severity: 'medium',
      details: { member_id: id, username: existing.username, member_code: existing.member_code },
      statusCode: 200,
    });
    res.json({ success: true, message: 'ลบสมาชิกสำเร็จ' });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'member_delete',
        result: 'failure',
        severity: 'medium',
        details: { member_id: Number(req.params.id) || null, reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    next(err);
  }
}

// GET /api/members/options?search= (สำหรับ dropdown ในหน้ายืมหนังสือ)
async function options(req, res, next) {
  try {
    const result = await userModel.findMembers({ search: clean(req.query.search, 100), page: 1, limit: 100 });
    res.json({
      success: true,
      data: result.rows.map((m) => ({
        id: m.id,
        member_code: m.member_code,
        username: m.username,
        full_name: m.full_name,
        classroom: m.classroom,
        status: m.status,
        max_books: m.max_books,
        active_books: m.active_books,
      })),
    });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/members/:id/role (Admin เท่านั้น — Audit Log event role_change)
async function changeRole(req, res, next) {
  try {
    const id = Number(req.params.id);
    const target = await userModel.findSecurityTarget(id);
    if (!target) throw new ApiError(404, 'ไม่พบข้อมูลผู้ใช้');

    if (target.id === req.user.id) {
      throw new ApiError(400, 'ไม่สามารถเปลี่ยนบทบาทของบัญชีตัวเองได้');
    }
    if (target.role === 'admin' && req.body.role !== 'admin') {
      const [admins] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND status = 'active'");
      if (Number(admins[0].total) <= 1) {
        throw new ApiError(400, 'ไม่สามารถลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายได้');
      }
    }
    if (target.role === req.body.role) {
      return res.json({ success: true, message: 'บทบาทของผู้ใช้ไม่มีการเปลี่ยนแปลง', data: await userModel.findById(id) });
    }

    await userModel.updateRole(id, req.body.role);
    if (req.body.role === 'member' && !target.member_code) {
      await userModel.setMemberCode(pool, id, `M${String(id).padStart(3, '0')}`);
    }

    audit.record(req, {
      eventType: 'role_change',
      result: 'success',
      severity: 'high',
      details: { target_user_id: id, username: target.username, old_role: target.role, new_role: req.body.role },
      statusCode: 200,
    });

    const user = await userModel.findById(id);
    return res.json({ success: true, message: 'เปลี่ยนบทบาทผู้ใช้สำเร็จ', data: user });
  } catch (err) {
    if (err && err.isApiError && ![401, 403].includes(err.status)) {
      audit.record(req, {
        eventType: 'role_change',
        result: 'failure',
        severity: 'medium',
        details: { target_user_id: Number(req.params.id) || null, requested_role: req.body && req.body.role, reason: String(err.message || '').slice(0, 160) },
        statusCode: err.status,
      });
    }
    return next(err);
  }
}

// PATCH /api/members/:id/status (Admin เท่านั้น — ระงับ/เปิดใช้งานบัญชี)
async function changeStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const target = await userModel.findSecurityTarget(id);
    if (!target) throw new ApiError(404, 'ไม่พบข้อมูลผู้ใช้');

    if (target.id === req.user.id) throw new ApiError(400, 'ไม่สามารถเปลี่ยนสถานะบัญชีของตัวเองได้');
    if (target.role === 'admin') throw new ApiError(400, 'ไม่สามารถเปลี่ยนสถานะบัญชีผู้ดูแลระบบได้');
    if (target.status === req.body.status) {
      return res.json({ success: true, message: 'สถานะบัญชีไม่มีการเปลี่ยนแปลง', data: target });
    }

    await userModel.setStatus(id, req.body.status);
    audit.record(req, {
      eventType: 'account_status_change',
      result: 'success',
      severity: 'medium',
      details: { target_user_id: id, username: target.username, role: target.role, old_status: target.status, new_status: req.body.status },
      statusCode: 200,
    });
    return res.json({
      success: true,
      message: req.body.status === 'suspended' ? 'ระงับการใช้งานบัญชีแล้ว' : 'เปิดใช้งานบัญชีแล้ว',
      data: await userModel.findSecurityTarget(id),
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/settings - ต้องมีสำหรับค่าตั้งต้นเมื่อเพิ่มสมาชิก (ส่งผ่านหน้าตั้งค่า)
module.exports = { list, getOne, create, update, remove, options, settingModel, changeRole, changeStatus };
