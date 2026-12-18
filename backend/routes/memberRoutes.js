const express = require('express');
const controller = require('../controllers/memberController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validate');
const {
  memberCreateSchema, memberUpdateSchema, memberRoleSchema, membersQuerySchema,
  memberOptionsQuerySchema, idParamSchema, accountStatusSchema,
} = require('../validators/schemas');
const { searchLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// จัดการสมาชิกได้เฉพาะ admin และ librarian
router.use(requireAuth, requireRole('admin', 'librarian'));

router.get('/', validateQuery(membersQuerySchema), controller.list);
router.get('/options', searchLimiter, validateQuery(memberOptionsQuerySchema), controller.options);
router.get('/:id', validateParams(idParamSchema), controller.getOne);
router.post('/', validateBody(memberCreateSchema), controller.create);
router.put('/:id', validateParams(idParamSchema), validateBody(memberUpdateSchema), controller.update);
router.delete('/:id', validateParams(idParamSchema), controller.remove);

// เปลี่ยน Role ได้เฉพาะ Admin เท่านั้น (บันทึก Audit Log event role_change)
router.patch('/:id/role', requireRole('admin'), validateParams(idParamSchema), validateBody(memberRoleSchema), controller.changeRole);
// ระงับ / เปิดใช้งานบัญชี (Admin เท่านั้น)
router.patch('/:id/status', requireRole('admin'), validateParams(idParamSchema), validateBody(accountStatusSchema), controller.changeStatus);

module.exports = router;
