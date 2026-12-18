const express = require('express');
const controller = require('../controllers/homeController');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, controller.index);

module.exports = router;
