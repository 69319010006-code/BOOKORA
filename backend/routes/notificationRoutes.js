const express = require('express');
const controller = require('../controllers/notificationController');
const { requireAuth } = require('../middleware/auth');
const { validateQuery, validateParams } = require('../middleware/validate');
const { notificationQuerySchema, idParamSchema } = require('../validators/schemas');

const router = express.Router();

router.use(requireAuth);

router.get('/', validateQuery(notificationQuerySchema), controller.list);
router.post('/read-all', controller.markAllRead);
router.patch('/:id/read', validateParams(idParamSchema), controller.markRead);

module.exports = router;
