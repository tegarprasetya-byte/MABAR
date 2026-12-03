const crypto = require('crypto');
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const { hashPassword, credentialVersion } = require('../utils/auth');
const { sendResetCode } = require('../utils/resetMailer');

const generic = 'Jika email terdaftar, kode OTP akan dikirim. Periksa kotak masuk dan spam.';
const invalid = 'Kode OTP salah, kedaluwarsa, atau sudah digunakan. Minta kode baru.';
const normalize = email => email.trim().toLowerCase();
const digest = (user, code) => crypto.createHmac('sha256', credentialVersion(user.password_hash))
  .update(JSON.stringify([user.id, normalize(user.email), code])).digest('hex');

async function transaction(fn) {
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally { conn.release(); }
}

async function lockedUser(conn, email) {
  const [rows] = await conn.query(
    "SELECT id, email, password_hash FROM users WHERE email = ? AND role = 'user' FOR UPDATE", [email]);
  return rows[0];
}

const requestCode = h(async (req, res) => {
  if (!process.env.BREVO_API_KEY || !process.env.RESET_SENDER_EMAIL) {
    return res.status(503).json({ success: false, message: 'Layanan email belum tersedia. Hubungi admin.' });
  }
  const email = normalize(req.body.username);
  const delivery = await transaction(async conn => {
    const user = await lockedUser(conn, email);
    if (!user) return null;
    const [rows] = await conn.query('SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age FROM password_reset_codes WHERE user_id = ?', [user.id]);
    if (rows[0] && Number(rows[0].age) < 60) return null;
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await conn.query(
      'INSERT INTO password_reset_codes (user_id, code_hash, expires_at, attempts, created_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0, NOW()) ON DUPLICATE KEY UPDATE code_hash = VALUES(code_hash), expires_at = VALUES(expires_at), attempts = 0, created_at = NOW()',
      [user.id, digest(user, code)]);
    return { email: user.email, code };
  });
  if (delivery) {
    try { await sendResetCode(delivery.email, delivery.code); }
    catch (_) { console.error('MABAR: password reset email delivery failed'); }
  }
  res.json({ success: true, message: generic });
});

const resetPassword = h(async (req, res) => {
  const email = normalize(req.body.username);
  const result = await transaction(async conn => {
    const user = await lockedUser(conn, email);
    if (!user) return false;
    const [rows] = await conn.query('SELECT code_hash, attempts, expires_at > NOW() AS valid FROM password_reset_codes WHERE user_id = ? FOR UPDATE', [user.id]);
    const entry = rows[0];
    if (!entry || !Number(entry.valid) || Number(entry.attempts) >= 5) return false;
    const expected = Buffer.from(entry.code_hash, 'hex');
    const actual = Buffer.from(digest(user, req.body.verify), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      await conn.query('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE user_id = ?', [user.id]);
      return false;
    }
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(req.body.newPassword), user.id]);
    await conn.query('DELETE FROM password_reset_codes WHERE user_id = ?', [user.id]);
    return true;
  });
  if (!result) return res.status(400).json({ success: false, message: invalid });
  res.json({ success: true, message: 'Kata sandi berhasil diperbarui. Silakan login kembali.' });
});
module.exports = { requestCode, resetPassword };
