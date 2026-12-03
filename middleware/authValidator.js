const { removeReqFiles } = require('../utils/helpers');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateRegister = (req, res, next) => {
  const { nama, npm, email, password } = req.body || {};
  const fail = (code, message) => {
    removeReqFiles(req);
    return res.status(400).json({ success: false, code, message });
  };

  if (![nama, npm, email, password].every(v => typeof v === 'string' && v.trim())) {
    return fail('VALIDATION_ERROR', 'Nama, NPM, Email, dan Password wajib diisi.');
  }
  if (!EMAIL_RE.test(String(email).trim())) {
    return fail('VALIDATION_ERROR', 'Format email tidak valid.');
  }
  if (email.trim().length > 150 || String(npm).trim().length > 30 || String(nama).trim().length > 120) {
    return fail('VALIDATION_ERROR', 'Nama atau NPM terlalu panjang.');
  }
  if (password.length < 6 || password.length > 128) {
    return fail('VALIDATION_ERROR', 'Password harus 6–128 karakter.');
  }
  if (!req.file) {
    return fail('VALIDATION_ERROR', 'Foto KTM wajib diunggah untuk verifikasi admin.');
  }

  next();
};

const validateLogin = (req, res, next) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || !username.trim() || username.length > 254 || typeof password !== 'string' || !password.length || password.length > 128) {
    return res.status(400).json({
      success: false,
      message: 'Isi email atau NPM dan kata sandi yang valid.'
    });
  }

  next();
};

const validateResetEmail = (req, res, next) => {
  const email = req.body?.username;
  if (typeof email !== 'string' || email.trim().length > 150 || !EMAIL_RE.test(email.trim())) {
    return res.status(400).json({ success: false, message: 'Masukkan alamat email akun yang valid.' });
  }
  next();
};

const validateResetPassword = (req, res, next) => {
  const { verify, newPassword, confirmPassword } = req.body || {};

  if (typeof verify !== 'string' || !/^\d{6}$/.test(verify)) {
    return res.status(400).json({
      success: false,
      message: 'Masukkan kode OTP 6 digit dari email.'
    });
  }

  if (typeof newPassword !== 'string' || typeof confirmPassword !== 'string' || !newPassword.trim() || !confirmPassword.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi baru dan konfirmasi wajib diisi.'
    });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi baru dan konfirmasi kata sandi harus sama.'
    });
  }

  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi baru harus 6–128 karakter.'
    });
  }

  next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateResetEmail,
  validateResetPassword
};
