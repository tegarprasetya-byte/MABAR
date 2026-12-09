const { removeReqFiles } = require('../utils/helpers');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateReport = (req, res, next) => {
  const { jenisLaporan, deskripsi } = req.body || {};
  const fail = (message) => {
    removeReqFiles(req);
    return res.status(400).json({ success: false, message });
  };

  if (typeof jenisLaporan !== 'string' || !jenisLaporan.trim() || jenisLaporan.length > 100) return fail('Silakan pilih jenis laporan terlebih dahulu.');
  if (typeof deskripsi !== 'string' || !deskripsi.trim()) return fail('Deskripsi laporan wajib diisi.');
  if (deskripsi.length > 5000) return fail('Deskripsi maksimal 5000 karakter.');

  next();
};

const validateChatMessage = (req, res, next) => {
  const { text } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Pesan tidak boleh kosong.'
    });
  }
  if (String(text).length > 2000) {
    return res.status(400).json({
      success: false,
      message: 'Pesan maksimal 2000 karakter.'
    });
  }
  next();
};

const validateProfileUpdate = (req, res, next) => {
  const { nama, npm, email } = req.body || {};
  if (![nama, npm, email].every(v => typeof v === 'string' && v.trim())) {
    removeReqFiles(req); return res.status(400).json({
      success: false,
      message: 'Semua kolom profil wajib diisi.'
    });
  }
  if (!EMAIL_RE.test(String(email).trim())) {
    removeReqFiles(req); return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
  }
  if (String(nama).trim().length > 120 || email.trim().length > 150 || String(npm).trim().length > 30) {
    removeReqFiles(req); return res.status(400).json({ success: false, message: 'Ada kolom profil yang terlalu panjang.' });
  }
  next();
};

module.exports = {
  validateReport,
  validateChatMessage,
  validateProfileUpdate
};
