const multer = require('multer');
const audit = require('../services/auditService');

const IS_PROD = process.env.NODE_ENV === 'production';

// 404 สำหรับเส้นทาง API ที่ไม่มีอยู่
function notFound(req, res) {
  if (req.originalUrl.startsWith('/api')) {
    audit.record(req, {
      eventType: 'api_not_found',
      result: 'failure',
      severity: 'low',
      details: { method: req.method },
      statusCode: 404,
    });
    return res.status(404).json({
      success: false,
      message: 'ไม่พบเส้นทาง API ที่ร้องขอ',
      requestId: req.id || null,
    });
  }
  return res.status(404).send('404 Not Found');
}

// Error handler กลาง — แปลง error ทุกชนิดให้เป็น JSON มาตรฐาน
// ไม่ส่ง Stack Trace / รายละเอียดภายในระบบให้ผู้ใช้ใน Production
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const requestId = req.id || null;
  const respond = (status, payload) => res.status(status).json({ success: false, requestId, ...payload });

  // 1) Error ที่เราสร้างเอง (ApiError)
  if (err && err.isApiError) {
    // กรณี 429/400/413 ด้านความปลอดภัยที่ยังไม่ถูกบันทึก ให้บันทึกเพิ่มเติม
    if ([401, 403, 429].includes(err.status) && !err.code) {
      // requireAuth / requireRole / csrf / originGuard บันทึก Audit เองแล้ว — ไม่บันทึกซ้ำ
    }
    return respond(err.status, {
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.errors ? { errors: err.errors } : {}),
    });
  }

  // 2) Error จาก multer (อัปโหลดไฟล์)
  if (err instanceof multer.MulterError) {
    let message = 'อัปโหลดไฟล์ไม่สำเร็จ';
    if (err.code === 'LIMIT_FILE_SIZE') message = 'ไฟล์รูปภาพต้องมีขนาดไม่เกิน 2 MB';
    else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') message = 'อัปโหลดได้ครั้งละ 1 รูป (ช่อง cover) เท่านั้น';
    audit.record(req, {
      eventType: 'file_upload',
      result: 'failure',
      severity: 'low',
      details: { reason: 'multer_' + String(err.code || 'error').toLowerCase() },
      statusCode: 400,
    });
    return respond(400, { message, errors: { cover: message } });
  }

  // 3) Body ใหญ่เกิน / charset ไม่รองรับ
  if (err && err.type === 'entity.too.large') {
    audit.record(req, {
      eventType: 'invalid_request',
      result: 'failure',
      severity: 'low',
      details: { reason: 'payload_too_large' },
      statusCode: 413,
    });
    return respond(413, { message: 'ข้อมูลที่ส่งมีขนาดใหญ่เกินกำหนด' });
  }
  if (err && (err.type === 'charset.unsupported' || err.type === 'encoding.unsupported' || err.status === 415)) {
    return respond(415, { message: 'รูปแบบข้อมูลที่ส่งไม่ถูกต้อง' });
  }

  // 4) JSON ผิดรูปแบบ
  if (err && err.type === 'entity.parse.failed') {
    audit.record(req, {
      eventType: 'invalid_request',
      result: 'failure',
      severity: 'low',
      details: { reason: 'malformed_json' },
      statusCode: 400,
    });
    return respond(400, { message: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
  }

  // 5) Error จาก MySQL — ไม่เปิดเผยรายละเอียด SQL/โครงสร้างฐานข้อมูล
  if (err && typeof err.code === 'string' && err.code.startsWith('ER_')) {
    if (err.code === 'ER_DUP_ENTRY') {
      return respond(409, { message: 'ข้อมูลซ้ำกับที่มีอยู่ในระบบแล้ว' });
    }
    if (err.code === 'ER_DATA_TOO_LONG') {
      return respond(400, { message: 'ข้อมูลยาวเกินกำหนดของฐานข้อมูล' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
      return respond(400, { message: 'ไม่สามารถทำรายการได้ เนื่องจากข้อมูลถูกอ้างอิงอยู่' });
    }
    console.error(`[DB ERROR] requestId=${requestId}`, err.code, IS_PROD ? '' : (err.sqlMessage || err.message));
    audit.record(req, {
      eventType: 'security_error',
      result: 'failure',
      severity: 'high',
      details: { reason: 'database_error', code: err.code },
      statusCode: 500,
    });
    return respond(500, { message: 'เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง' });
  }

  // 6) Error อื่น ๆ — บันทึก Stack ไว้เฉพาะฝั่งเซิร์ฟเวอร์ (ไม่ส่งออกไป)
  console.error(`[SERVER ERROR] requestId=${requestId}`, err && (err.stack || err.message || err));
  audit.record(req, {
    eventType: 'security_error',
    result: 'failure',
    severity: 'high',
    details: { reason: 'unhandled_error', error_name: err && err.name ? String(err.name).slice(0, 50) : 'Error' },
    statusCode: 500,
  });
  return respond(500, { message: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
}

module.exports = { notFound, errorHandler };
