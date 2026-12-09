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
