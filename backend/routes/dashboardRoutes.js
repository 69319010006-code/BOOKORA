const express = require('express');
const controller = require('../controllers/dashboardController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/stats', requireAuth, requireRole('admin', 'librarian'), controller.stats);

module.exports = router;
