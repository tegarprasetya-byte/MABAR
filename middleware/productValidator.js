const { removeReqFiles } = require('../utils/helpers');

const validateProduct = (req, res, next) => {
  const { nama, kategori, harga, kondisi } = req.body || {};
  const fail = (message) => {
    removeReqFiles(req);
    return res.status(400).json({ success: false, message });
  };

  if (typeof nama !== 'string' || !nama.trim()) return fail('Nama produk wajib diisi.');
  if (nama.trim().length > 150) return fail('Nama produk maksimal 150 karakter.');
  if (typeof kategori !== 'string' || !kategori.trim() || kategori.trim().length > 60 || kategori === 'Pilih Kategori') return fail('Silakan pilih kategori produk.');
  if (
    !['number','string'].includes(typeof harga) || !String(harga).trim() ||
    !Number.isInteger(Number(harga)) || Number(harga) < 0 || Number(harga) > 2000000000
  ) {
    return fail('Harga produk tidak valid.');
  }
  if (req.body.deskripsi !== undefined && (typeof req.body.deskripsi !== 'string' || req.body.deskripsi.length > 10000)) return fail('Deskripsi maksimal 10000 karakter.');
  if (!kondisi || !['Baru', 'Bekas'].includes(kondisi)) return fail('Pilih kondisi produk (Baru atau Bekas).');

  next();
};

const validateBarter = (req, res, next) => {
  const { targetProductId, offeredProductId } = req.body || {};
  if (![targetProductId, offeredProductId].every(v => typeof v === 'string' && v.trim() && v.length <= 40) || targetProductId === offeredProductId) {
    return res.status(400).json({
      success: false,
      message: 'Pilih salah satu produk milikmu untuk diajukan barter.'
    });
  }
  const cash = req.body.tambahanUang ?? '';
  if (!(cash === '' || (['number','string'].includes(typeof cash) && /^\d+$/.test(String(cash)) && Number(cash) <= 2000000000))) return res.status(400).json({ success: false, message: 'Tambahan uang harus bilangan rupiah nonnegatif.' });
  next();
};

const validateBarterAction = (req, res, next) => {
  const { action } = req.body || {};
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
