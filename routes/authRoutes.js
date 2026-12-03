const express = require('express');
const router = express.Router();
const uploadKtm = require('../middleware/uploadMiddleware');
const { requireAuth } = require('../middleware/authGuard');
const { validateRegister, validateLogin, validateResetEmail, validateResetPassword } = require('../middleware/authValidator');
const { register, login, me } = require('../controllers/authController');

router.post('/register', uploadKtm.single('ktm'), validateRegister, register);
router.post('/login', validateLogin, login);
const { requestCode, resetPassword } = require('../controllers/passwordResetController');
router.post('/reset-password/request', validateResetEmail, requestCode);
router.post('/reset-password', validateResetEmail, validateResetPassword, resetPassword);
router.get('/me', requireAuth, me);

module.exports = router;
