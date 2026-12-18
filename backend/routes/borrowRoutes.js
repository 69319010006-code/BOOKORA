const express = require('express');
const controller = require('../controllers/borrowController');
const { requireAuth } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validate');
const { borrowCreateSchema, borrowsQuerySchema, idParamSchema } = require('../validators/schemas');

const router = express.Router();

router.use(requireAuth);

router.get('/', validateQuery(borrowsQuerySchema), controller.list);
router.get('/:id', validateParams(idParamSchema), controller.getOne);
router.post('/', validateBody(borrowCreateSchema), controller.create);            // staff เลือกสมาชิก / member ยืมให้ตัวเอง
router.post('/:id/return', validateParams(idParamSchema), controller.returnBook);

module.exports = router;
