/* =====================================================================
   schemas.js — Schema Validation (Zod) สำหรับทุก Request ที่แก้ไขข้อมูล
   หลักการ: ตรวจชนิดข้อมูล ความยาว รูปแบบ และตัดฟิลด์แปลกปลอมทิ้ง
   โดยอัตโนมัติ (กัน Mass Assignment เช่นส่ง role/status มาใน profile)
   ===================================================================== */
const { z } = require('zod');

const text = (min, max, msg) => {
  let s = z.string().trim().max(max, `ยาวเกินกำหนด (ไม่เกิน ${max} ตัวอักษร)`);
  if (min > 0) s = s.min(min, msg || 'กรุณากรอกข้อมูลให้ครบถ้วน');
  return s;
};

const optionalText = (max) => z.string().trim().max(max, `ยาวเกินกำหนด (ไม่เกิน ${max} ตัวอักษร)`).optional().default('');

// ---------- Auth ----------
const loginSchema = z.object({
  username: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้').max(50, 'ชื่อผู้ใช้ยาวเกินกำหนด'),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(200, 'รหัสผ่านยาวเกินกำหนด'),
});

const registerSchema = z.object({
  full_name: text(2, 150, 'กรุณากรอกชื่อ-นามสกุล'),
  username: text(4, 30, 'กรุณากรอกชื่อผู้ใช้').regex(/^[A-Za-z0-9_.]+$/, 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ ตัวเลข จุด หรือขีดล่าง 4-30 ตัวอักษร'),
  email: text(5, 150, 'กรุณากรอกอีเมล').email('รูปแบบอีเมลไม่ถูกต้อง'),
  phone: text(9, 20, 'กรุณากรอกเบอร์โทรศัพท์'),
  classroom: text(1, 50, 'กรุณากรอกห้องเรียน'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร').max(72, 'รหัสผ่านต้องไม่เกิน 72 ตัวอักษร'),
  confirm_password: z.string().max(72).optional().default(''),
});

const profileSchema = z.object({
  full_name: text(2, 150, 'กรุณากรอกชื่อ-นามสกุล'),
  email: text(5, 150, 'กรุณากรอกอีเมล').email('รูปแบบอีเมลไม่ถูกต้อง'),
  phone: text(9, 20, 'กรุณากรอกเบอร์โทรศัพท์'),
  classroom: text(1, 50, 'กรุณากรอกห้องเรียน'),
});

const passwordSchema = z.object({
  current_password: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน').max(200),
  new_password: z.string().min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร').max(72, 'รหัสผ่านใหม่ต้องไม่เกิน 72 ตัวอักษร'),
  confirm_password: z.string().max(72).optional().default(''),
});

// ---------- Books ----------
const bookBase = {
  title: text(1, 255, 'กรุณากรอกชื่อหนังสือ'),
  author: text(1, 150, 'กรุณากรอกชื่อผู้แต่ง'),
  publisher: text(1, 150, 'กรุณากรอกสำนักพิมพ์'),
  isbn: text(1, 30, 'กรุณากรอก ISBN'),
  category_id: z.coerce.number().int('กรุณาเลือกหมวดหมู่หนังสือ').min(1, 'กรุณาเลือกหมวดหมู่หนังสือ').max(4294967295),
  description: optionalText(3000),
  total_copies: z.coerce.number().int('จำนวนหนังสือต้องเป็นจำนวนเต็ม').min(1, 'จำนวนหนังสือต้องเป็นจำนวนเต็มตั้งแต่ 1 เล่มขึ้นไป').max(10000, 'จำนวนหนังสือต้องไม่เกิน 10,000 เล่ม'),
  location: text(1, 60, 'กรุณากรอกตำแหน่งชั้นจัดเก็บ'),
};
const bookSchema = z.object(bookBase);

const booksQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  category: z.string().regex(/^\d*$/, 'หมวดหมู่ไม่ถูกต้อง').max(10).optional().default(''),
  status: z.enum(['', 'available', 'borrowed']).optional().default(''),
  sort: z.enum(['', 'newest', 'popular', 'title', 'available']).optional().default('newest'),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(12),
});

// ---------- Members ----------
const memberBase = {
  full_name: text(2, 150, 'กรุณากรอกชื่อ-นามสกุล'),
  email: text(5, 150, 'กรุณากรอกอีเมล').email('รูปแบบอีเมลไม่ถูกต้อง'),
  phone: text(9, 20, 'กรุณากรอกเบอร์โทรศัพท์'),
  classroom: text(1, 50, 'กรุณากรอกห้องเรียน'),
  status: z.enum(['active', 'suspended']).optional().default('active'),
  max_books: z.coerce.number().int('โควตาการยืมต้องเป็นจำนวนเต็ม').min(1, 'โควตาการยืมต้องเป็นจำนวนเต็ม 1-20 เล่ม').max(20, 'โควตาการยืมต้องเป็นจำนวนเต็ม 1-20 เล่ม'),
};
const memberCreateSchema = z.object({
  ...memberBase,
  username: text(4, 30, 'กรุณากรอกชื่อผู้ใช้').regex(/^[A-Za-z0-9_.]+$/, 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ ตัวเลข จุด หรือขีดล่าง 4-30 ตัวอักษร'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร').max(72, 'รหัสผ่านต้องไม่เกิน 72 ตัวอักษร'),
});
const memberUpdateSchema = z.object({
  ...memberBase,
  username: z.string().trim().max(50).optional().default(''),
  password: z.string().max(72, 'รหัสผ่านต้องไม่เกิน 72 ตัวอักษร').optional().default(''),
});
const memberRoleSchema = z.object({
  role: z.enum(['admin', 'librarian', 'member'], { message: 'บทบาทไม่ถูกต้อง' }),
});
const membersQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: z.enum(['', 'active', 'suspended']).optional().default(''),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
});
const memberOptionsQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
});

