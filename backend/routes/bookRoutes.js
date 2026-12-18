const express = require('express');
const controller = require('../controllers/bookController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadCover, verifyCoverFile } = require('../middleware/upload');
const { validateBody, validateQuery, validateParams } = require('../middleware/validate');
const { bookSchema, booksQuerySchema, idParamSchema } = require('../validators/schemas');
const { searchLimiter } = require('../middleware/rateLimit');

const router = express.Router();
const staff = [requireAuth, requireRole('admin', 'librarian')];

// อ่านข้อมูลได้ทั้งสาธารณะ สมาชิก และเจ้าหน้าที่ (มี Rate Limit สำหรับการค้นหา)
router.get('/', searchLimiter, validateQuery(booksQuerySchema), controller.list);
router.get('/:id', validateParams(idParamSchema), controller.getOne);

// จัดการข้อมูลได้เฉพาะ admin และ librarian
router.post('/', ...staff, uploadCover, verifyCoverFile, validateBody(bookSchema), controller.create);
router.put('/:id', ...staff, validateParams(idParamSchema), uploadCover, verifyCoverFile, validateBody(bookSchema), controller.update);
router.delete('/:id', ...staff, validateParams(idParamSchema), controller.remove);

module.exports = router;
