const express = require('express');
const router = express.Router();
const uploadKtm = require('../middleware/uploadMiddleware');
const { requireAuth } = require('../middleware/authGuard');
const { validateRegister, validateLogin, validateResetPassword } = require('../middleware/authValidator');
const { register, login, resetPassword, me } = require('../controllers/authController');

router.post('/register', uploadKtm.single('ktm'), validateRegister, register);
router.post('/login', validateLogin, login);
router.post('/reset-password', validateResetPassword, resetPassword);
router.get('/me', requireAuth, me);

module.exports = router;
