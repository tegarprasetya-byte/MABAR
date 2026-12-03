const { validFutureWib } = require('../utils/codTime');
const { removeReqFiles } = require('../utils/helpers');

const validateOrderCreate = (req, res, next) => {
  const { productId } = req.body || {};
  if (typeof productId !== 'string' || !productId.trim() || productId.length > 40 || (req.body.serahTerima !== undefined && typeof req.body.serahTerima !== 'string')) {
    return res.status(400).json({
      success: false,
      message: 'ID produk tidak valid.'
    });
  }
  next();
};

const validatePayment = (req, res, next) => {
  const { metode } = req.body || {};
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
  const { lokasi, tanggalJam } = req.body || {};
  if (typeof lokasi !== 'string' || !lokasi.trim() || lokasi.trim().length > 150 || !validFutureWib(tanggalJam) || (req.body.catatan !== undefined && typeof req.body.catatan !== 'string')) {
    return res.status(400).json({
      success: false,
      message: 'Isi lokasi dan jadwal pertemuan yang valid di masa depan (WIB).'
    });
  }
  next();
};

module.exports = {
  validateOrderCreate,
  validatePayment,
  validateCodSchedule
};
