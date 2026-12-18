const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const audit = require('../services/auditService');

const COVER_DIR = path.join(__dirname, '..', 'uploads', 'covers');
fs.mkdirSync(COVER_DIR, { recursive: true });

const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, COVER_DIR),
  filename: (req, file, cb) => {
    // ตั้งชื่อไฟล์ฝั่งเซิร์ฟเวอร์เท่านั้น (ไม่อาศัยชื่อไฟล์จากผู้ใช้ — กัน Path Traversal)
    const ext = ALLOWED[file.mimetype] || '.img';
    cb(null, `cover-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const originalExt = path.extname(String(file.originalname || '')).toLowerCase();
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
  if (!ALLOWED[file.mimetype] || !allowedExts.includes(originalExt)) {
    audit.record(req, {
      eventType: 'file_upload',
      result: 'failure',
      severity: 'medium',
      details: { reason: 'unsupported_type', mimetype: String(file.mimetype || '').slice(0, 60), ext: originalExt.slice(0, 12) },
      statusCode: 400,
    });
    return cb(new ApiError(400, 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WEBP หรือ GIF เท่านั้น', {
      cover: 'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WEBP หรือ GIF',
    }, 'UNSUPPORTED_FILE_TYPE'));
  }
  return cb(null, true);
}

const uploadCover = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 30, fieldSize: 12 * 1024 },
}).single('cover');

// ตรวจ Magic Bytes ของไฟล์จริง (ไม่เชื่อเพียง Content-Type ที่ผู้ใช้ส่งมา)
function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) return 'image/png';
  if (buffer.slice(0, 6).toString('ascii') === 'GIF87a' || buffer.slice(0, 6).toString('ascii') === 'GIF89a') return 'image/gif';
  if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

/** Middleware หลัง multer: ตรวจว่าเนื้อไฟล์เป็นรูปภาพจริงและตรงกับชนิดที่อ้าง */
function verifyCoverFile(req, res, next) {
  if (!req.file) return next();
  let buffer;
  try {
    const fd = fs.openSync(req.file.path, 'r');
    buffer = Buffer.alloc(16);
    fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);
  } catch (err) {
    fs.unlink(req.file.path, () => {});
    return next(new ApiError(400, 'ไม่สามารถตรวจสอบไฟล์รูปภาพได้ กรุณาลองใหม่อีกครั้ง', null, 'INVALID_FILE'));
  }

  const realType = detectImageType(buffer);
  const ok = realType && realType === req.file.mimetype;
  if (!ok) {
    const claimed = String(req.file.mimetype || '').slice(0, 40);
    fs.unlink(req.file.path, () => {});
    req.file = undefined;
    audit.record(req, {
      eventType: 'file_upload',
      result: 'failure',
      severity: 'medium',
      details: { reason: 'magic_bytes_mismatch', claimed, detected: realType || 'unknown' },
      statusCode: 400,
    });
    return next(new ApiError(400, 'ไฟล์ที่อัปโหลดไม่ใช่รูปภาพที่ถูกต้องหรือไม่ตรงกับชนิดไฟล์', {
      cover: 'ไฟล์รูปภาพไม่ถูกต้อง กรุณาเลือกไฟล์ JPG, PNG, WEBP หรือ GIF จริง',
    }, 'INVALID_FILE_CONTENT'));
  }
  return next();
}

module.exports = { uploadCover, verifyCoverFile, COVER_DIR, detectImageType };
