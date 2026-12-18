// Error ที่ควบคุมสถานะ HTTP ได้ พร้อมรายละเอียดรายช่อง (errors) และรหัสข้อผิดพลาด (code)
class ApiError extends Error {
  constructor(status, message, errors = null, code = null) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.code = code;
    this.isApiError = true;
  }
}

module.exports = ApiError;
