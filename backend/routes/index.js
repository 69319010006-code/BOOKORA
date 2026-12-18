const express = require('express');

const router = express.Router();

router.use('/auth', require('./authRoutes'));
router.use('/home', require('./homeRoutes'));
router.use('/books', require('./bookRoutes'));
router.use('/categories', require('./categoryRoutes'));
router.use('/members', require('./memberRoutes'));
router.use('/borrows', require('./borrowRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/settings', require('./settingRoutes'));
router.use('/security', require('./securityRoutes'));

module.exports = router;
