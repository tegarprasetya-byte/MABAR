const multer = require('multer');
const path = require('path');

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', 'uploads'));
  },
  filename: (req, file, cb) => {
    let prefix = 'ktm';
    if (file.fieldname === 'foto') prefix = 'produk';
    if (file.fieldname === 'fotoProfil') prefix = 'profile';
    if (file.fieldname === 'buktiBayar') prefix = 'bukti';
    if (file.fieldname === 'bukti') prefix = 'report';

    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    // Ekstensi diambil dari mimetype (bukan nama file asli) supaya file ".html" tidak bisa menyamar jadi gambar
    cb(null, `${prefix}-${uniqueSuffix}${EXT_BY_MIME[file.mimetype]}`);
  }
});

const fileFilter = (req, file, cb) => {
  if (EXT_BY_MIME[file.mimetype]) {
    cb(null, true);
  } else {
    const err = new Error('Format gambar harus JPG, PNG, atau WEBP.');
    err.status = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

module.exports = upload;
