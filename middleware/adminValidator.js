const validateProductModeration = (req, res, next) => {
  const { action } = req.body || {};
  if (!action || !['approve', 'takedown', 'activate'].includes(action)) {
    return res.status(400).json({
      success: false,
      message: 'Aksi moderasi produk tidak valid.'
    });
  }
  next();
};

const validateKtmVerification = (req, res, next) => {
  const { action, reason } = req.body || {};
  if (!action || !['approve', 'reject'].includes(action)) {
    return res.status(400).json({
      success: false,
      message: 'Aksi verifikasi KTM tidak valid.'
    });
  }
  if (action === 'reject' && (typeof reason !== 'string' || !reason.trim() || reason.length > 255)) {
    return res.status(400).json({
      success: false,
      message: 'Alasan penolakan wajib diisi supaya mahasiswa tahu apa yang harus diperbaiki.'
    });
  }
  next();
};

const validatePlatformFee = (req, res, next) => {
  const { percentage, effectiveDate } = req.body || {};
  const num = Number(percentage);

  if (!['string','number'].includes(typeof percentage) || !String(percentage).trim() || !Number.isFinite(num) || num < 0 || num > 100) {
    return res.status(400).json({
      success: false,
      message: 'Persentase fee transaksi harus berupa angka 0 - 100.'
    });
  }

  if (typeof effectiveDate !== 'string' || !effectiveDate.trim() || effectiveDate.trim().length > 20) {
    return res.status(400).json({
      success: false,
      message: 'Tanggal berlaku mulai wajib dipilih.'
    });
  }

  next();
};

const validateReportDecision = (req, res, next) => {
  const { decision } = req.body || {};
  if (!decision || !['valid', 'invalid'].includes(decision)) {
    return res.status(400).json({
      success: false,
      message: 'Pilih keputusan laporan (Laporan valid atau Laporan tidak valid).'
    });
  }
  next();
};

module.exports = {
  validateProductModeration,
  validateKtmVerification,
  validatePlatformFee,
  validateReportDecision
};
