const { removeReqFiles } = require('../utils/helpers');

const validateOrderCreate = (req, res, next) => {
  const { productId } = req.body;
  if (!productId) {
    return res.status(400).json({
      success: false,
      message: 'ID produk tidak valid.'
    });
  }
  next();
};

const validatePayment = (req, res, next) => {
  const { metode } = req.body;
  if (!metode || !['QRIS', 'Transfer Bank'].includes(metode)) {
    removeReqFiles(req);
    return res.status(400).json({
      success: false,
      message: 'Pilih metode pembayaran terlebih dahulu.'
    });
  }
  next();
};

const validateCodSchedule = (req, res, next) => {
  const { lokasi, tanggalJam } = req.body;
  if (!lokasi || !lokasi.trim() || !tanggalJam || !tanggalJam.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Lokasi serta Tanggal dan Jam pertemuan wajib diisi.'
    });
  }
  next();
};

module.exports = {
  validateOrderCreate,
  validatePayment,
  validateCodSchedule
};