// ---------- Borrows ----------
const borrowItemSchema = z.object({
  book_id: z.coerce.number().int('รหัสหนังสือไม่ถูกต้อง').min(1, 'รหัสหนังสือไม่ถูกต้อง').max(4294967295),
  qty: z.coerce.number().int('จำนวนเล่มต้องเป็นจำนวนเต็ม').min(1, 'จำนวนเล่มต้องเป็นจำนวนเต็มตั้งแต่ 1 เล่มขึ้นไป').max(99, 'จำนวนเล่มต้องไม่เกิน 99 เล่ม').optional(),
  quantity: z.coerce.number().int().min(1).max(99).optional(),
});

const borrowCreateSchema = z.object({
  member_id: z.union([z.coerce.number().int().min(1, 'กรุณาเลือกสมาชิก'), z.literal(''), z.null()]).optional().default(null),
  items: z.array(borrowItemSchema).min(1, 'กรุณาเลือกหนังสืออย่างน้อย 1 รายการ').max(20, 'ยืมได้ครั้งละไม่เกิน 20 รายการ'),
});

const borrowsQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: z.enum(['', 'all', 'active', 'borrowed', 'overdue', 'returned']).optional().default('all'),
  user_id: z.string().regex(/^\d*$/, 'รหัสผู้ใช้ไม่ถูกต้อง').max(10).optional().default(''),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
});

// ---------- Notifications ----------
const notificationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

// ---------- Settings ----------
const settingsSchema = z.object({
  library_name: text(1, 100, 'กรุณากรอกชื่อห้องสมุด').optional().default('BOOKORA'),
  fine_per_day: z.coerce.number().min(0, 'อัตราค่าปรับต้องอยู่ระหว่าง 0-1,000 บาท/วัน').max(1000, 'อัตราค่าปรับต้องอยู่ระหว่าง 0-1,000 บาท/วัน'),
  loan_days: z.coerce.number().int('จำนวนวันยืมต้องเป็นจำนวนเต็ม').min(1, 'จำนวนวันยืมต้องเป็นจำนวนเต็ม 1-90 วัน').max(90, 'จำนวนวันยืมต้องเป็นจำนวนเต็ม 1-90 วัน'),
  due_soon_days: z.coerce.number().int('จำนวนวันแจ้งเตือนล่วงหน้าต้องเป็นจำนวนเต็ม').min(1, 'จำนวนวันแจ้งเตือนล่วงหน้าต้องเป็นจำนวนเต็ม 1-30 วัน').max(30, 'จำนวนวันแจ้งเตือนล่วงหน้าต้องเป็นจำนวนเต็ม 1-30 วัน'),
  max_books_default: z.coerce.number().int('โควตาการยืมเริ่มต้นต้องเป็นจำนวนเต็ม').min(1, 'โควตาการยืมเริ่มต้นต้องเป็นจำนวนเต็ม 1-20 เล่ม').max(20, 'โควตาการยืมเริ่มต้นต้องเป็นจำนวนเต็ม 1-20 เล่ม'),
});

// ---------- Security Audit ----------
const securityLogsQuerySchema = z.object({
  event_type: z.string().trim().max(50).optional().default(''),
  result: z.enum(['', 'success', 'failure']).optional().default(''),
  severity: z.enum(['', 'info', 'low', 'medium', 'high', 'critical']).optional().default(''),
  search: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const idParamSchema = z.object({
  id: z.coerce.number().int('รหัสอ้างอิงไม่ถูกต้อง').min(1, 'รหัสอ้างอิงไม่ถูกต้อง').max(4294967295),
});

const unlockSchema = z.object({
  user_id: z.coerce.number().int('รหัสผู้ใช้ไม่ถูกต้อง').min(1, 'รหัสผู้ใช้ไม่ถูกต้อง').max(4294967295),
});

const accountStatusSchema = z.object({
  status: z.enum(['active', 'suspended'], { message: 'สถานะบัญชีไม่ถูกต้อง' }),
});

module.exports = {
  loginSchema,
  registerSchema,
  profileSchema,
  passwordSchema,
  bookSchema,
  booksQuerySchema,
  memberCreateSchema,
  memberUpdateSchema,
  memberRoleSchema,
  membersQuerySchema,
  memberOptionsQuerySchema,
  borrowCreateSchema,
  borrowsQuerySchema,
  notificationQuerySchema,
  settingsSchema,
  securityLogsQuerySchema,
  idParamSchema,
  unlockSchema,
  accountStatusSchema,
};
