const db = require('../config/db');
const h = require('../utils/asyncHandler');
const { hashPassword, verifyPassword, signToken } = require('../utils/auth');
const { removeReqFiles, removeUploadedFile } = require('../utils/helpers');

const publicUser = (u) => ({
  id: u.id,
  nama: u.nama,
  npm: u.npm,
  email: u.email,
  foto_profil: u.foto_profil || '/images/default-avatar.svg',
  role: u.role
});

// POST /api/auth/register  (multipart: nama, npm, email, password, ktm)
const register = h(async (req, res) => {
  const nama = req.body.nama.trim();
  const npm = req.body.npm.trim();
  const email = req.body.email.trim().toLowerCase();
  const password = req.body.password;
  const ktmPath = `/uploads/${req.file.filename}`;

  const [existing] = await db.query(
    'SELECT id, email, npm, status, ktm_path, password_hash FROM users WHERE LOWER(email) = ? OR npm = ?',
    [email, npm]
  );

  if (existing.length > 0) {
    // Pengajuan ulang: KTM sebelumnya ditolak admin, email & NPM sama -> boleh kirim ulang
    const prev = existing[0];
    const resubmit =
      existing.length === 1 && prev.status === 'rejected' &&
      prev.email.toLowerCase() === email && prev.npm === npm;

    if (resubmit) {
      if (!verifyPassword(password, prev.password_hash)) { removeReqFiles(req); return res.status(403).json({success:false,message:'Gunakan kata sandi akun sebelumnya atau reset melalui OTP sebelum mengajukan ulang KTM.'}); }
      await db.query(
        "UPDATE users SET nama = ?, password_hash = ?, ktm_path = ?, status = 'pending', reject_reason = '' WHERE id = ?",
        [nama, hashPassword(password), ktmPath, prev.id]
      );
      removeUploadedFile(prev.ktm_path);
      return res.status(201).json({
        success: true,
        code: 'REGISTERED_PENDING',
        message: 'Tunggu Verifikasi Admin.'
      });
    }

    removeReqFiles(req);
    const emailTaken = existing.some((u) => u.email.toLowerCase() === email);
    return res.status(409).json(
      emailTaken
        ? { success: false, code: 'EMAIL_EXISTS', message: 'Email Sudah terdaftar' }
        : { success: false, code: 'NPM_EXISTS', message: 'NPM sudah terdaftar.' }
    );
  }

  await db.query(
    `INSERT INTO users (nama, npm, email, password_hash, role, status, ktm_path, reject_reason, created_at)
     VALUES (?, ?, ?, ?, 'user', 'pending', ?, '', ?)`,
    [nama, npm, email, hashPassword(password), ktmPath, new Date()]
  );

  res.status(201).json({
    success: true,
    code: 'REGISTERED_PENDING',
    message: 'Tunggu Verifikasi Admin.'
  });
});

// POST /api/auth/login
const login = h(async (req, res) => {
  const identifier = String(req.body.username).trim().toLowerCase();
  const [rows] = await db.query(
    'SELECT * FROM users WHERE LOWER(email) = ? OR npm = ? LIMIT 1',
    [identifier, identifier]
  );
  const user = rows[0];

  const genericFail = {
    success: false,
    code: 'INVALID_CREDENTIALS',
    message: 'Email/NPM atau kata sandi salah.'
  };

  if (!user || !verifyPassword(req.body.password, user.password_hash)) {
    return res.status(401).json(genericFail);
  }
  if (user.status === 'rejected') {
    return res.status(401).json({
      success: false,
      message: `Verifikasi KTM ditolak: ${user.reject_reason || 'data tidak sesuai'}. Daftar ulang dengan KTM yang benar.`
    });
  }
  if (user.status !== 'verified') {
    return res.status(403).json({ success: false, code: 'PENDING_VERIFICATION', message: 'KTM belum disetujui admin. Tunggu verifikasi sebelum login.' });
  }
  if (user.suspended_until && new Date(user.suspended_until) > new Date()) {
    return res.status(403).json({
      success: false,
      message: `Akun kamu ditangguhkan sementara sampai ${new Date(user.suspended_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.`
    });
  }

  res.json({
    success: true,
    message: `Login berhasil! Selamat datang, ${user.nama}.`,
    token: signToken({ id: user.id, role: user.role, credentialVersion: require('../utils/auth').credentialVersion(user.password_hash) }),
    user: publicUser(user)
  });
});

// GET /api/auth/me (dipakai frontend untuk memastikan sesi masih valid)
const me = (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
};

module.exports = { register, login, me };
