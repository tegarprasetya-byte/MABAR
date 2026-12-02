const { removeReqFiles } = require('../utils/helpers');

const validateProduct = (req, res, next) => {
  const { nama, kategori, harga, kondisi } = req.body;
  const fail = (message) => {
    removeReqFiles(req);
    return res.status(400).json({ success: false, message });
  };

  if (!nama || !nama.trim()) return fail('Nama produk wajib diisi.');
  if (nama.trim().length > 150) return fail('Nama produk maksimal 150 karakter.');
  if (!kategori || kategori === 'Pilih Kategori') return fail('Silakan pilih kategori produk.');
  if (
    harga === undefined || harga === '' ||
    !Number.isFinite(Number(harga)) || Number(harga) < 0 || Number(harga) > 2000000000
  ) {
    return fail('Harga produk tidak valid.');
  }
  if (!kondisi || !['Baru', 'Bekas'].includes(kondisi)) return fail('Pilih kondisi produk (Baru atau Bekas).');

  next();
};

const validateBarter = (req, res, next) => {
  const { targetProductId, offeredProductId } = req.body;
  if (!targetProductId || !offeredProductId) {
    return res.status(400).json({
      success: false,
      message: 'Pilih salah satu produk milikmu untuk diajukan barter.'
    });
  }
  next();
};

const validateBarterAction = (req, res, next) => {
  const { action } = req.body;
  if (!action || !['accept', 'reject'].includes(action)) {
    return res.status(400).json({
      success: false,
      message: 'Aksi barter tidak valid.'
    });
  }
  next();
};

module.exports = {
  validateProduct,
  validateBarter,
  validateBarterAction
};
