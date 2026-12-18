const express = require('express');
const controller = require('../controllers/settingController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { settingsSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', requireAuth, controller.get);
router.put('/', requireAuth, requireRole('admin'), validateBody(settingsSchema), controller.update);

module.exports = router;
