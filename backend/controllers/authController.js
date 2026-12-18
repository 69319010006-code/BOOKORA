const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const ApiError = require('../utils/ApiError');
const userModel = require('../models/userModel');
const settingModel = require('../models/settingModel');
const notificationModel = require('../models/notificationModel');
const { refreshDueNotifications } = require('../services/notificationService');
const audit = require('../services/auditService');
const { ensureCsrfToken, rotateCsrfToken } = require('../middleware/security');
const { toInt } = require('../utils/helpers');

const LOGIN_MAX_ATTEMPTS = Number(process.env.LOGIN_MAX_ATTEMPTS) > 0 ? Number(process.env.LOGIN_MAX_ATTEMPTS) : 5;
const LOGIN_LOCK_MINUTES = Number(process.env.LOGIN_LOCK_MINUTES) > 0 ? Number(process.env.LOGIN_LOCK_MINUTES) : 15;
// ใช้เทียบรหัสผ่านหลอกเมื่อไม่พบผู้ใช้ เพื่อลดความต่างเวลาตอบสนอง (Timing Attack / Username Enumeration)
const DUMMY_HASH = bcrypt.hashSync('bookora-dummy-password-for-timing', 10);

const SESSION_COOKIE = process.env.SESSION_NAME || 'bookora.sid';
const SECURE_COOKIE = process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';

