import { Buffer } from 'node:buffer';
export const support = {
"utils/checkoutAmounts": function(require,module,exports,process) {
const ADMIN_FEE = 2000;
function checkoutAmounts(price, quantity = 1) {
  const subtotal = Number(price) * Number(quantity);
  if (!Number.isSafeInteger(subtotal) || subtotal < 0 || subtotal + ADMIN_FEE > 2147483647) throw new RangeError('Harga tidak valid.');
  return { subtotal, adminFee: ADMIN_FEE, total: subtotal + ADMIN_FEE, sellerReceives: subtotal };
}
function storedAmounts(order) {
  const subtotal = Number(order.harga) * Number(order.jumlah || 1);
  const total = Number(order.total_harga);
  const recordedFee = Number(order.platform_fee || 0);
  const adminFee = Math.max(0,total-subtotal);
  const legacySellerFee = adminFee === 0 ? recordedFee : 0;
  return { subtotal, adminFee, total, sellerReceives: Math.max(0,subtotal-legacySellerFee), legacySellerFee };
}
module.exports = { checkoutAmounts, storedAmounts };

},
"middleware/adminValidator": function(require,module,exports,process) {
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

},
"middleware/authGuard": function(require,module,exports,process) {
const db = require('../config/db');
const { verifyToken, credentialVersion } = require('../utils/auth');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const payload = verifyToken(header.startsWith('Bearer ') ? header.slice(7) : '');
    if (!payload) {
      return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Sesi berakhir. Silakan login kembali.' });
    }

    const [rows] = await db.query(
      'SELECT id, nama, npm, email, role, status, suspended_until, foto_profil, password_hash FROM users WHERE id = ?',
      [payload.id]
    );
    const user = rows[0];
    if (!user || user.status !== 'verified' || payload.credentialVersion !== credentialVersion(user.password_hash)) {
      return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Akun tidak aktif. Silakan login kembali.' });
    }
    if (user.suspended_until && new Date(user.suspended_until) > new Date()) {
      return res.status(403).json({ success: false, code: 'SUSPENDED', message: 'Akun kamu sedang ditangguhkan sementara.' });
    }

    delete user.password_hash;
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Hanya admin yang boleh mengakses ini.' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };

},
"middleware/authValidator": function(require,module,exports,process) {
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

},
"middleware/communityValidator": function(require,module,exports,process) {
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
    return res.status(400).json({
      success: false,
      message: 'Semua kolom profil wajib diisi.'
    });
  }
  if (!EMAIL_RE.test(String(email).trim())) {
    return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
  }
  if (String(nama).trim().length > 120 || email.trim().length > 150 || String(npm).trim().length > 30) {
    return res.status(400).json({ success: false, message: 'Ada kolom profil yang terlalu panjang.' });
  }
  next();
};

module.exports = {
  validateReport,
  validateChatMessage,
  validateProfileUpdate
};

},
"middleware/productValidator": function(require,module,exports,process) {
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

},
"utils/asyncHandler": function(require,module,exports,process) {
// Express 4 tidak menangkap error dari fungsi async; pembungkus ini meneruskannya ke error handler.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

},
"middleware/orderValidator": function(require,module,exports,process) {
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

},
"utils/auth": function(require,module,exports,process) {
const crypto = require('crypto');
const { authSecret } = require('../config/env');

// ---- Password (scrypt bawaan Node, tanpa dependensi tambahan) ----
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(salt || '') || !/^[a-f0-9]{128}$/i.test(hash || '')) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// ---- Token sesi (HMAC-SHA256, format: payload.signature) ----
const sign = (data) => crypto.createHmac('sha256', authSecret).update(data).digest('base64url');

function signToken(payload, ttlSeconds = 24 * 3600) {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })
  ).toString('base64url');
  return `${body}.${sign(body)}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const parts = token.split('.'); if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!Number.isSafeInteger(payload.id) || payload.id <= 0 || !Number.isSafeInteger(payload.exp) || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

const credentialVersion = (hash) => crypto.createHmac('sha256', authSecret).update(String(hash)).digest('hex');
module.exports = { hashPassword, verifyPassword, signToken, verifyToken, credentialVersion };

},
"utils/codTime": function(require,module,exports,process) {
// Jadwal kampus menggunakan WIB (UTC+7). Input HTML datetime-local tidak membawa timezone.
function validFutureWib(value, now = Date.now()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const parsed = new Date(value + ':00+07:00');
  if (!Number.isFinite(parsed.getTime())) return false;
  const normalized = new Date(parsed.getTime() + 7 * 3600000).toISOString().slice(0,16);
  return normalized === value && parsed.getTime() > now;
}
module.exports = { validFutureWib };

},
"utils/helpers": function(require,module,exports,process) {
const crypto = require('crypto');
const storage = require('../config/storage');

const newId = (prefix) => `${prefix}-${crypto.randomUUID().replace(/-/g,'').slice(0,30)}`;

function makeThumb(bg, emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220" viewBox="0 0 300 220">
    <rect width="300" height="220" fill="${bg}"/>
    <text x="50%" y="54%" font-size="82" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeAvatar(bg, initials) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${bg}"/>
    <text x="50%" y="54%" font-family="Inter, sans-serif" font-size="36" font-weight="700" fill="#FFFFFF" text-anchor="middle" dominant-baseline="middle">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function initialsOf(name) {
  const clean = String(name || '?').replace(/[^\p{L}\s]/gu, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const PALETTE = ['#0F6B66', '#7C5C48', '#1E5F5B', '#C48A78', '#8E4A5C', '#3B5238', '#5D738A', '#B45309'];
function colorFor(name) {
  let sum = 0;
  for (const ch of String(name)) sum += ch.codePointAt(0);
  return PALETTE[sum % PALETTE.length];
}

const avatarFor = (name) => makeAvatar(colorFor(name), initialsOf(name));
const rupiah = (n) => 'Rp' + Number(n).toLocaleString('id-ID');

// Hapus file upload (hanya di dalam folder /uploads)
function removeUploadedFile(webPath) { storage.markDiscard(webPath); }

function removeReqFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  files.forEach((f) => removeUploadedFile(`/uploads/${f.filename}`));
}

module.exports = {
  newId, makeThumb, makeAvatar, avatarFor, initialsOf, colorFor, rupiah,
  removeUploadedFile, removeReqFiles
};

},
"utils/httpError": function(require,module,exports,process) {
class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
module.exports = HttpError;

},
"utils/notify": function(require,module,exports,process) {
const db = require('../config/db');
async function kirimNotifikasi(userId, jenis, isiPesan, link=null) {
 if (!userId) return;
 await db.query('INSERT INTO notifications (user_id, jenis, isi_pesan, link, waktu, status_baca) VALUES (?, ?, ?, ?, ?, 0)', [userId,jenis,String(isiPesan).slice(0,300),link,new Date()]);
}
module.exports={kirimNotifikasi};
},
"utils/resetMailer": function(require,module,exports,process) {
// Email provider: Brevo transactional email REST API (Node 18+).
async function sendResetCode(email, code) {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.RESET_SENDER_EMAIL;
  if (!key || !sender) throw new Error('Reset email service is not configured');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { email: sender, name: 'MABAR' }, to: [{ email }], subject: 'Kode reset kata sandi MABAR', textContent: 'Kode OTP MABAR: ' + code + '. Berlaku 10 menit. Jangan bagikan kode ini.' }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Email delivery failed');
}
module.exports = { sendResetCode };

},
};
