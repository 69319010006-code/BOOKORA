const ApiError = require('../utils/ApiError');
const audit = require('../services/auditService');

function logInvalid(req, errors, source) {
  audit.record(req, {
    eventType: 'invalid_request',
    result: 'failure',
    severity: 'low',
    details: { source, fields: Object.keys(errors).slice(0, 12) },
    statusCode: 400,
  });
}

function toFieldErrors(zodError) {
  const errors = {};
  for (const issue of zodError.issues || []) {
    const key = issue.path && issue.path.length ? String(issue.path[0]) : '_';
    if (!errors[key]) {
      const msg = issue.message && /[ก-๙]/.test(issue.message) ? issue.message : 'ข้อมูลไม่ถูกต้องหรือไม่ได้อยู่ในรูปแบบที่กำหนด';
      errors[key] = msg;
    }
  }
  return errors;
}

/**
 * ตรวจสอบ req.body ด้วย Zod Schema
 * ผลลัพธ์ถูกแทนที่ด้วยข้อมูลที่ผ่านการ trim/ตัดฟิลด์แปลกปลอมแล้ว (กัน Mass Assignment)
 */
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || {});
    if (!result.success) {
      const errors = toFieldErrors(result.error);
      logInvalid(req, errors, 'body');
      return next(new ApiError(400, 'กรุณาตรวจสอบข้อมูลให้ถูกต้อง', errors));
    }
    req.body = result.data;
    return next();
  };
}

/** ตรวจสอบ query string และตัดคีย์ที่ไม่รู้จัก */
function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query || {});
    if (!result.success) {
      const errors = toFieldErrors(result.error);
      logInvalid(req, errors, 'query');
      return next(new ApiError(400, 'พารามิเตอร์การค้นหาไม่ถูกต้อง', errors));
    }
    for (const key of Object.keys(req.query)) {
      if (!(key in result.data)) delete req.query[key];
    }
    Object.assign(req.query, result.data);
    return next();
  };
}

/** ตรวจสอบพารามิเตอร์ใน URL (เช่น :id ต้องเป็นจำนวนเต็มบวก) */
function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params || {});
    if (!result.success) {
      const errors = toFieldErrors(result.error);
      logInvalid(req, errors, 'params');
      return next(new ApiError(400, 'รหัสอ้างอิงใน URL ไม่ถูกต้อง', errors));
    }
    req.params = result.data;
    return next();
  };
}

module.exports = { validateBody, validateQuery, validateParams };