function regenerateAndLogin(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      rotateCsrfToken(req); // ออก CSRF Token ใหม่ทุกครั้งที่ Login สำเร็จ (กัน Session/Token Fixation)
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function isLocked(user) {
  if (!user || !user.locked_until) return false;
  const until = new Date(String(user.locked_until).replace(' ', 'T'));
  return !Number.isNaN(until.getTime()) && until.getTime() > Date.now();
}

// POST /api/auth/login
async function login(req, res, next) {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    const user = await userModel.findByUsername(username);

    // 1) บัญชีถูกจำกัดชั่วคราวจากการล้มเหลวหลายครั้ง (ไม่ล็อกถาวร — หมดอายุอัตโนมัติ / Admin ปลดล็อกได้)
    if (user && isLocked(user)) {
      audit.record(req, {
        userId: user.id,
        username: user.username,
        role: user.role,
        eventType: 'login',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'account_temporarily_locked' },
        statusCode: 423,
      });
      throw new ApiError(423, `บัญชีนี้ถูกจำกัดการเข้าสู่ระบบชั่วคราว ${LOGIN_LOCK_MINUTES} นาที จากการเข้าสู่ระบบล้มเหลวหลายครั้ง กรุณาลองใหม่ภายหลังหรือติดต่อผู้ดูแลระบบ`, null, 'ACCOUNT_LOCKED');
    }

    const matched = user
      ? await bcrypt.compare(password, user.password)
      : (await bcrypt.compare(password, DUMMY_HASH), false);

    // 2) ข้อมูลไม่ถูกต้อง — ไม่บอกว่าผิดที่ชื่อผู้ใช้หรือรหัสผ่าน (กัน Enumeration)
    if (!user || !matched) {
      if (user) {
        const failures = (Number(user.failed_login_attempts) || 0) + 1;
        if (failures >= LOGIN_MAX_ATTEMPTS) {
          await userModel.lockAccount(user.id, LOGIN_LOCK_MINUTES);
          audit.record(req, {
            userId: user.id,
            username: user.username,
            role: user.role,
            eventType: 'suspicious_login',
            result: 'failure',
            severity: 'critical',
            details: {
              reason: 'multiple_failed_logins_account_locked',
              attempts: failures,
              lock_minutes: LOGIN_LOCK_MINUTES,
              ip: audit.clientIp(req),
            },
            statusCode: 423,
          });
          audit.alertAdmins({
            title: 'แจ้งเตือนความปลอดภัย: บัญชีถูกจำกัดการเข้าสู่ระบบ',
            message: `บัญชี ${user.username} เข้าสู่ระบบล้มเหลว ${failures} ครั้ง ถูกจำกัดชั่วคราว ${LOGIN_LOCK_MINUTES} นาที (IP ${audit.clientIp(req) || '-'})`,
            dedupeKey: `lock:${user.id}`,
          });
          throw new ApiError(423, `เข้าสู่ระบบล้มเหลวหลายครั้งเกินกำหนด บัญชีนี้ถูกจำกัดการเข้าสู่ระบบชั่วคราว ${LOGIN_LOCK_MINUTES} นาที กรุณาลองใหม่ภายหลังหรือติดต่อผู้ดูแลระบบ`, null, 'ACCOUNT_LOCKED');
        }
        await userModel.registerLoginFailure(user.id);
        audit.record(req, {
          userId: user.id,
          username: user.username,
          role: user.role,
          eventType: 'login',
          result: 'failure',
          severity: failures >= 3 ? 'medium' : 'low',
          details: { reason: 'bad_credentials', attempts: failures },
          statusCode: 401,
        });
      } else {
        audit.record(req, {
          username: String(username).slice(0, 50),
          eventType: 'login',
          result: 'failure',
          severity: 'low',
          details: { reason: 'bad_credentials' },
          statusCode: 401,
        });
      }
      throw new ApiError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    // 3) บัญชีถูกระงับการใช้งาน
    if (user.status !== 'active') {
      audit.record(req, {
        userId: user.id,
        username: user.username,
        role: user.role,
        eventType: 'login',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'account_suspended' },
        statusCode: 403,
      });
      throw new ApiError(403, 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ', null, 'ACCOUNT_SUSPENDED');
    }

    // 4) ตรวจ Login ผิดปกติ: เข้าสู่ระบบจาก IP ที่ต่างจากครั้งก่อน
    const currentIp = audit.clientIp(req);
    if (user.last_login_ip && currentIp && user.last_login_ip !== currentIp) {
      audit.record(req, {
        userId: user.id,
        username: user.username,
        role: user.role,
        eventType: 'abnormal_login',
        result: 'success',
        severity: 'medium',
        details: { reason: 'new_ip_address', previous_ip: user.last_login_ip, current_ip: currentIp },
      });
      audit.alertAdmins({
        title: 'แจ้งเตือนความปลอดภัย: เข้าสู่ระบบจาก IP ใหม่',
        message: `บัญชี ${user.username} (${user.role}) เข้าสู่ระบบจาก IP ${currentIp} ต่างจากครั้งก่อน (${user.last_login_ip})`,
        dedupeKey: `abnormal:${user.id}:${currentIp}`,
      });
    }

    await userModel.markLoginSuccess(user.id, currentIp);
    await regenerateAndLogin(req, user.id);

    const safeUser = await userModel.findById(user.id);
    const csrfToken = ensureCsrfToken(req);

    audit.record(req, {
      userId: user.id,
      username: user.username,
      role: user.role,
      eventType: 'login',
      result: 'success',
      severity: 'info',
      details: { method: 'password' },
      statusCode: 200,
    });

    res.json({ success: true, message: 'เข้าสู่ระบบสำเร็จ', data: safeUser, csrfToken });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/register (สมัครสมาชิกด้วยตัวเอง — บังคับ role = member ที่ฝั่ง Server)
async function register(req, res, next) {
  try {
    const data = {
      full_name: req.body.full_name,
      username: req.body.username,
      email: String(req.body.email || '').toLowerCase(),
      phone: req.body.phone,
      classroom: req.body.classroom,
      password: String(req.body.password || ''),
    };
    const confirm = String(req.body.confirm_password || '');

    const errors = {};
    if (data.full_name.length < 2) errors.full_name = 'กรุณากรอกชื่อ-นามสกุล';
    if (!/^[A-Za-z0-9_.]{4,30}$/.test(data.username)) errors.username = 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ ตัวเลข จุด หรือขีดล่าง 4-30 ตัวอักษร';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errors.email = 'รูปแบบอีเมลไม่ถูกต้อง';
    if (!/^[0-9+\-\s]{9,15}$/.test(data.phone)) errors.phone = 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 9-10 หลัก';
    if (!data.classroom) errors.classroom = 'กรุณากรอกห้องเรียน';
    if (data.password.length < 6) errors.password = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
    else if (data.password.length > 72) errors.password = 'รหัสผ่านต้องไม่เกิน 72 ตัวอักษร';
    if (confirm && confirm !== data.password) errors.confirm_password = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    if (await userModel.findByUsername(data.username)) {
      throw new ApiError(409, 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว', { username: 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว' });
    }
    if (await userModel.findByEmail(data.email)) {
      throw new ApiError(409, 'อีเมลนี้ถูกใช้งานแล้ว', { email: 'อีเมลนี้ถูกใช้งานแล้ว' });
    }

    const settings = await settingModel.get();
    const hash = await bcrypt.hash(data.password, 10);

    const conn = await pool.getConnection();
    let userId;
    try {
      await conn.beginTransaction();
      userId = await userModel.create(conn, {
        username: data.username,
        password: hash,
        full_name: data.full_name,
        email: data.email,
        phone: data.phone,
        classroom: data.classroom,
        role: 'member', // ห้ามรับ role จาก Client
        status: 'active',
        max_books: settings ? settings.max_books_default : 3,
      });
      await userModel.setMemberCode(conn, userId, `M${String(userId).padStart(3, '0')}`);
      await conn.commit();
    } catch (err) {
      await conn.rollback().catch(() => {});
      throw err;
    } finally {
      conn.release();
    }

    await regenerateAndLogin(req, userId);
    const safeUser = await userModel.findById(userId);
    const csrfToken = ensureCsrfToken(req);

    audit.record(req, {
      userId,
      username: data.username,
      role: 'member',
      eventType: 'register',
      result: 'success',
      severity: 'info',
      details: { source: 'self_register' },
      statusCode: 201,
    });

    res.status(201).json({ success: true, message: 'สมัครสมาชิกสำเร็จ', data: safeUser, csrfToken });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/logout (ต้อง Login + CSRF)
function logout(req, res, next) {
  if (!req.session) return res.json({ success: true, message: 'ออกจากระบบสำเร็จ' });
  const user = req.user;
  audit.record(req, {
    userId: user ? user.id : null,
    username: user ? user.username : null,
    role: user ? user.role : null,
    eventType: 'logout',
    result: 'success',
    severity: 'info',
    statusCode: 200,
  });
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: SECURE_COOKIE });
    return res.json({ success: true, message: 'ออกจากระบบสำเร็จ' });
  });
}

