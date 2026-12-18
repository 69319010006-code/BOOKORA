const express = require('express');
const controller = require('../controllers/securityController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateBody, validateQuery, validateParams } = require('../middleware/validate');
const {
  securityLogsQuerySchema, unlockSchema, idParamSchema, accountStatusSchema,
} = require('../validators/schemas');

const router = express.Router();

// ข้อมูลความปลอดภัยทั้งหมด — เข้าได้เฉพาะ Admin เท่านั้น
router.use(requireAuth, requireRole('admin'));

router.get('/overview', controller.overview);
router.get('/logs', validateQuery(securityLogsQuerySchema), controller.logs);
router.get('/locked-accounts', controller.lockedAccounts);
router.post('/unlock', validateBody(unlockSchema), controller.unlock);
router.patch('/accounts/:id/status', validateParams(idParamSchema), validateBody(accountStatusSchema), controller.setAccountStatus);

module.exports = router;
