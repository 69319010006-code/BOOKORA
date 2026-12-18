const express = require('express');
const controller = require('../controllers/authController');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');
const { validateBody } = require('../middleware/validate');
const {
  loginSchema, registerSchema, profileSchema, passwordSchema,
} = require('../validators/schemas');

const router = express.Router();

router.post('/login', loginLimiter, validateBody(loginSchema), controller.login);
router.post('/register', registerLimiter, validateBody(registerSchema), controller.register);
router.post('/logout', requireAuth, controller.logout);
router.get('/csrf', controller.csrf);

// /me ใช้ตรวจสอบสถานะเข้าสู่ระบบ — ตอบ user = null เมื่อยังไม่ Login (พร้อม CSRF Token สำหรับฟอร์ม Login/Register)
router.get('/me', optionalAuth, controller.me);
router.put('/profile', requireAuth, validateBody(profileSchema), controller.updateProfile);
router.put('/password', requireAuth, validateBody(passwordSchema), controller.changePassword);

module.exports = router;