// GET /api/auth/csrf — ออก CSRF Token ผูกกับ Session ปัจจุบัน (ไม่ต้อง Login)
function csrf(req, res, next) {
  try {
    const csrfToken = ensureCsrfToken(req);
    req.session.save((err) => {
      if (err) return next(err);
      return res.json({ success: true, csrfToken });
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me — ตรวจสอบผู้ใช้ปัจจุบัน (ถ้าไม่ได้ Login จะได้ user = null พร้อม CSRF Token)
async function me(req, res, next) {
  try {
    const csrfToken = ensureCsrfToken(req);
    if (!req.user) {
      req.session.save((err) => {
        if (err) return next(err);
        return res.json({ success: true, data: { user: null, stats: null, csrfToken } });
      });
      return;
    }

    await refreshDueNotifications();
    const [activeBooks, activeTransactions, unread] = await Promise.all([
      userModel.countActiveBooks(req.user.id),
      userModel.countActiveTransactions(req.user.id),
      notificationModel.unreadCount(req.user.id),
    ]);
    res.json({
      success: true,
      data: {
        user: req.user,
        stats: { active_books: activeBooks, active_transactions: activeTransactions, unread_notifications: unread },
        csrfToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/auth/profile (แก้ไขได้เฉพาะข้อมูลของตัวเอง — userId จาก Session เท่านั้น)
async function updateProfile(req, res, next) {
  try {
    const data = {
      full_name: req.body.full_name,
      email: String(req.body.email || '').toLowerCase(),
      phone: req.body.phone,
      classroom: req.body.classroom,
    };
    const errors = {};
    if (data.full_name.length < 2) errors.full_name = 'กรุณากรอกชื่อ-นามสกุล';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errors.email = 'รูปแบบอีเมลไม่ถูกต้อง';
    if (!/^[0-9+\-\s]{9,15}$/.test(data.phone)) errors.phone = 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 9-10 หลัก';
    if (!data.classroom) errors.classroom = 'กรุณากรอกห้องเรียน';
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    const duplicate = await userModel.findByEmail(data.email, req.user.id);
    if (duplicate) throw new ApiError(409, 'อีเมลนี้ถูกใช้งานโดยบัญชีอื่น', { email: 'อีเมลนี้ถูกใช้งานแล้ว' });

    await userModel.updateProfile(req.user.id, data);
    const user = await userModel.findById(req.user.id);

    audit.record(req, {
      eventType: 'profile_update',
      result: 'success',
      severity: 'info',
      details: { fields: ['full_name', 'email', 'phone', 'classroom'] },
    });

    res.json({ success: true, message: 'บันทึกข้อมูลส่วนตัวสำเร็จ', data: user });
  } catch (err) {
    next(err);
  }
}

// PUT /api/auth/password
async function changePassword(req, res, next) {
  try {
    const currentPassword = String(req.body.current_password || '');
    const newPassword = String(req.body.new_password || '');
    const confirm = String(req.body.confirm_password || '');

    const errors = {};
    if (!currentPassword) errors.current_password = 'กรุณากรอกรหัสผ่านปัจจุบัน';
    if (newPassword.length < 6) errors.new_password = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร';
    else if (newPassword.length > 72) errors.new_password = 'รหัสผ่านใหม่ต้องไม่เกิน 72 ตัวอักษร';
    if (confirm && confirm !== newPassword) errors.confirm_password = 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน';
    if (Object.keys(errors).length) throw new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors);

    const full = await userModel.findByIdWithPassword(req.user.id);
    if (!full || !(await bcrypt.compare(currentPassword, full.password))) {
      audit.record(req, {
        eventType: 'password_change',
        result: 'failure',
        severity: 'medium',
        details: { reason: 'wrong_current_password' },
        statusCode: 400,
      });
      throw new ApiError(400, 'รหัสผ่านปัจจุบันไม่ถูกต้อง', { current_password: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }
    if (currentPassword === newPassword) {
      throw new ApiError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน', { new_password: 'กรุณาตั้งรหัสผ่านใหม่ที่ไม่ซ้ำเดิม' });
    }

    await userModel.updatePassword(req.user.id, await bcrypt.hash(newPassword, 10));
    // ออก Session ID ใหม่หลังเปลี่ยนรหัสผ่าน (ลดความเสี่ยง Session เดิมถูกนำไปใช้ต่อ)
    await regenerateAndLogin(req, req.user.id);
    const csrfToken = ensureCsrfToken(req);

    audit.record(req, {
      eventType: 'password_change',
      result: 'success',
      severity: 'medium',
      details: {},
    });

    res.json({ success: true, message: 'เปลี่ยนรหัสผ่านสำเร็จ', csrfToken });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, register, logout, csrf, me, updateProfile, changePassword, toInt };
