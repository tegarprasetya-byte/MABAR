const { removeReqFiles } = require('../utils/helpers');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateRegister = (req, res, next) => {
  const { nama, npm, email, password } = req.body;
  const fail = (code, message) => {
    removeReqFiles(req);
    return res.status(400).json({ success: false, code, message });
  };

  if (!nama || !npm || !email || !password || !String(nama).trim() || !String(npm).trim() || !String(email).trim()) {
    return fail('VALIDATION_ERROR', 'Nama, NPM, Email, dan Password wajib diisi.');
  }
  if (!EMAIL_RE.test(String(email).trim())) {
    return fail('VALIDATION_ERROR', 'Format email tidak valid.');
  }
  if (String(npm).trim().length > 30 || String(nama).trim().length > 120) {
    return fail('VALIDATION_ERROR', 'Nama atau NPM terlalu panjang.');
  }
  if (String(password).length < 6) {
    return fail('VALIDATION_ERROR', 'Password minimal 6 karakter.');
  }
  if (!req.file) {
    return fail('VALIDATION_ERROR', 'Foto KTM wajib diunggah untuk verifikasi admin.');
  }

  next();
};

const validateLogin = (req, res, next) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(401).json({
      success: false,
      message: 'Akun Belum Terverifikasi atau belum terdaftar'
    });
  }

  next();
};

const validateResetPassword = (req, res, next) => {
  const { username, verify, newPassword, confirmPassword } = req.body;

  if (!username) {
    return res.status(400).json({
      success: false,
      message: 'Isi kolom Username di halaman login dulu sebelum mengganti kata sandi.'
    });
  }

  if (!verify || !String(verify).trim()) {
    return res.status(400).json({
      success: false,
      message: 'Isi NPM (jika username kamu email) atau email (jika username kamu NPM) untuk verifikasi.'
    });
  }

  if (!newPassword || !confirmPassword) {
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

  if (String(newPassword).length < 6) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi baru minimal 6 karakter.'
    });
  }

  next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateResetPassword
};
